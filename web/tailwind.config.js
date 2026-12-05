/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // ---------------------------------------------------------------- colour
      // A warm paper canvas, near-black ink, one deep pine for actions and a
      // single clay accent for emphasis. Deliberately not the blue-violet
      // palette every generated dashboard lands on: this should read like a
      // public-service document you would trust on paper.
      colors: {
        paper: {
          DEFAULT: '#F7F4EE',
          deep: '#F1EDE4',
          warm: '#FBF9F5',
        },
        ink: {
          DEFAULT: '#16211D',
          soft: '#33413B',
          faint: '#5C6A63',
        },
        line: {
          DEFAULT: '#E3DCCF',
          soft: '#EDE7DC',
          strong: '#CFC6B5',
        },
        brand: {
          50: '#F1F7F4',
          100: '#DDEDE5',
          200: '#BADBCB',
          300: '#8CC1AB',
          400: '#579F85',
          500: '#2C8068',
          600: '#12654F',
          700: '#0C5040',
          800: '#0A4034',
          900: '#083329',
        },
        accent: {
          50: '#FBF2EA',
          100: '#F6E3D1',
          200: '#ECCBAC',
          300: '#DDA87D',
          400: '#C9834F',
          500: '#B4652F',
          600: '#96501F',
          700: '#773F1C',
        },
        // Warm neutrals, so every existing `slate-*` class warms up at once.
        slate: {
          50: '#FAF8F4',
          100: '#F3F0E8',
          200: '#E7E2D6',
          300: '#D3CCBE',
          400: '#857D6E',
          500: '#6E6659',
          600: '#5D574D',
          700: '#464139',
          800: '#2F2B25',
          900: '#1B1915',
        },
        emerald: {
          50: '#ECF6F0',
          100: '#D6EBDF',
          200: '#B0D8C2',
          300: '#7FBD9C',
          400: '#4C9C76',
          500: '#2A8058',
          600: '#1A6B47',
          700: '#145539',
          800: '#10452F',
          900: '#0C3726',
        },
        amber: {
          50: '#FCF4E6',
          100: '#F8E6C6',
          200: '#EFCE93',
          300: '#E2B05C',
          400: '#CE8F2E',
          500: '#B0741F',
          600: '#8F5C17',
          700: '#724A16',
          800: '#5C3D18',
          900: '#4A3216',
        },
        rose: {
          50: '#FBEEEC',
          100: '#F7DAD5',
          200: '#EDB6AC',
          300: '#DF8A7D',
          400: '#C65F52',
          500: '#AC4034',
          600: '#94302A',
          700: '#7A2723',
          800: '#64211F',
          900: '#521D1C',
        },
      },

      // ------------------------------------------------------------ typography
      fontFamily: {
        sans: ['"Inter Tight Variable"', '"Noto Sans Devanagari"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Fraunces Variable"', '"Tiro Devanagari Hindi"', 'Georgia', 'serif'],
        // Hindi headings get the Devanagari serif, which Fraunces cannot cover.
        deva: ['"Noto Sans Devanagari"', 'ui-sans-serif', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      fontSize: {
        '2xs': ['0.6875rem', { lineHeight: '1rem', letterSpacing: '0.04em' }],
      },
      letterSpacing: {
        display: '-0.022em',
        wider2: '0.14em',
      },

      // ---------------------------------------------------------------- shape
      // Flatter than the rounded-2xl-everywhere default, which reads like a
      // template. Cards are 14px, controls 10px, pills stay round.
      borderRadius: {
        md: '0.375rem',
        lg: '0.5rem',
        xl: '0.625rem',
        '2xl': '0.875rem',
        '3xl': '1.125rem',
      },
      boxShadow: {
        card: '0 1px 2px rgba(22,33,29,0.04)',
        line: '0 1px 0 rgba(22,33,29,0.04)',
        lift: '0 2px 4px rgba(22,33,29,0.04), 0 16px 32px -24px rgba(22,33,29,0.35)',
        pop: '0 1px 2px rgba(22,33,29,0.06), 0 24px 48px -24px rgba(22,33,29,0.30)',
        inset: 'inset 0 1px 0 rgba(255,255,255,0.14)',
      },
      transitionTimingFunction: {
        smooth: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      keyframes: {
        rise: {
          from: { opacity: '0', transform: 'translateY(10px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        fade: {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        shimmer: {
          from: { backgroundPosition: '-200% 0' },
          to: { backgroundPosition: '200% 0' },
        },
      },
      animation: {
        rise: 'rise 0.5s cubic-bezier(0.22, 1, 0.36, 1) both',
        fade: 'fade 0.35s ease both',
        shimmer: 'shimmer 1.8s linear infinite',
      },
    },
  },
  plugins: [],
}
