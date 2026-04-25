import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "1.5rem",
      screens: { "2xl": "1480px" },
    },
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        mercury: {
          100: "hsl(var(--mercury-100))",
          300: "hsl(var(--mercury-300))",
          500: "hsl(var(--mercury-500))",
          700: "hsl(var(--mercury-700))",
          900: "hsl(var(--mercury-900))",
        },
        verified: "hsl(var(--verified))",
        warning: "hsl(var(--warning))",
        category: {
          llm: "hsl(var(--cat-llm))",
          data: "hsl(var(--cat-data))",
          a2a: "hsl(var(--cat-a2a))",
          compute: "hsl(var(--cat-compute))",
          depin: "hsl(var(--cat-depin))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
      },
      backgroundImage: {
        "gradient-mercury": "var(--gradient-mercury)",
        "gradient-mercury-dark": "var(--gradient-mercury-dark)",
        "gradient-glass": "var(--gradient-glass)",
        "gradient-shimmer": "var(--gradient-shimmer)",
      },
      boxShadow: {
        mercury: "var(--shadow-mercury)",
        glass: "var(--shadow-glass)",
        glow: "var(--shadow-glow)",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 4px)",
        sm: "calc(var(--radius) - 8px)",
      },
      keyframes: {
        "accordion-down": { from: { height: "0" }, to: { height: "var(--radix-accordion-content-height)" } },
        "accordion-up": { from: { height: "var(--radix-accordion-content-height)" }, to: { height: "0" } },
        "mercury-pulse": {
          "0%, 100%": { opacity: "0.6", transform: "scale(1)" },
          "50%": { opacity: "1", transform: "scale(1.04)" },
        },
        "fade-in": { from: { opacity: "0", transform: "translateY(6px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        "modal-flip-in": {
          from: { opacity: "0", transform: "translate(-50%, -50%) scale(0.85) rotateY(-12deg)" },
          to: { opacity: "1", transform: "translate(-50%, -50%) scale(1) rotateY(0deg)" },
        },
        "modal-flip-out": {
          from: { opacity: "1", transform: "translate(-50%, -50%) scale(1) rotateY(0deg)" },
          to: { opacity: "0", transform: "translate(-50%, -50%) scale(0.9) rotateY(8deg)" },
        },
        ticker: {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(-50%)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "mercury-pulse": "mercury-pulse 3s ease-in-out infinite",
        "fade-in": "fade-in 0.4s ease-out",
        "modal-flip-in": "modal-flip-in 0.32s cubic-bezier(0.22, 1, 0.36, 1)",
        "modal-flip-out": "modal-flip-out 0.2s cubic-bezier(0.22, 1, 0.36, 1)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;
