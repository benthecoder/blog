import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StateLabel, type LabelState } from "@/components/thoughts/StateLabel";

function render(state: LabelState) {
  return renderToStaticMarkup(
    createElement(StateLabel, {
      state,
      idle: "publish thought",
      working: "publishing…",
      done: "published",
    })
  );
}

describe("StateLabel", () => {
  it("keeps every label in the layout so the button width never changes", () => {
    for (const state of ["idle", "working", "done"] as const) {
      const html = render(state);
      expect(html).toContain("publish thought");
      expect(html).toContain("publishing…");
      expect(html).toContain("published");
      expect(html).toContain("inline-grid");
    }
  });

  it("shows only the active label", () => {
    const html = render("working");
    const spans = html.match(/<span class="col-start-1[^"]*"/g) ?? [];
    expect(spans).toHaveLength(3);
    expect(spans.filter((span) => span.includes("opacity-100"))).toHaveLength(
      1
    );
    expect(spans[1]).toContain("opacity-100");
  });

  it("draws the check only once the done label shows", () => {
    expect(render("done")).toContain('data-drawn="true"');
    expect(render("idle")).toContain('data-drawn="false"');
    expect(render("done")).toContain('pathLength="1"');
  });

  it("hides the stacked labels from assistive tech", () => {
    expect(render("idle")).toMatch(/^<span aria-hidden="true"/);
  });

  it("leaves out the working label when there is no working state", () => {
    const html = renderToStaticMarkup(
      createElement(StateLabel, {
        state: "idle",
        idle: "copy link",
        done: "copied",
      })
    );
    expect(html).toContain("copy link");
    expect(html).not.toContain("publishing");
    expect(html.match(/<span class="col-start-1/g)).toHaveLength(2);
  });
});
