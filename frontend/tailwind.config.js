/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        cinema: {
          bg: '#09090b',
          panel: '#121216',
          card: '#18181f',
          border: '#272732',
          accent: '#f59e0b',
          cyan: '#06b6d4'
        }
      }
    }
  },
  plugins: []
};
