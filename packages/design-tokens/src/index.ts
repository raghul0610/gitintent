export const designTokens = {
  color: {
    background: "#17191D",
    surface1: "#1E2126",
    surface2: "#262A31",
    surface3: "#2D323A",
    border: "#383D47",
    textPrimary: "#F2F1F6",
    textSecondary: "#A6A7B0",
    textMuted: "#747984",
    accent: "#B9A0FF",
    success: "#73C99A",
    warning: "#E9B96E",
    danger: "#E77F88",
    info: "#82B8E8"
  },
  radius: { sm: "6px", md: "10px", lg: "14px", xl: "16px" },
  motion: { fast: "120ms", normal: "180ms", slow: "260ms" }
} as const;

export type DesignTokens = typeof designTokens;