"use client";

import { useId } from "react";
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
  config: ConfirmConfig;
  onCancel: () => void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  return (
    <Dialog
      open
      onClose={onCancel}
      closeOnBackdrop={false}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
    >
      <h2
        id={titleId}
        className="text-lg font-light mb-4 text-accent tracking-wide"
      >
        {config.title}
      </h2>
      <p id={descriptionId} className="text-sm text-meta mb-8">
        {config.message}
      </p>
      <div className="flex gap-3 justify-end">
        <Button variant="outline" onClick={onCancel}>
          {config.labels[0]}
        </Button>
        <Button variant="solid" onClick={config.onConfirm}>
          {config.labels[1]}
        </Button>
      </div>
    </Dialog>
  );
}
