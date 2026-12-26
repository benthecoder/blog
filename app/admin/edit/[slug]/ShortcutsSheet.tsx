"use client";

import { useId } from "react";
import { Dialog } from "@/components/ui/Dialog";

export function ShortcutsSheet({
  open,
  primary,
  onClose,
}: {
  open: boolean;
  /** What ⌘⏎ does here: save, update, or publish. */
  primary: string;
  onClose: () => void;
}) {
  const titleId = useId();

  const shortcuts: [keys: string, action: string][] = [
    ["⌘⏎", primary],
    ["⌘S", "save"],
    ["⌘⇧P", "preview"],
    ["⌘⇧⏎", "focus mode"],
    ["⌥⌘P", "photo tray"],
    ["⌘\\", "editor width"],
    ["⌘B", "bold"],
    ["⌘I", "italic"],
    ["⌘K", "link"],
    ["⌘D or tab", "expand the definition of a selected word"],
    ["arrows", "move through the tray"],
    ["click  space  ⏎", "view a tray photo"],
    ["← →", "browse photos in the viewer"],
    ["⏎  or C", "viewer: crop and rename"],
    ["R", "rotate while cropping"],
    ["⏎", "crop mode: insert the photo"],
    ["⌘[  ⌘]", "previous, next day"],
    ["⌘⇧[  ⌘⇧]", "previous, next month"],
    ["⌘.", "back to calendar"],
    ["esc", "leave the text, exit focus, or step back one level in the viewer"],
    ["? or ⌘/", "this list"],
  ];

  return (
    <Dialog
      open={open}
      onClose={onClose}
      aria-labelledby={titleId}
      className="max-w-sm"
    >
      <h2 id={titleId} className="text-lg font-light mb-6 text-accent">
        shortcuts
      </h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        {shortcuts.map(([keys, action]) => (
          <div key={keys} className="contents">
            <dt className="text-muted tabular-nums whitespace-nowrap">
              {keys}
            </dt>
            <dd>{action}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
