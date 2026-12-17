/**
 * Screenshots pages for a pull request into `.cache/pr-screenshots/<branch>/`
 * and prints the local markdown image lines plus `gh --attach` flags to paste
 * into `gh pr create` or `gh pr edit`. GitHub CLI natively uploads attached
 * files and rewrites matching local markdown references in place.
 *
 * Plain captures run in headless Chromium (Helium, Chrome, or $CHROME_PATH).
 * Interactive captures (`--dark` or `--click <selector>`) use Playwright's
 * Chromium so themes and UI states are captured deterministically.
 *
 *   pnpm pr:screenshot /posts/140826 /journal
 *   pnpm pr:screenshot --mobile /map
 *   pnpm pr:screenshot --dark /design
 *   pnpm pr:screenshot --mobile --click 'button:has-text("menu")' /
 *   pnpm pr:screenshot --base https://bneo.xyz /    # "before" from production
 *   pnpm pr:screenshot ./verify.html                # a local file, e.g. command output
 *
 * Paths resolve against --base (default http://localhost:3000). Arguments that
 * name an existing local file are captured from disk instead.
 */
import { execFileSync, spawn } from "child_process";
import fs from "fs";
import path from "path";
import { pathToFileURL } from "url";

const BROWSERS = [
  process.env.CHROME_PATH,
  "/Applications/Helium.app/Contents/MacOS/Helium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter((p): p is string => Boolean(p));

const VIEWPORTS = {
  desktop: { size: "1280,900", width: 1280, height: 900 },
  mobile: { size: "390,844", width: 390, height: 844 },
} as const;

type Options = {
  base: string;
  mobile: boolean;
  dark: boolean;
  click: string | null;
  paths: string[];
};

function parseArgs(argv: string[]): Options {
  const options: Options = {
    base: "http://localhost:3000",
    mobile: false,
    dark: false,
    click: null,
    paths: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--mobile") options.mobile = true;
    else if (arg === "--dark") options.dark = true;
    else if (arg === "--click") options.click = argv[++i] ?? null;
    else if (arg === "--base") options.base = argv[++i] ?? options.base;
    else options.paths.push(arg);
  }
  if (options.paths.length === 0) {
    throw new Error(
      "usage: pnpm pr:screenshot [--mobile] [--dark] [--click SELECTOR] [--base URL] <path>..."
    );
  }
  return options;
}

function findBrowser(): string {
  const browser = BROWSERS.find((p) => fs.existsSync(p));
  if (!browser) {
    throw new Error("No Chromium browser found. Set CHROME_PATH.");
  }
  return browser;
}

function currentBranch(): string {
  return execFileSync("git", ["branch", "--show-current"], {
    encoding: "utf8",
  }).trim();
}

function slugify(value: string): string {
  return value.replace(/^\/+|\/+$/g, "").replace(/[^a-z0-9]+/gi, "-") || "home";
}

async function captureStatic(
  browser: string,
  url: string,
  size: string,
  out: string
): Promise<void> {
  const child = spawn(
    browser,
    [
      "--headless=new",
      // Real GPU through Metal. Without WebGL, MapLibre throws and /map shows
      // its error page; software WebGL (swiftshader) stalls about half the time.
      "--use-angle=metal",
      "--hide-scrollbars",
      `--window-size=${size}`,
      // A real-time wait, not --virtual-time-budget: pages that never go idle
      // (MapLibre keeps fetching tiles) would make the virtual budget hang forever.
      "--timeout=8000",
      `--screenshot=${out}`,
      url,
    ],
    // Own process group, so the GPU and renderer helpers die with the browser.
    { stdio: "ignore", detached: true }
  );
  // Headless Chromium sometimes writes the file and then never exits, so wait
  // for the file rather than the process, and stop the browser either way.
  const deadline = Date.now() + 30_000;
  try {
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      if (fs.existsSync(out) && fs.statSync(out).size > 0) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        return;
      }
      if (child.exitCode !== null) break;
    }
    throw new Error(`Screenshot failed for ${url}`);
  } finally {
    try {
      if (child.pid) process.kill(-child.pid, "SIGKILL");
    } catch {
      // Already exited.
    }
  }
}

async function captureInteractive(
  url: string,
  viewport: { width: number; height: number },
  dark: boolean,
  click: string | null,
  out: string
): Promise<void> {
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport,
      deviceScaleFactor: 2,
      colorScheme: dark ? "dark" : "light",
    });
    if (dark) {
      await context.addInitScript(() => {
        window.localStorage.setItem("theme", "dark");
      });
    }
    const page = await context.newPage();
    await page.goto(url, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    if (dark) {
      await page.evaluate(() => {
        document.documentElement.classList.add("dark");
      });
    }
    if (click) {
      await page.locator(click).first().click();
      await page.evaluate(() =>
        Promise.allSettled(document.getAnimations().map((a) => a.finished))
      );
    }
    await page.screenshot({ path: out });
  } finally {
    await browser.close();
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const needsInteractive = options.dark || Boolean(options.click);
  const browser = needsInteractive ? null : findBrowser();
  const branch = slugify(currentBranch());
  const viewportKey = options.mobile ? "mobile" : "desktop";
  const viewport = VIEWPORTS[viewportKey];
  const remoteSource =
    new URL(options.base).hostname === "localhost" ? "after" : "before";
  const dir = path.join(".cache", "pr-screenshots", branch);
  fs.mkdirSync(dir, { recursive: true });
  const stamp = Date.now().toString(36);
  const attachFlags: string[] = [];

  for (const pagePath of options.paths) {
    const isFile = fs.existsSync(pagePath) && fs.statSync(pagePath).isFile();
    const url = isFile
      ? pathToFileURL(path.resolve(pagePath)).toString()
      : new URL(pagePath, options.base).toString();
    const source = isFile ? "output" : remoteSource;
    const label = isFile ? path.basename(pagePath, ".html") : pagePath;
    const modeTag = [
      viewportKey,
      options.dark ? "dark" : null,
      options.click ? "state" : null,
      source,
    ]
      .filter(Boolean)
      .join("-");
    const name = `${slugify(label)}-${modeTag}-${stamp}.png`;
    const file = path.join(dir, name);
    if (needsInteractive) {
      await captureInteractive(
        url,
        viewport,
        options.dark,
        options.click,
        file
      );
    } else {
      // Software WebGL occasionally stalls before the first paint; one retry
      // clears it.
      await captureStatic(browser!, url, viewport.size, file).catch(() =>
        captureStatic(browser!, url, viewport.size, file)
      );
    }
    const altParts = [viewportKey, options.dark ? "dark" : null, source].filter(
      Boolean
    );
    const alt = `${label} (${altParts.join(", ")})`;
    console.log(`![${alt}](${file})`);
    attachFlags.push(`--attach '${file}#${alt}'`);
  }

  console.error(`\nAttach with:\n  ${attachFlags.join(" ")}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
