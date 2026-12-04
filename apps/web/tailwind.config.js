/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "rgb(var(--color-background-rgb) / <alpha-value>)",
        surface: {
          DEFAULT: "rgb(var(--color-surface-1-rgb) / <alpha-value>)",
          raised: "rgb(var(--color-surface-2-rgb) / <alpha-value>)",
          hover: "rgb(var(--color-surface-3-rgb) / <alpha-value>)"
        },
        line: "rgb(var(--color-border-rgb) / <alpha-value>)",
        ink: {
          DEFAULT: "rgb(var(--color-text-primary-rgb) / <alpha-value>)",
          secondary: "rgb(var(--color-text-secondary-rgb) / <alpha-value>)",
          muted: "rgb(var(--color-text-muted-rgb) / <alpha-value>)"
        },
        accent: "rgb(var(--color-accent-rgb) / <alpha-value>)",
        success: "rgb(var(--color-success-rgb) / <alpha-value>)",
        warning: "rgb(var(--color-warning-rgb) / <alpha-value>)",
        danger: "rgb(var(--color-danger-rgb) / <alpha-value>)",
        info: "rgb(var(--color-info-rgb) / <alpha-value>)"
      },
      fontFamily: {
        sans: ["Inter", "sans-serif"],
        display: ["Baloo 2", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"]
      },
      boxShadow: {
        panel: "0 18px 48px rgb(0 0 0 / 0.24)",
        focus: "0 0 0 3px rgb(255 138 36 / 0.24)"
      }
    }
  },
  plugins: []
};