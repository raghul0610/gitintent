/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "var(--color-background)",
        surface: {
          DEFAULT: "var(--color-surface-1)",
          raised: "var(--color-surface-2)",
          hover: "var(--color-surface-3)"
        },
        line: "var(--color-border)",
        ink: {
          DEFAULT: "var(--color-text-primary)",
          secondary: "var(--color-text-secondary)",
          muted: "var(--color-text-muted)"
        },
        accent: "var(--color-accent)",
        success: "var(--color-success)",
        warning: "var(--color-warning)",
        danger: "var(--color-danger)",
        info: "var(--color-info)"
      },
      fontFamily: {
        sans: ["Inter", "sans-serif"],
        display: ["Baloo 2", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"]
      },
      boxShadow: {
        panel: "0 18px 48px rgb(0 0 0 / 0.24)",
        focus: "0 0 0 3px rgb(185 160 255 / 0.2)"
      }
    }
  },
  plugins: []
};