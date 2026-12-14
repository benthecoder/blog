import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DATA_DIR, KNOWLEDGE_MAP_NODES_JSON } from "@/config/paths";
import type { KnowledgeMapPreview } from "@/types/knowledgeMap";

describe("committed knowledge map artifacts", () => {
  it("ships a valid nodes preview and matching edges file without running prebuild", () => {
    expect(fs.existsSync(KNOWLEDGE_MAP_NODES_JSON)).toBe(true);
    const preview = JSON.parse(
      fs.readFileSync(KNOWLEDGE_MAP_NODES_JSON, "utf8")
    ) as KnowledgeMapPreview;

    expect(preview.success).toBe(true);
    expect(Array.isArray(preview.data)).toBe(true);
    expect(preview.data.length).toBeGreaterThan(0);
    expect(typeof preview.similarityEdgesUrl).toBe("string");

    const edgesFile = path.basename(preview.similarityEdgesUrl);
    const edgesPath = path.join(DATA_DIR, edgesFile);
    expect(
      fs.existsSync(edgesPath),
      `missing edges file referenced by knowledge-map-nodes.json: ${edgesFile}`
    ).toBe(true);
  });
});
