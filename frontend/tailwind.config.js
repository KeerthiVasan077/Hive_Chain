/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#090B10',
        surface: '#121620',
        honey: {
          400: '#FBBF24',
          500: '#F59E0B',
          600: '#D97706',
        },
        cream: '#FEF3C7',
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      keyframes: {
        shimmer: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(100%)' },
        },
        pulseAmber: {
          '0%, 100%': { opacity: '0.65', transform: 'scale(1)' },
          '50%': { opacity: '1', transform: 'scale(1.12)' },
        },
        crimsonPulse: {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(239, 68, 68, 0.35)' },
          '50%': { boxShadow: '0 0 24px 2px rgba(239, 68, 68, 0.5)' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.8s infinite linear',
        'pulse-amber': 'pulseAmber 2.4s ease-in-out infinite',
        'crimson-pulse': 'crimsonPulse 2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
