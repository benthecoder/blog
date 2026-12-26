"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";

export interface ConfirmConfig {
  title: string;
  message: string;
  onConfirm: () => void;
  /** Button labels; name the action, not "confirm". */
  labels: [cancel: string, confirm: string];
}

export function ConfirmModal({
  config,
  onCancel,
}: {
  /** The pending question, or null while closed. */
  config: ConfirmConfig | null;
  onCancel: () => void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  // Keep the last question on screen while the closed dialog fades out.
  const [shown, setShown] = useState(config);
  if (config && config !== shown) setShown(config);
  return (
    <Dialog
      open={config !== null}
      onClose={onCancel}
      closeOnBackdrop={false}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
    >
      <h2
        id={titleId}
        className="text-lg font-light mb-4 text-accent tracking-wide"
      >
        {shown?.title}
      </h2>
      <p id={descriptionId} className="text-sm text-meta mb-8">
        {shown?.message}
      </p>
      <div className="flex gap-3 justify-end">
        <Button variant="outline" onClick={onCancel}>
          {shown?.labels[0]}
        </Button>
        <Button variant="solid" onClick={shown?.onConfirm}>
          {shown?.labels[1]}
        </Button>
      </div>
    </Dialog>
  );
}
