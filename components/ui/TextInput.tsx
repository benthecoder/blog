import type { ComponentProps } from "react";
import { cx } from "./cx";

const fieldBase =
  "focus-ring w-full rounded-sm border border-line bg-transparent px-3 py-3 text-base text-primary placeholder:text-muted transition-colors focus:border-accent disabled:cursor-default disabled:opacity-40";

export type TextInputProps = ComponentProps<"input">;

/** Single-line text field styled by role tokens (`data-ui` exempts theme resets). */
export function TextInput({ className, ...props }: TextInputProps) {
  return (
    <input data-ui="input" className={cx(fieldBase, className)} {...props} />
  );
}

export type TextAreaProps = ComponentProps<"textarea">;

/** Multi-line text field styled by role tokens (`data-ui` exempts theme resets). */
export function TextArea({ className, ...props }: TextAreaProps) {
  return (
    <textarea
      data-ui="input"
      className={cx(fieldBase, "resize-y leading-relaxed", className)}
      {...props}
    />
  );
}
