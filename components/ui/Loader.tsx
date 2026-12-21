import { cx } from "./cx";

interface LoaderProps {
  text?: string;
  size?: "sm" | "md" | "lg";
}

const sizeClasses = {
  sm: "text-sm",
  md: "text-base",
  lg: "text-lg",
};

/**
 * One ink ring with a short stroke travelling around it. The mark is 1em, so
 * each size is a font size on the type scale; the ring sits a hair inside the
 * box so its round caps never clip.
 */
export default function Loader({ text, size = "md" }: LoaderProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-3">
      <svg
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
        className={cx("loader-mark size-[1em] text-accent", sizeClasses[size])}
      >
        <circle
          cx="8"
          cy="8"
          r="6.25"
          stroke="currentColor"
          strokeWidth="1.5"
          className="opacity-20"
        />
        <circle
          cx="8"
          cy="8"
          r="6.25"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          pathLength="100"
          strokeDasharray="28 72"
          className="loader-mark-arc"
        />
      </svg>
      {text && <p className="text-xs text-accent/50 font-light">{text}</p>}
    </div>
  );
}
