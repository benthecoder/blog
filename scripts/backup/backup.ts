/**
 * Backs up everything that has only one copy to an external drive:
 *   - the R2 image bucket (additive mirror, never deletes)
 *   - drafts, posts, wiki and draft images (hard-linked point-in-time snapshots)
 *   - the Neon `tweets` table (/thoughts) as JSON
 *   - the git repo as a bundle
 *
 *   cd <main checkout> && npx tsx --env-file=.env scripts/backup/backup.ts [--dest <dir>]
 *
 * Bounded on purpose: every R2 call has a deadline, listing stops at
 * R2_LIST_PAGES_MAX, and walking a directory stops at WALK_FILES_MAX. The
 * backup is what you trust when everything else is broken.
 *
 * Exits 1 if any verification fails. See README.md on the drive for restore steps.
 */
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execFileSync } from "child_process";
import { pipeline } from "stream/promises";
import type { Readable } from "stream";
import { GetObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import {
  R2_DOWNLOAD_TIMEOUT_MS,
  R2_LIST_PAGES_MAX,
  R2_REQUEST_TIMEOUT_MS,
} from "../../config/constants";
import { connectDatabase } from "../../utils/db";
import { getR2Client, r2Bucket } from "../../utils/r2";

const DEFAULT_DEST = "/Volumes/chonky/bneo-blog-backup";
const DOWNLOAD_CONCURRENCY = 8;
// The drive holds a few thousand files per snapshot; a million means a cycle.
const WALK_FILES_MAX = 1_000_000;

const destArg = process.argv.indexOf("--dest");
const DEST = path.resolve(
  destArg !== -1 ? process.argv[destArg + 1] : DEFAULT_DEST
);

/** The main checkout holds the gitignored drafts and .env; it is always the first worktree. */
function findMainCheckout(): string {
  try {
    const out = execFileSync(
      "git",
      ["-C", __dirname, "worktree", "list", "--porcelain"],
      { encoding: "utf8" }
    );
    const first = out.split("\n").find((line) => line.startsWith("worktree "));
    if (first) return first.slice("worktree ".length);
  } catch (error) {
    // Not a git checkout (e.g. a copied script): fall back, but say so.
    console.warn("git worktree list failed; using /Users/bneo/blog", error);
  }
  return "/Users/bneo/blog";
}
const MAIN = findMainCheckout();

/** Never write into a plain folder that merely sits where a volume should be. */
function volumeMounted(dest: string): boolean {
  const m = dest.match(/^\/Volumes\/[^/]+/);
  if (!m) return true;
  try {
    return fs.statSync(m[0]).dev !== fs.statSync("/").dev;
  } catch {
    return false;
  }
}

const stamp = (date: Date) =>
  date.toISOString().replace(/[-:]/g, "").replace("T", "_").slice(0, 15);
const sha256 = (file: string) =>
  crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

/** Every file under dir, depth-first, with an explicit stack and a hard cap. */
function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const files: string[] = [];
  const pending = [dir];
  while (pending.length > 0) {
    const current = pending.pop()!;
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const entryPath = path.join(current, entry.name);
      if (entry.isDirectory()) pending.push(entryPath);
      else files.push(entryPath);
    }
    if (files.length > WALK_FILES_MAX)
      throw new Error(`walk(${dir}) passed ${WALK_FILES_MAX} files`);
  }
  return files.sort();
}

type RemoteObject = { key: string; size: number; etag: string };

async function listR2(): Promise<RemoteObject[]> {
  const objects: RemoteObject[] = [];
  let token: string | undefined;
  for (let page = 0; page < R2_LIST_PAGES_MAX; page++) {
    const response = await getR2Client().send(
      new ListObjectsV2Command({
        Bucket: r2Bucket(),
        ContinuationToken: token,
      }),
      { abortSignal: AbortSignal.timeout(R2_REQUEST_TIMEOUT_MS) }
    );
    for (const object of response.Contents ?? []) {
      if (object.Key && !object.Key.endsWith("/"))
        objects.push({
          key: object.Key,
          size: object.Size ?? 0,
          etag: object.ETag ?? "",
        });
    }
    token = response.IsTruncated ? response.NextContinuationToken : undefined;
    if (response.IsTruncated && !token)
      throw new Error("R2 listing ended without a continuation token");
    if (!token) return objects;
  }
  throw new Error(`R2 listing passed ${R2_LIST_PAGES_MAX} pages`);
}

/**
 * Download to <file>.part first; only a complete download moves the old copy
 * to r2-replaced and takes its place, so a failed or stalled transfer never
 * leaves the mirror without the file.
 */
async function downloadObject(
  object: RemoteObject,
  file: string,
  replacedFile: string
): Promise<boolean> {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const response = await getR2Client().send(
    new GetObjectCommand({ Bucket: r2Bucket(), Key: object.key }),
    { abortSignal: AbortSignal.timeout(R2_DOWNLOAD_TIMEOUT_MS) }
  );
  const partFile = `${file}.part`;
  await pipeline(response.Body as Readable, fs.createWriteStream(partFile));
  const replacing = fs.existsSync(file);
  if (replacing) {
    fs.mkdirSync(path.dirname(replacedFile), { recursive: true });
    fs.renameSync(file, replacedFile);
  }
  fs.renameSync(partFile, file);
  return replacing;
}

/** Download missing/changed objects. Old copies go to r2-replaced/<stamp>/. */
async function syncR2(snapshotStamp: string) {
  const root = path.join(DEST, "r2");
  const replacedRoot = path.join(DEST, "r2-replaced", snapshotStamp);
  const etagFile = path.join(DEST, "r2-etags.json");
  const etags: Record<string, string> = fs.existsSync(etagFile)
    ? JSON.parse(fs.readFileSync(etagFile, "utf8"))
    : {};

  const remote = await listR2();
  const todo = remote.filter((object) => {
    const file = path.join(root, object.key);
    if (!fs.existsSync(file)) return true;
    if (fs.statSync(file).size !== object.size) return true;
    return etags[object.key] !== undefined && etags[object.key] !== object.etag;
  });

  let replaced = 0;
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const object = todo[next++]!;
      const file = path.join(root, object.key);
      const replacedFile = path.join(replacedRoot, object.key);
      if (await downloadObject(object, file, replacedFile)) replaced++;
      etags[object.key] = object.etag;
    }
  };
  await Promise.all(Array.from({ length: DOWNLOAD_CONCURRENCY }, worker));
  for (const object of remote) etags[object.key] ??= object.etag;
  fs.writeFileSync(etagFile, JSON.stringify(etags));

  const missing = remote.filter((object) => {
    const file = path.join(root, object.key);
    return !fs.existsSync(file) || fs.statSync(file).size !== object.size;
  });
  const localCount = walk(root).filter(
    (file) => !file.endsWith(".part")
  ).length;
  return {
    remote: remote.length,
    local: localCount,
    downloaded: todo.length,
    replaced,
    bytes: remote.reduce((total, object) => total + object.size, 0),
    missing: missing.map((object) => object.key),
  };
}

function rsyncDir(src: string, dest: string, prev: string | null) {
  if (!fs.existsSync(src)) {
    // e.g. wiki/ when the main checkout is on a branch that predates it
    console.log(`  (skipping ${src}: not present)`);
    return;
  }
  fs.mkdirSync(dest, { recursive: true });
  const args = ["-a"];
  if (prev && fs.existsSync(prev)) args.push(`--link-dest=${prev}`);
  execFileSync("rsync", [...args, `${src}/`, `${dest}/`]);
}

async function exportThoughts(file: string) {
  const sql = connectDatabase({ timeoutMs: null });
  const rows = await sql`SELECT * FROM tweets ORDER BY id`;
  const [{ count }] = await sql`SELECT count(*)::int AS count FROM tweets`;
  fs.writeFileSync(file, JSON.stringify(rows, null, 2));
  return { rows: rows.length, expected: Number(count) };
}

const README = `# bneo-blog-backup

Backup of bneo.xyz, written by scripts/backup/backup.ts in the blog repo.
Plug this drive in and run \`pnpm backup\` in the blog repo. Snapshot names
are UTC timestamps (YYYYMMDD_HHMMSS).

- r2/images/...            additive mirror of the R2 bucket. Never deletes.
                           Restore: upload the files back with the same keys.
- r2-replaced/<stamp>/...     older copies of R2 objects that changed.
- snapshots/<stamp>/       full point-in-time copy; unchanged files are hard links.
    posts/ (incl. drafts/), wiki/, public-images-drafts/
                           Restore: copy back into the repo (public-images-drafts -> public/images/drafts).
    thoughts.json          export of the Neon "tweets" table (id, content, created_at).
                           Restore: INSERT the rows back (keep the ids).
    blog.bundle            git bundle of all refs.
                           Restore: git clone blog.bundle blog   (then git branch -a)
    manifest.json          counts, sizes, sha256 for drafts and thoughts.
- latest -> snapshots/<newest>
- backup-log.jsonl         one line per run.

Nothing is pruned automatically. The .env file is NOT backed up.
`;

async function main() {
  const start = new Date();
  if (!volumeMounted(DEST)) {
    console.log("chonky not mounted, skipping");
    return;
  }
  const snapshotStamp = stamp(start);
  fs.mkdirSync(path.join(DEST, "snapshots"), { recursive: true });
  const latestLink = path.join(DEST, "latest");
  const prev = fs.existsSync(latestLink) ? fs.realpathSync(latestLink) : null;
  const snap = path.join(DEST, "snapshots", snapshotStamp);
  const failures: string[] = [];
  const check = (ok: boolean, msg: string) => {
    if (!ok) failures.push(msg);
  };

  console.log(`backup -> ${DEST} (source ${MAIN})`);

  // 1. R2
  const r2 = await syncR2(snapshotStamp);
  check(
    r2.missing.length === 0,
    `R2: ${r2.missing.length} keys missing/mismatched`
  );
  check(r2.local >= r2.remote, `R2: local ${r2.local} < remote ${r2.remote}`);

  // 2. snapshot
  const dirs: [string, string][] = [
    ["posts", "posts"],
    ["wiki", "wiki"],
    ["public/images/drafts", "public-images-drafts"],
  ];
  for (const [src, name] of dirs) {
    rsyncDir(
      path.join(MAIN, src),
      path.join(snap, name),
      prev && path.join(prev, name)
    );
  }
  const srcDrafts = walk(path.join(MAIN, "posts/drafts")).filter((file) =>
    file.endsWith(".md")
  );
  const snapDrafts = walk(path.join(snap, "posts/drafts")).filter((file) =>
    file.endsWith(".md")
  );
  check(
    srcDrafts.length === snapDrafts.length,
    `drafts: source ${srcDrafts.length} != snapshot ${snapDrafts.length}`
  );

  // 3. thoughts
  const thoughtsFile = path.join(snap, "thoughts.json");
  const thoughts = await exportThoughts(thoughtsFile);
  check(
    thoughts.rows === thoughts.expected,
    `thoughts: exported ${thoughts.rows} != count ${thoughts.expected}`
  );

  // 4. git bundle
  const bundle = path.join(snap, "blog.bundle");
  execFileSync("git", ["-C", MAIN, "bundle", "create", bundle, "--all"], {
    stdio: "ignore",
  });
  let bundleOk = true;
  try {
    execFileSync("git", ["-C", MAIN, "bundle", "verify", bundle], {
      stdio: "ignore",
    });
  } catch {
    bundleOk = false;
  }
  check(bundleOk, "git bundle verify failed");

  // 5. manifest, and byte-for-byte check of every draft against the source
  const files: Record<string, { size: number; sha256: string }> = {};
  for (const name of ["posts/drafts", "public-images-drafts"]) {
    for (const file of walk(path.join(snap, name))) {
      files[path.relative(snap, file)] = {
        size: fs.statSync(file).size,
        sha256: sha256(file),
      };
    }
  }
  for (const name of ["thoughts.json", "blog.bundle"]) {
    const file = path.join(snap, name);
    files[name] = { size: fs.statSync(file).size, sha256: sha256(file) };
  }
  for (const draft of srcDrafts) {
    const rel = path.join(
      "posts/drafts",
      path.relative(path.join(MAIN, "posts/drafts"), draft)
    );
    check(
      files[rel]?.sha256 === sha256(draft),
      `draft differs from source: ${rel}`
    );
  }
  const count = (dir: string, ext: string) =>
    walk(path.join(snap, dir)).filter((file) => file.endsWith(ext)).length;
  const manifest = {
    createdAt: start.toISOString(),
    counts: {
      r2Objects: r2.remote,
      posts: count("posts", ".md") - snapDrafts.length,
      drafts: snapDrafts.length,
      wiki: count("wiki", ".md"),
      thoughts: thoughts.rows,
    },
    files,
  };
  fs.writeFileSync(
    path.join(snap, "manifest.json"),
    JSON.stringify(manifest, null, 2)
  );

  fs.writeFileSync(path.join(DEST, "README.md"), README);

  // 6. summary, log, latest
  const ok = failures.length === 0;
  const secs = Math.round((Date.now() - start.getTime()) / 1000);
  const rows: [string, string][] = [
    ["R2 objects (remote/local)", `${r2.remote}/${r2.local}`],
    ["R2 downloaded / replaced", `${r2.downloaded} / ${r2.replaced}`],
    ["posts", String(manifest.counts.posts)],
    ["drafts (source/snapshot)", `${srcDrafts.length}/${snapDrafts.length}`],
    ["wiki", String(manifest.counts.wiki)],
    ["thoughts (rows/count)", `${thoughts.rows}/${thoughts.expected}`],
    ["git bundle verified", bundleOk ? "yes" : "NO"],
    ["snapshot", snapshotStamp],
    ["seconds", String(secs)],
  ];
  console.log(
    "\n" +
      rows.map(([label, value]) => `  ${label.padEnd(28)}${value}`).join("\n")
  );
  failures.forEach((failure) => console.error(`FAIL: ${failure}`));

  fs.appendFileSync(
    path.join(DEST, "backup-log.jsonl"),
    JSON.stringify({
      start: start.toISOString(),
      end: new Date().toISOString(),
      endMs: Date.now(),
      ok,
      snapshot: snapshotStamp,
      images: r2.remote,
      drafts: snapDrafts.length,
      downloaded: r2.downloaded,
      thoughts: thoughts.rows,
      failures,
    }) + "\n"
  );

  if (!ok) {
    console.error("BACKUP FAILED");
    process.exit(1);
  }
  const tmpLink = path.join(DEST, `.latest-${snapshotStamp}`);
  fs.symlinkSync(path.join("snapshots", snapshotStamp), tmpLink);
  fs.renameSync(tmpLink, latestLink);
  console.log(`RESULT images=${r2.remote} drafts=${snapDrafts.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
