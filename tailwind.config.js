/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        ink: "#102a23",
        leaf: "#1d6049",
        lime: "#d8f36a",
      },
      boxShadow: {
        soft: "0 12px 40px rgba(16, 42, 35, 0.08)",
      },
    },
  },
  plugins: [],
};
