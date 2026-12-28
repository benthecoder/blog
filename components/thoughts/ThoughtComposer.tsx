"use client";

import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { THOUGHT_MAX_LENGTH } from "@/config/constants";
import { Button } from "@/components/ui/Button";
import { StateLabel } from "./StateLabel";
import { linkHost, parsePublicUrl } from "@/utils/tweets/link";
import { firstPublicUrl, isBarePublicUrl } from "@/utils/tweetAttach";
import type { CuriusHit } from "@/utils/curiusSearch";

const fieldClass =
  "w-full rounded-sm border border-line bg-transparent px-3 py-3 text-base text-primary placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

type PublishState =
  | { kind: "idle" }
  | { kind: "publishing" }
  | { kind: "error"; message: string }
  | { kind: "published" }
  | { kind: "signed-out" }
  | { kind: "signing-out" };

type Mention = { start: number; query: string };

function mentionAt(note: string, caret: number): Mention | null {
  const until = note.slice(0, caret);
  const at = until.lastIndexOf("@");
  if (at < 0) return null;
  if (at > 0 && /[\w]/.test(until[at - 1] ?? "")) return null;
  const query = until.slice(at + 1);
  if (query.includes("\n") || query.length > 48) return null;
  if (/\s/.test(query)) return null;
  return { start: at, query };
}

export default function ThoughtComposer({
  initialUrl = "",
  initialTitle = "",
  initialBody = "",
}: {
  initialUrl?: string;
  initialTitle?: string;
  initialBody?: string;
}) {
  const router = useRouter();
  const area = useRef<HTMLTextAreaElement>(null);
  const pickerField = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState(initialBody);
  const [link, setLink] = useState(initialUrl);
  const [title, setTitle] = useState(initialTitle);
  const [offer, setOffer] = useState<string | null>(null);
  const [caret, setCaret] = useState(initialBody.length);
  const [results, setResults] = useState<CuriusHit[]>([]);
  const [active, setActive] = useState(0);
  const [picking, setPicking] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");
  const [state, setState] = useState<PublishState>({ kind: "idle" });
  const pending = useRef(false);
  const searchId = useRef(0);
  const lookupId = useRef(0);
  const busy = state.kind === "publishing" || state.kind === "signing-out";
  const mention = mentionAt(note, caret) ?? mentionAt(note, note.length);
  const attachedUrl = parsePublicUrl(link);
  const attached = Boolean(attachedUrl);
  const host = attachedUrl ? linkHost(attachedUrl) : "";
  const searching = Boolean(mention) || picking;
  const empty = !note.trim() && !link.trim();

  async function lookupHit(url: string): Promise<CuriusHit | null> {
    const id = ++lookupId.current;
    try {
      const params = new URLSearchParams({ url });
      const response = await fetch(`/api/curius/search?${params}`);
      const body = (await response.json()) as { hits?: CuriusHit[] };
      if (id !== lookupId.current) return null;
      return body.hits?.[0] ?? null;
    } catch {
      return id === lookupId.current ? null : null;
    }
  }

  function applyHit(hit: CuriusHit, nextNote?: string) {
    if (nextNote !== undefined) setNote(nextNote);
    setLink(hit.url);
    setTitle(hit.title);
    setOffer(
      hit.snippetKind === "highlight" || hit.snippetKind === "note"
        ? hit.snippet
        : null
    );
    setResults([]);
    setActive(0);
    setPicking(false);
    setPickerQuery("");
    setState({ kind: "idle" });
  }

  function attach(hit: CuriusHit) {
    const current = mentionAt(note, caret);
    const nextNote = current
      ? note.slice(0, current.start) + note.slice(caret)
      : note;
    applyHit(hit, nextNote.trimStart());
    area.current?.focus();
  }

  function attachUrl(url: string, nextNote?: string) {
    void lookupHit(url).then((hit) => {
      if (hit) {
        applyHit(hit, nextNote);
        return;
      }
      if (nextNote !== undefined) setNote(nextNote);
      setLink(url);
      setState({ kind: "idle" });
    });
  }

  useEffect(() => {
    const url = parsePublicUrl(link);
    if (!url) return;
    let cancelled = false;
    void lookupHit(url).then((hit) => {
      if (cancelled || !hit) return;
      setLink(hit.url);
      setTitle(hit.title);
    });
    return () => {
      cancelled = true;
    };
    // Title is filled from the match; re-running on title would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link]);

  const mentionOpen = Boolean(mention);
  const mentionQuery = mention?.query ?? "";
  const mentionStart = mention?.start ?? -1;
  useEffect(() => {
    if (mentionOpen && picking) setPicking(false);
  }, [mentionOpen, picking]);

  useEffect(() => {
    if (!searching) {
      setResults([]);
      return;
    }
    const query = mentionOpen ? mentionQuery : pickerQuery;
    const id = ++searchId.current;
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams();
      if (query) params.set("q", query);
      void fetch(`/api/curius/search?${params}`)
        .then((response) => response.json())
        .then((body: { hits?: CuriusHit[] }) => {
          if (id !== searchId.current) return;
          setResults((body.hits ?? []).slice(0, 8));
          setActive(0);
        })
        .catch(() => {
          if (id !== searchId.current) return;
          setResults([]);
        });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [
    mentionOpen,
    mentionQuery,
    mentionStart,
    picking,
    pickerQuery,
    searching,
  ]);

  function useOffer() {
    if (!offer) return;
    const quote = offer;
    setNote((current) => (current.trim() ? `${quote}\n\n${current}` : quote));
    setOffer(null);
    area.current?.focus();
  }

  function clearLink() {
    setLink("");
    setTitle("");
    setOffer(null);
  }

  function openPicker() {
    setPicking(true);
    setPickerQuery("");
    setState({ kind: "idle" });
    window.setTimeout(() => {
      pickerField.current?.focus();
      pickerField.current?.scrollIntoView({
        block: "center",
        behavior: "instant",
      });
    }, 0);
  }

  function closePicker() {
    setPicking(false);
    setPickerQuery("");
    setResults([]);
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    // The button stays enabled while it shows "published".
    if (!note.trim() && !link.trim()) return;
    pending.current = true;
    setState({ kind: "publishing" });
    try {
      const response = await fetch("/api/tweet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: note, link, title }),
      });
      if (response.status === 401) {
        setState({ kind: "signed-out" });
        return;
      }
      if (!response.ok) {
        setState({
          kind: "error",
          message:
            response.status === 429
              ? "Too many attempts. Give it a minute and try again."
              : "Couldn’t publish. Your writing is still here; try again.",
        });
        return;
      }
      setNote("");
      setLink("");
      setTitle("");
      setOffer(null);
      setState({ kind: "published" });
      router.refresh();
    } catch {
      setState({
        kind: "error",
        message: "Couldn’t connect. Your writing is still here; try again.",
      });
    } finally {
      pending.current = false;
    }
  }

  async function signOut() {
    if (
      (note.trim() || link.trim()) &&
      !window.confirm("Sign out and discard this thought?")
    )
      return;
    setState({ kind: "signing-out" });
    try {
      const response = await fetch("/api/admin/login", { method: "DELETE" });
      if (!response.ok) throw new Error("Sign-out failed");
      router.replace("/admin/login?next=%2Ftweet");
      router.refresh();
    } catch {
      setState({ kind: "error", message: "Couldn’t sign out. Try again." });
    }
  }

  function onPickerKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (!searching || (results.length === 0 && event.key !== "Escape")) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((value) => (value + 1) % Math.max(results.length, 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive(
        (value) =>
          (value - 1 + Math.max(results.length, 1)) %
          Math.max(results.length, 1)
      );
    } else if (event.key === "Enter" || event.key === "Tab") {
      if (searching) event.preventDefault();
      if (results.length === 0) return;
      const hit = results[active] ?? results[0];
      if (hit) attach(hit);
    } else if (event.key === "Escape") {
      event.preventDefault();
      if (picking) closePicker();
      else setResults([]);
    }
  }

  function onNotePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    if (attached) return;
    const text = event.clipboardData.getData("text");
    const url = firstPublicUrl(text);
    if (!url) return;
    if (isBarePublicUrl(text)) {
      event.preventDefault();
      attachUrl(url);
    } else {
      attachUrl(url);
    }
  }

  function onLinkChange(value: string) {
    setLink(value);
    setTitle("");
    setState({ kind: "idle" });
  }

  const picker = searching ? (
    <div className="thought-mention" role="listbox">
      {picking ? (
        <input
          ref={pickerField}
          type="search"
          value={pickerQuery}
          onChange={(event) => {
            setPickerQuery(event.target.value);
            setState({ kind: "idle" });
          }}
          onKeyDown={onPickerKeyDown}
          aria-label="search saves"
          placeholder="search saves"
          className="thought-picker-query"
        />
      ) : null}
      {results.map((hit, index) => (
        <Button
          key={hit.id}
          type="button"
          variant="quiet"
          role="option"
          aria-selected={index === active}
          className="thought-mention-row"
          data-active={index === active ? "true" : "false"}
          onClick={() => attach(hit)}
        >
          <span className="thought-mention-title">{hit.title}</span>
          {hit.host ? (
            <span className="thought-mention-host">{hit.host}</span>
          ) : null}
        </Button>
      ))}
    </div>
  ) : null;

  return (
    <form onSubmit={publish} className="space-y-6">
      {attachedUrl ? (
        <div className="thought-citation">
          <p className="thought-citation-line">
            <a
              href={attachedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="curius-find-title"
            >
              {title.trim() || host || link}
            </a>
            {host ? <span className="curius-find-host"> {host}</span> : null}
            <Button
              type="button"
              variant="quiet"
              size="sm"
              className="thought-citation-drop"
              onClick={clearLink}
            >
              drop
            </Button>
          </p>
          {offer ? (
            <Button
              type="button"
              variant="quiet"
              className="thought-quote-offer"
              onClick={useOffer}
            >
              <span className="thought-quote-text">{offer}</span>
              <span className="thought-quote-action">quote</span>
            </Button>
          ) : null}
        </div>
      ) : null}
      <div className="thought-compose-field">
        <label
          htmlFor="thought-note"
          className="mb-2 block text-sm text-primary"
        >
          what’s on your mind?
        </label>
        <textarea
          id="thought-note"
          ref={area}
          name="body"
          rows={6}
          maxLength={THOUGHT_MAX_LENGTH}
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
            setCaret(event.target.selectionStart);
            setState({ kind: "idle" });
          }}
          onClick={(event) => setCaret(event.currentTarget.selectionStart)}
          onKeyUp={(event) => setCaret(event.currentTarget.selectionStart)}
          onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
          onKeyDown={onPickerKeyDown}
          onPaste={onNotePaste}
          disabled={busy}
          className={`${fieldClass} field-sizing-content max-h-[60vh] min-h-32 resize-none leading-relaxed`}
        />
        {mention ? picker : null}
        <p className="mt-2 text-right text-xs tabular-nums text-muted">
          {note.length.toLocaleString()} / {THOUGHT_MAX_LENGTH.toLocaleString()}
        </p>
      </div>
      {!attached ? (
        <div className="thought-link-field">
          <div className="thought-link-head">
            <label
              htmlFor="thought-link"
              className="block text-sm text-primary"
            >
              link <span className="text-muted">(optional)</span>
            </label>
            <Button
              type="button"
              variant="quiet"
              className="thought-link-pick"
              onClick={openPicker}
            >
              from curius
            </Button>
          </div>
          <input
            id="thought-link"
            name="link"
            type="url"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            maxLength={2048}
            value={link}
            onChange={(event) => onLinkChange(event.target.value)}
            disabled={busy}
            className={fieldClass}
          />
          {picking ? picker : null}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
        <p className="text-xs text-muted">publishes to your public stream.</p>
        <Button
          type="submit"
          variant="solid"
          aria-busy={state.kind === "publishing"}
          // After publishing, the fields are empty but the button still shows
          // "published", so it stays at full strength instead of dimming.
          disabled={
            busy ||
            (empty && state.kind !== "published") ||
            state.kind === "signed-out"
          }
        >
          <StateLabel
            state={
              state.kind === "publishing"
                ? "working"
                : state.kind === "published"
                  ? "done"
                  : "idle"
            }
            idle="publish thought"
            working="publishing…"
            done="published"
          />
          <span role="status" className="sr-only">
            {state.kind === "published" ? "published" : ""}
          </span>
        </Button>
      </div>
      {state.kind === "error" && (
        <p role="alert" className="text-sm text-primary">
          {state.message}
        </p>
      )}
      {state.kind === "signed-out" && (
        <p role="alert" className="text-sm text-primary">
          Your session expired.{" "}
          <Link
            href="/admin/login?next=%2Ftweet"
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            Sign in in a new tab
          </Link>
          , then{" "}
          <Button
            type="button"
            variant="quiet"
            className="underline"
            onClick={() => setState({ kind: "idle" })}
          >
            try publishing again
          </Button>
          . Your writing stays here.
        </p>
      )}
      {state.kind === "published" && (
        <p className="text-sm text-primary">
          <Link href="/thoughts" className="underline underline-offset-4">
            view your stream →
          </Link>
        </p>
      )}
      <Button
        type="button"
        variant="quiet"
        onClick={() => void signOut()}
        disabled={busy}
        className="min-h-11 text-xs text-muted underline underline-offset-4 hover:text-accent disabled:opacity-40"
      >
        {state.kind === "signing-out" ? "signing out…" : "sign out"}
      </Button>
    </form>
  );
}
