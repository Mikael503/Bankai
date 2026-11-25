import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eef7f2",
          100: "#d6ebdd",
          500: "#1f7a51",
          600: "#17603f",
          700: "#124c33",
        },
      },
    },
  },
  plugins: [],
};

export default config;
