"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { CSSProperties, FC, ReactNode } from "react";
import Image from "next/image";
import { createPortal } from "react-dom";

type ImageLink = {
  text: string;
  imagePath: string;
  altText?: string;
};

type TimelineItem = {
  month?: string;
  day?: string;
  description: string;
  imageLinks?: ImageLink[];
};

type TimelineEvent = {
  period: string;
  items: TimelineItem[];
};

type TimelineProps = {
  events: TimelineEvent[];
};

// Hover and focus preview the photo; a tap toggles it, since touch has no
// hover. A mouse click leaves the hover preview alone. Position comes from
// CSS anchor positioning, so nothing is measured here.
const ImageLinkComponent: FC<{ link: ImageLink }> = ({ link }) => {
  const anchorName = `--timeline-image-${useId().replace(/[^a-zA-Z0-9_-]+/g, "")}`;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [tapped, setTapped] = useState(false);
  const [escapeClosed, setEscapeClosed] = useState(false);
  const isOpen = (hovered || focused || tapped) && !escapeClosed;

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        buttonRef.current?.contains(event.target)
      )
        return;
      setTapped(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setTapped(false);
        setEscapeClosed(true);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen]);

  return (
    <>
      <button
        type="button"
        ref={buttonRef}
        aria-expanded={isOpen}
        onPointerEnter={(event) => {
          if (event.pointerType !== "touch") {
            setHovered(true);
            setEscapeClosed(false);
          }
        }}
        onPointerLeave={(event) => {
          if (event.pointerType !== "touch") setHovered(false);
        }}
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible")) {
            setFocused(true);
            setEscapeClosed(false);
          }
        }}
        onBlur={() => setFocused(false)}
        onClick={(event) => {
          // Keyboard activation reports detail 0; touch taps toggle too.
          const pointerType = (event.nativeEvent as PointerEvent).pointerType;
          if (event.detail === 0 || pointerType === "touch") {
            setTapped((value) => !value);
            setEscapeClosed(false);
          }
        }}
        style={{ "--timeline-image-name": anchorName } as CSSProperties}
        className="timeline-image-link inline text-left underline decoration-solid decoration-1 cursor-pointer decoration-secondary/40 underline-offset-2 transition-[text-decoration-color] duration-150 hover:decoration-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {link.text}
      </button>
      {isOpen &&
        createPortal(
          <div
            role="tooltip"
            className="timeline-image-preview pointer-events-none z-50"
            style={{ "--timeline-image-anchor": anchorName } as CSSProperties}
          >
            <Image
              src={link.imagePath}
              alt={link.altText || link.text}
              className="image-hover"
              width={400}
              height={600}
              loading="eager"
            />
          </div>,
          document.body
        )}
    </>
  );
};

function renderDescription(item: TimelineItem, itemIndex: number): ReactNode {
  if (!item.imageLinks || item.imageLinks.length === 0) {
    return item.description;
  }

  let remainingText = item.description;
  const parts: ReactNode[] = [];

  item.imageLinks.forEach((link, idx) => {
    const index = remainingText.indexOf(link.text);
    if (index !== -1) {
      if (index > 0) {
        parts.push(
          <span key={`text-before-${itemIndex}-${idx}`}>
            {remainingText.substring(0, index)}
          </span>
        );
      }
      parts.push(
        <ImageLinkComponent key={`link-${itemIndex}-${idx}`} link={link} />
      );
      remainingText = remainingText.substring(index + link.text.length);
    }
  });

  if (remainingText.length > 0) {
    parts.push(<span key={`text-after-${itemIndex}`}>{remainingText}</span>);
  }

  return <>{parts}</>;
}

const Timeline: FC<TimelineProps> = ({ events }) => (
  <div className="space-y-6 font-serif">
    {events.map((event) => (
      <div key={event.period} className="group/year">
        <div className="flex gap-2 sm:gap-4 text-primary">
          <div className="min-w-[60px] sm:min-w-[70px] pt-0.5">
            <span className="text-sm text-muted transition-colors group-hover/year:text-primary">
              {event.period}
            </span>
          </div>
          <div className="flex-1 space-y-2">
            {event.items.map((item, itemIndex) => {
              const dateDetail =
                item.day && item.month
                  ? `${item.month} ${item.day}`
                  : (item.month ?? null);

              return (
                <div
                  key={`${event.period}-item-${itemIndex}`}
                  className="group/item flex gap-2 sm:gap-4"
                >
                  <div className="min-w-[80px] sm:min-w-[90px]">
                    {dateDetail && (
                      <span className="text-sm text-muted transition-colors group-hover/item:text-primary">
                        {dateDetail}
                      </span>
                    )}
                  </div>
                  <span className="flex-1">
                    {renderDescription(item, itemIndex)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    ))}
  </div>
);

export default Timeline;
