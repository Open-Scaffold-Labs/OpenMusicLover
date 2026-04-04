export default {
  content: [
    './index.html',
    './src/**/*.{js,jsx}',
  ],
  theme: {
    extend: {
      colors: {
        primary: '#0a0e1a',
        'primary-light': '#111827',
        accent: '#3b82f6',
        'accent-dark': '#2563eb',
        secondary: '#1e293b',
        warm: '#ec4899',
        gold: '#3b82f6',
        'gold-light': '#60a5fa',
        'gold-dark': '#2563eb',
      },
      fontFamily: {
        display: ['Outfit', 'sans-serif'],
        body: ['Space Grotesk', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
