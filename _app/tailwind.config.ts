import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#172026",
        paper: "#f7f5ef",
        moss: "#5f7a61",
        clay: "#b85f45",
        amberline: "#d9a441",
        tide: "#3f7f8f",
        success: "#16a34a",
        warning: "#d97706",
        danger: "#dc2626",
        info: "#2563eb"
      },
      fontFamily: {
        sans: [
          "Inter",
          "-apple-system",
          "PingFang SC",
          "Microsoft YaHei",
          "sans-serif"
        ],
        mono: ["JetBrains Mono", "SF Mono", "monospace"]
      },
      fontVariantNumeric: {
        tabular: "tabular-nums"
      },
      boxShadow: {
        soft: "0 16px 48px rgba(23, 32, 38, 0.08)",
        card: "0 1px 3px rgba(23, 32, 38, 0.06), 0 1px 2px rgba(23, 32, 38, 0.04)"
      },
      borderRadius: {
        xs: "2px",
        sm: "4px",
        md: "6px",
        lg: "8px",
        xl: "12px"
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" }
        },
        "pulse-dot": {
          "0%, 100%": { transform: "scale(1)", opacity: "1" },
          "50%": { transform: "scale(1.5)", opacity: "0.5" }
        },
        "slide-in-right": {
          "0%": { transform: "translateX(100%)", opacity: "0" },
          "100%": { transform: "translateX(0)", opacity: "1" }
        },
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" }
        }
      },
      animation: {
        shimmer: "shimmer 1.5s ease-in-out infinite",
        "pulse-dot": "pulse-dot 2s ease-in-out infinite",
        "slide-in-right": "slide-in-right 0.3s ease-out",
        "fade-in": "fade-in 0.2s ease-out"
      },
      fontSize: {
        xs: ["12px", { lineHeight: "1.5" }],
        sm: ["13px", { lineHeight: "1.6" }],
        base: ["14px", { lineHeight: "1.6" }],
        lg: ["16px", { lineHeight: "1.6" }],
        xl: ["18px", { lineHeight: "1.5" }],
        "2xl": ["24px", { lineHeight: "1.4" }]
      }
    }
  },
  plugins: []
};

export default config;
