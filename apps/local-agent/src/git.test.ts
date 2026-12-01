import { describe, expect, it } from "vitest";
import { parsePorcelainStatus } from "./git.js";

describe("parsePorcelainStatus", () => {
  it("parses staged, modified, untracked, deleted and conflicted files", () => {
    const parsed = parsePorcelainStatus([
      "## main...origin/main [ahead 2, behind 1]",
      "M  src/staged.ts",
      " M src/working.ts",
      "?? notes.txt",
      " D removed.ts",
      "UU conflict.ts"
    ].join("\\n"));

    expect(parsed.branchLine).toContain("main");
    expect(parsed.ahead).toBe(2);
    expect(parsed.behind).toBe(1);
    expect(parsed.changes.map((change) => change.kind)).toEqual([
      "staged",
      "modified",
      "untracked",
      "deleted",
      "conflicted"
    ]);
    expect(parsed.changes[0].path).toBe("src/staged.ts");
  });

  it("handles a clean repository and missing upstream metadata", () => {
    const parsed = parsePorcelainStatus("## main");
    expect(parsed.changes).toEqual([]);
    expect(parsed.ahead).toBe(0);
    expect(parsed.behind).toBe(0);
  });
});
