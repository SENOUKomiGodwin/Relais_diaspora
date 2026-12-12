
/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: "#9A4B2B",
        "brand-light": "#B5643F",
        "brand-dark": "#9D5336",
        cream: "#FFF1EC",
        ink: "#0F172A",
        muted: "#64748B",
        line: "#E2E8F0",
        "bg-soft": "#F8FAFC",
        "accent-blue": "#1E40AF",
      },
      fontFamily: {
        jakarta: ["'Plus Jakarta Sans'", "sans-serif"],
        instrument: ["'Instrument Sans'", "sans-serif"],
      },
    },
  },
  plugins: [],
};
