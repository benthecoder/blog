"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import type { WikiEditorPage, WikiTemplate } from "@/types/wiki";
import type { WritingCheck } from "@/utils/content/writingChecks";

const fieldClass =
  "focus-ring w-full rounded-sm border border-line bg-transparent px-3 py-2 text-sm text-primary placeholder:text-muted focus:border-accent";

export function WikiEditor({
  initialPage,
  templates,
  isNew,
}: {
  initialPage: WikiEditorPage | null;
  templates: WikiTemplate[];
  isNew: boolean;
}) {
  const router = useRouter();
  const [slug, setSlug] = useState(initialPage?.slug ?? "");
  const [title, setTitle] = useState(initialPage?.title ?? "");
  const [category, setCategory] = useState(initialPage?.category ?? "");
  const [description, setDescription] = useState(
    initialPage?.description ?? ""
  );
  const [tags, setTags] = useState(initialPage?.tags.join(", ") ?? "");
  const [content, setContent] = useState(initialPage?.content ?? "");
  const [version, setVersion] = useState(initialPage?.version ?? "");
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState("");
  const [checks, setChecks] = useState<WritingCheck[]>([]);
  const [savedSnapshot, setSavedSnapshot] = useState(() =>
    JSON.stringify({
      slug: initialPage?.slug ?? "",
      title: initialPage?.title ?? "",
      category: initialPage?.category ?? "",
      description: initialPage?.description ?? "",
      tags: initialPage?.tags.join(", ") ?? "",
      content: initialPage?.content ?? "",
    })
  );

  const currentSnapshot = JSON.stringify({
    slug,
    title,
    category,
    description,
    tags,
    content,
  });
  const dirty = currentSnapshot !== savedSnapshot;

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  function applyTemplate(template: WikiTemplate) {
    setCategory(template.category);
    setTags(template.tags);
    setContent(template.content);
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setStatus("");
    try {
      const response = await fetch("/api/admin/wiki", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: slug.trim(),
          title,
          category,
          description,
          tags,
          content,
          create: isNew,
          version: isNew ? undefined : version,
        }),
      });
      const body = (await response.json()) as {
        page?: WikiEditorPage;
        error?: string;
      };
      if (!response.ok || !body.page) {
        setStatus(body.error ?? "could not save wiki page");
        return;
      }
      setVersion(body.page.version);
      setSavedSnapshot(currentSnapshot);
      setStatus("saved");
      if (isNew) {
        router.replace(
          `/admin/wiki/edit/${encodeURIComponent(body.page.slug)}`
        );
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "save failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleCheck() {
    setChecking(true);
    setStatus("");
    try {
      const response = await fetch("/api/admin/writing-checks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: slug.trim(), title, content }),
      });
      const body = (await response.json()) as {
        checks?: WritingCheck[];
        error?: string;
      };
      if (!response.ok) {
        setStatus(body.error ?? "check failed");
        return;
      }
      setChecks(body.checks ?? []);
      if ((body.checks?.length ?? 0) === 0) setStatus("no issues found");
    } finally {
      setChecking(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <Link
          href="/admin/wiki"
          className="focus-ring text-sm text-meta hover:text-accent"
        >
          ← wiki pages
        </Link>
        <div className="flex items-center gap-3">
          {status ? <span className="text-xs text-meta">{status}</span> : null}
          <Button
            variant="outline"
            size="sm"
            disabled={checking}
            onClick={() => void handleCheck()}
          >
            {checking ? "checking…" : "check"}
          </Button>
          <Button type="submit" variant="solid" size="sm" disabled={saving}>
            {saving ? "saving…" : "save"}
          </Button>
        </div>
      </div>

      {isNew && templates.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-meta">start from:</span>
          {templates.map((template) => (
            <Button
              key={template.key}
              variant="outline"
              size="sm"
              onClick={() => applyTemplate(template)}
            >
              {template.label}
            </Button>
          ))}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1">
          <span className="text-xs text-meta">slug</span>
          <input
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            readOnly={!isNew}
            required
            placeholder="axial-spondyloarthritis"
            className={fieldClass}
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs text-meta">title</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            required
            placeholder="Axial spondyloarthritis"
            className={fieldClass}
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs text-meta">category</span>
          <input
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            placeholder="health/rheumatology"
            className={fieldClass}
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs text-meta">tags</span>
          <input
            value={tags}
            onChange={(event) => setTags(event.target.value)}
            placeholder="medicine, immunology"
            className={fieldClass}
          />
        </label>
      </div>

      <label className="block space-y-1">
        <span className="text-xs text-meta">description</span>
        <input
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="one-line summary"
          className={fieldClass}
        />
      </label>

      <label className="block space-y-1">
        <span className="text-xs text-meta">
          markdown (add a <code>## cards</code> section with <code>Q:</code> /{" "}
          <code>A:</code> pairs for flashcards)
        </span>
        <textarea
          value={content}
          onChange={(event) => setContent(event.target.value)}
          rows={18}
          placeholder="Write notes here..."
          className={fieldClass}
        />
      </label>

      {checks.length > 0 && (
        <section
          aria-label="Writing checks"
          className="border-t border-line pt-4 space-y-2 text-xs"
        >
          <h2 className="eyebrow">checks</h2>
          <ul className="space-y-1 text-meta">
            {checks.map((finding, index) => (
              <li key={`${finding.kind}-${finding.line}-${index}`}>
                line {finding.line}: {finding.kind} — {finding.label}
              </li>
            ))}
          </ul>
        </section>
      )}
    </form>
  );
}
