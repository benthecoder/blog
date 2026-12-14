"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";

export function DialogExample() {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        open dialog
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        aria-labelledby={titleId}
      >
        <h3 id={titleId} className="text-lg font-light text-accent mb-3">
          confirm action
        </h3>
        <p className="text-sm text-meta mb-6">
          native modal dialog styled by role tokens. press esc or click the
          backdrop to close.
        </p>
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={() => setOpen(false)}>
            cancel
          </Button>
          <Button variant="solid" onClick={() => setOpen(false)}>
            done
          </Button>
        </div>
      </Dialog>
    </>
  );
}
