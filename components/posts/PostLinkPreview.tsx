"use client";

import {
  useEffect,
  useLayoutEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { postPreviewAnchorName } from "@/utils/cssAnchor";
import {
  POST_PREVIEW_TOOLTIP_ID,
  cachedPostPreview,
  cancelPostPreviewHide,
  dismissPostPreview,
  fetchPostPreview,
  getPostPreviewSnapshot,
  hidePostPreview,
  markPostPreviewOpen,
  previewPlacementFromGeometry,
  rememberPostPreview,
  resolvePreviewLayout,
  showPostPreview,
  subscribePostPreview,
  type PreviewPlacement,
} from "@/utils/postPreviewCard";
import type { PostPreviewData } from "@/utils/content/preview";
import { formatDay } from "@/utils/dateUtils";

function usePostPreviewSnapshot() {
  return useSyncExternalStore(
    subscribePostPreview,
    getPostPreviewSnapshot,
    getPostPreviewSnapshot
  );
}

function resolveLayoutFor(element: Element) {
  const contentRight =
    document.getElementById("content")?.getBoundingClientRect().right ??
    window.innerWidth;
  return resolvePreviewLayout({
    isRow: element.getAttribute("data-preview-context") === "row",
    contentRight,
    viewportWidth: window.innerWidth,
  });
}

function isStillTargeted(el: HTMLAnchorElement | null) {
  return Boolean(el && (el.matches(":hover") || el === document.activeElement));
}

// Hover card for internal post links. List rows and markdown links pass
// `preview` resolved on the server so the card can open without a fetch.
// A slug-only trigger (the design-page specimen) still fetches once on first
// hover and caches the result. One shared card (PostPreviewHost) stays mounted
// so moving between titles can glide, the same way the site-nav label does.
const PostLinkPreview = ({
  slug,
  preview: initialPreview,
  context = "inline",
  className,
  children,
}: {
  slug: string;
  preview?: PostPreviewData;
  context?: "row" | "inline";
  className?: string;
  children: ReactNode;
}) => {
  const anchorName = postPreviewAnchorName(useId());
  const ref = useRef<HTMLAnchorElement>(null);
  // Subscribe to a boolean, not the whole snapshot, so the other titles in a
  // long archive do not re-render when the card moves.
  const described = useSyncExternalStore(
    subscribePostPreview,
    () => {
      const snapshot = getPostPreviewSnapshot();
      return (
        snapshot.kind === "visible" && snapshot.target.anchorName === anchorName
      );
    },
    () => false
  );

  const loadAndShow = (delay: boolean) => {
    const el = ref.current;
    if (!el) return;
    cancelPostPreviewHide();
    const reveal = (preview: PostPreviewData) => {
      rememberPostPreview(preview);
      showPostPreview({ slug, preview, anchorName, element: el }, delay);
    };
    const cached = initialPreview ?? cachedPostPreview(slug);
    if (cached) {
      reveal(cached);
      return;
    }
    void fetchPostPreview(slug).then((data) => {
      if (!data || !isStillTargeted(ref.current)) return;
      reveal(data);
    });
  };

  return (
    <Link
      href={`/posts/${slug}`}
      prefetch={described ? null : false}
      ref={ref}
      className={["post-preview-link", className].filter(Boolean).join(" ")}
      style={{ "--post-preview-name": anchorName } as CSSProperties}
      data-preview-context={context}
      aria-describedby={described ? POST_PREVIEW_TOOLTIP_ID : undefined}
      onMouseEnter={() => loadAndShow(true)}
      onFocus={() => loadAndShow(false)}
      onMouseLeave={hidePostPreview}
      onBlur={hidePostPreview}
    >
      {children}
    </Link>
  );
};

export function PostPreviewHost() {
  const snapshot = usePostPreviewSnapshot();
  const pathname = usePathname();
  const pathnameAtMount = useRef(pathname);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<PreviewPlacement>("top");
  const layout =
    snapshot.kind === "visible" && typeof document !== "undefined"
      ? resolveLayoutFor(snapshot.target.element)
      : "float";

  useEffect(() => {
    if (pathnameAtMount.current === pathname) return;
    pathnameAtMount.current = pathname;
    dismissPostPreview();
  }, [pathname]);

  useEffect(() => {
    if (snapshot.kind !== "visible" || snapshot.status !== "initial") return;
    const frame = requestAnimationFrame(() => markPostPreviewOpen());
    return () => cancelAnimationFrame(frame);
  }, [snapshot]);

  useLayoutEffect(() => {
    if (snapshot.kind !== "visible") return;
    const tooltip = tooltipRef.current;
    if (!tooltip) return;

    const update = () => {
      const rect = tooltip.getBoundingClientRect();
      // The rail clamps its top in CSS against the card's own height, which
      // CSS cannot read by itself, so publish it as a custom property.
      tooltip.style.setProperty("--post-preview-height", `${rect.height}px`);
      const anchor = snapshot.target.element.getBoundingClientRect();
      // Placement only picks the transform origin; CSS anchor positioning
      // and its position-try fallback do the actual placing.
      setPlacement(
        layout === "float"
          ? previewPlacementFromGeometry(rect, anchor)
          : "right"
      );
    };

    update();
    // Excerpt length changes the card's height without a snapshot change.
    const observer = new ResizeObserver(update);
    observer.observe(tooltip);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [snapshot, layout]);

  useEffect(() => {
    if (snapshot.kind !== "visible") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismissPostPreview();
    };
    const onPointerDown = (event: PointerEvent) => {
      const eventTarget = event.target;
      if (!(eventTarget instanceof Node)) return;
      if (snapshot.target.element.contains(eventTarget)) return;
      if (tooltipRef.current?.contains(eventTarget)) return;
      dismissPostPreview();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [snapshot]);

  const card = snapshot.kind === "visible" && (
    <div
      ref={tooltipRef}
      id={POST_PREVIEW_TOOLTIP_ID}
      className="post-preview-tooltip z-50"
      style={
        {
          "--post-preview-anchor": snapshot.target.anchorName,
        } as CSSProperties
      }
      role="tooltip"
      data-placement={placement}
      data-layout={layout}
      onPointerEnter={layout === "rail" ? undefined : cancelPostPreviewHide}
      onPointerLeave={layout === "rail" ? undefined : hidePostPreview}
    >
      <div
        data-status={snapshot.status}
        className={
          layout === "rail"
            ? "post-link-preview"
            : "post-link-preview max-w-xs p-3 rounded-md shadow-md border border-line bg-raised"
        }
      >
        <p className="text-xs font-bold text-primary mb-0.5">
          {snapshot.target.preview.title}
        </p>
        <p className="text-2xs text-secondary mb-1.5">
          {formatDay(snapshot.target.preview.date)}
        </p>
        <p className="text-caption leading-relaxed text-muted">
          {snapshot.target.preview.excerpt}
        </p>
      </div>
    </div>
  );

  if (typeof document === "undefined" || !card) return null;

  return createPortal(card, document.body);
}

export default PostLinkPreview;
