import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#EAF3F8",
          100: "#DCEEF7",
          500: "#3399C2",
          600: "#087AB7",
          700: "#06679A",
        },
        surface: "#FAFAFA",
        card: "#FFFFFF",
        "on-brand": "#FFFFFF",
        ink: {
          DEFAULT: "#333538",
          muted: "#575C63",
        },
        line: "#D9DEE3",
        focus: "#E8B33F",
        paid: {
          bg: "#DCEFE3",
          fg: "#0E3B29",
        },
        current: {
          bg: "#E3EEF0",
          fg: "#1B4B57",
        },
        partial: {
          bg: "#F8E8C8",
          fg: "#6B4510",
        },
        late: {
          bg: "#F6D9D2",
          fg: "#7A2616",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        display: ["var(--font-fraunces)", "Georgia", "serif"],
      },
      borderRadius: {
        card: "24px",
      },
    },
  },
  plugins: [],
};

export default config;
