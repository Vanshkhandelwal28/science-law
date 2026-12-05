/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // One calm accent, used sparingly. Everything else is neutral so the
        // content — not the chrome — carries the meaning.
        brand: {
          50: '#eef4ff',
          100: '#dbe7fe',
          200: '#bfd5fe',
          300: '#93b8fd',
          400: '#6094fa',
          500: '#3b74f5',
          600: '#2557ea',
          700: '#1d44d7',
          800: '#1e3aae',
          900: '#1e3589',
        },
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'Segoe UI', 'Noto Sans Devanagari', 'Noto Sans', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(16,24,40,.06), 0 1px 3px rgba(16,24,40,.10)',
      },
    },
  },
  plugins: [],
}
