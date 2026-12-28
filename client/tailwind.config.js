/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
        display: ['Inter', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#fdf3f4',
          100: '#fbe6e9',
          200: '#f5ccd2',
          300: '#eaa4ae',
          400: '#d87080',
          500: '#b34052',
          600: '#8F2635', // Mẫu A Primary Burgundy
          700: '#70202D', // Mẫu A Deep Burgundy
          800: '#5c1a25',
          900: '#4a151e',
          950: '#2d0a10',
        },
        rms: {
          primary: '#8F2635',
          deep: '#70202D',
          bg: '#F5F5F5',
          card: '#FFFFFF',
          text: '#292929',
          muted: '#777777',
          border: '#E5E5E5',
        },
      },
    },
  },
  plugins: [],
}
