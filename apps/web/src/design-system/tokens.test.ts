import { describe, expect, it } from "vitest";
import { designTokens } from "@gitintent/design-tokens";

describe("design tokens", () => {
  it("exposes the approved dark foundation palette", () => {
    expect(designTokens.color.background).toBe("#17191D");
    expect(designTokens.color.surface1).toBe("#1E2126");
    expect(designTokens.color.accent).toBe("#B9A0FF");
  });

  it("defines consistent motion and radius scales", () => {
    expect(designTokens.motion.fast).toBe("120ms");
    expect(designTokens.radius.md).toBe("10px");
  });
});
