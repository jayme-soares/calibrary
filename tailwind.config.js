/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['class'],
  theme: {
    // Mobile-first breakpoints matching the spec: 320px (base), 768px (tablet), 1024px (desktop)
    screens: {
      sm: '480px',
      md: '768px',
      lg: '1024px',
      xl: '1280px',
    },
    extend: {
      colors: {
        eink: {
          bg: '#E8E6E1',
          text: '#1a1a1a',
          border: '#D3D1C7',
          muted: '#888780',
        },
        night: {
          bg: '#1a1a1a',
          text: '#E8E6E1',
          border: '#333330',
          muted: '#777770',
        },
      },
      fontFamily: {
        reading: ['Georgia', 'Garamond', 'serif'],
        ui: [
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'sans-serif',
        ],
      },
      lineHeight: {
        reading: '1.95',
      },
      spacing: {
        touch: '48px',
      },
    },
  },
  plugins: [],
}
