/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Brandbook v2.0 Official Color Palette
        brand: {
          ivory: "#F5E9DD",       // Слоновая кость — Главный фон
          beige: "#D8C4B3",       // Тёплый бежевый — Карточки, поверхности
          taupe: "#A58E80",       // Тауп — Вторичный текст и линии
          rose: "#B77D78",        // Пыльная роза — Акцент, CTA
          roseHover: "#A56C67",   // Пыльная роза (акцент hover)
          chocolate: "#49352E",   // Шоколадный — Логотип и заголовки
          chocolateHover: "#3C2B25",
          graphite: "#383838",    // Графит — Основной текст
          white: "#FFFFFF",       // Белый — Чистые поверхности
          
          // Preserved color scale for compatibility with existing components
          50: "#FAF6F2",
          100: "#F5E9DD", // brand ivory
          200: "#E8D8CB",
          300: "#D8C4B3", // brand beige
          400: "#BFABA0",
          500: "#A58E80", // brand taupe
          600: "#B77D78", // brand rose
          700: "#8C5854",
          800: "#5E4137",
          900: "#49352E", // brand chocolate
          950: "#383838", // brand graphite
        },
        atelier: {
          surface: "#FDFBF7",
          subtle: "#F5E9DD",
          charcoal: "#383838",
          muted: "#A58E80",
          border: "#D8C4B3",
          accent: "#B77D78",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "Arial", "sans-serif"],
        serif: ["var(--font-playfair)", "Playfair Display", "Georgia", "Cambria", "serif"],
        display: ["var(--font-playfair)", "Playfair Display", "Georgia", "serif"],
      },
      borderRadius: {
        xs: "2px",
        sm: "4px",
        md: "6px",
        lg: "8px",
      },
      boxShadow: {
        xs: "0 1px 2px rgba(73, 53, 46, 0.05)",
        card: "0 2px 8px rgba(73, 53, 46, 0.06)",
        cardHover: "0 8px 24px rgba(73, 53, 46, 0.12)",
      },
    },
  },
  plugins: [],
};
