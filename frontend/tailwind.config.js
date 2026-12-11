/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Public Sans"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        canvas: '#F4F5F7',
        surface: '#FFFFFF',
        inset: '#ECEFF3',
        shell: '#132238',
        ink: '#111827',
        muted: '#475569',
        hairline: '#DCE1E8',
        cobalt: '#1E40AF',
      },
    },
  },
  plugins: [],
};
