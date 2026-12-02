/** @type {import('tailwindcss').Config} */
// Los colores, la tipografía, los radios y el movimiento salen de los tokens de src/styles/tokens.css
// (kit-estilo-lapacho). La paleta por defecto de Tailwind se reemplaza: no queda ningún color fijo disponible.
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      inherit: 'inherit',
      bg: 'var(--bg)',
      surface: { DEFAULT: 'var(--surface)', 2: 'var(--surface-2)', 3: 'var(--surface-3)' },
      line: { DEFAULT: 'var(--line)', strong: 'var(--line-strong)', field: 'var(--field-line)' },
      ink: { DEFAULT: 'var(--text)', 2: 'var(--text-2)', 3: 'var(--text-3)' },
      accent: {
        DEFAULT: 'var(--accent)',
        hover: 'var(--accent-hover)',
        on: 'var(--on-accent)',
        text: 'var(--accent-text)',
        soft: 'var(--accent-soft)',
        line: 'var(--accent-line)',
      },
      focus: 'var(--focus)',
      ok: { DEFAULT: 'var(--ok)', soft: 'var(--ok-soft)' },
      warn: { DEFAULT: 'var(--warn)', soft: 'var(--warn-soft)' },
      danger: { DEFAULT: 'var(--danger)', soft: 'var(--danger-soft)', ink: 'var(--danger-ink)' },
      info: { DEFAULT: 'var(--info)', soft: 'var(--info-soft)' },
      side: {
        bg: 'var(--side-bg)',
        line: 'var(--side-line)',
        text: 'var(--side-text)',
        'text-2': 'var(--side-text-2)',
        hover: 'var(--side-hover)',
        'active-bg': 'var(--side-active-bg)',
        'active-text': 'var(--side-active-text)',
        mark: 'var(--side-mark)',
      },
      scrim: 'var(--scrim)',
      chart: { 1: 'var(--chart-1)', 2: 'var(--chart-2)' },
    },
    fontFamily: {
      sans: ['var(--font)'],
    },
    fontSize: {
      xs: ['var(--fs-xs)', { lineHeight: '1.45' }],
      sm: ['var(--fs-sm)', { lineHeight: '1.5' }],
      base: ['var(--fs-base)', { lineHeight: '1.5' }],
      md: ['var(--fs-md)', { lineHeight: '1.4' }],
      lg: ['var(--fs-lg)', { lineHeight: '1.3' }],
      xl: ['var(--fs-xl)', { lineHeight: '1.15' }],
      '2xl': ['var(--fs-2xl)', { lineHeight: '1.05' }],
    },
    borderRadius: {
      none: '0',
      DEFAULT: 'var(--r-sm)',
      sm: 'var(--r-sm)',
      md: 'var(--r-md)',
      lg: 'var(--r-lg)',
      full: '9999px',
    },
    // Solo flota lo que de verdad flota (menús, avisos, paneles sobre el mapa): una sola sombra.
    boxShadow: {
      none: 'none',
      pop: 'var(--shadow-pop)',
    },
    extend: {
      transitionTimingFunction: {
        out: 'var(--ease-out)',
        'in-out': 'var(--ease-in-out)',
        drawer: 'var(--ease-drawer)',
      },
      transitionDuration: {
        press: 'var(--t-press)',
        fast: 'var(--t-fast)',
        base: 'var(--t-base)',
        slow: 'var(--t-slow)',
      },
    },
  },
  plugins: [],
}
