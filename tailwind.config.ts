import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        monad: {
          purple: "#111111",
          "purple-light": "#3f3a33",
          "purple-dark": "#000000",
          cyan: "#6f6256",
          "cyan-light": "#9b8c7a",
          pink: "#9c6a4d",
          "pink-light": "#c2987f",
        },
        surface: {
          primary: "#f7f4ee",
          secondary: "#ebe6dc",
          card: "#fffdf8",
          "card-hover": "#ffffff",
          border: "#d8d0c4",
          "border-light": "#eee9e1",
        },
        text: {
          primary: "#101010",
          secondary: "#4f4b45",
          muted: "#7c756b",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
      backgroundImage: {
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
        "hero-glow":
          "radial-gradient(ellipse 80% 50% at 50% -20%, rgba(16,16,16,0.08), transparent)",
        "card-shine":
          "linear-gradient(135deg, rgba(255,255,255,0.9) 0%, rgba(247,244,238,0.7) 52%, rgba(235,230,220,0.55) 100%)",
      },
      boxShadow: {
        glow: "0 18px 50px rgba(16,16,16,0.10)",
        "glow-cyan": "0 18px 50px rgba(111,98,86,0.12)",
        "glow-pink": "0 18px 50px rgba(156,106,77,0.12)",
        card: "0 24px 70px rgba(31,26,18,0.10), 0 2px 10px rgba(31,26,18,0.06)",
      },
      animation: {
        "pulse-slow": "pulse 3s ease-in-out infinite",
        "fade-in": "fadeIn 0.5s ease-out",
        "slide-up": "slideUp 0.4s ease-out",
      },
      keyframes: {
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        slideUp: {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
