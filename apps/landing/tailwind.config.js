/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      // The names the ported section components use (shadcn's), mapped to this page's palette.
      colors: {
        background: "#F4F0ED",
        foreground: "#18161B",
        muted: "#ECE6E1",
        "muted-foreground": "#77706B",
        primary: "#18161B",
        "primary-foreground": "#FFFFFF",
        border: "#DCD4CE",
        sky: { DEFAULT: "#2B78B8", soft: "#DCEBF7" },
      },
      transitionDuration: {
        400: "400ms",
      },
    },
  },
  plugins: [],
};
