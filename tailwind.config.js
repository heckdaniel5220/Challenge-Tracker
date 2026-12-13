/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0b0f17',
        panel: '#121826',
        panel2: '#182033',
        line: '#243049',
        muted: '#8b97b0',
        accent: '#4f8cff',
        pos: '#22c55e',
        neg: '#ef4444',
        warn: '#f59e0b'
      },
      fontFamily: { mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'] }
    }
  },
  plugins: []
};
