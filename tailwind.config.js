/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'Consolas', 'monospace'],
      },
      colors: {
        policial: {
          950: '#09111e',
          900: '#0f172a',
          800: '#1e293b',
          700: '#334155',
          600: '#1d4ed8',
          500: '#2563eb',
        },
        rural: {
          700: '#15803d',
          600: '#16a34a',
        }
      }
    },
  },
  plugins: [],
}
