/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        rv: {
          gold: '#B08401',      // Mustard Gold - Primary Accent
          goldHover: '#967001',
          rose: '#D49E8D',      // Dusty Rose - Secondary Accent
          roseHover: '#C48B79',
          beige: '#DED1BD',     // Warm Beige - Light Surfaces
          ivory: '#FAF6F2',     // Soft Ivory - Light Main Background
          brown: '#683B2B',     // Deep Brown - Light Main Text
          brownLight: '#8A523E',
          
          // Dark Theme Palette
          darkBg: '#211A17',        // Dark Main Background
          darkSurface: '#30231E',   // Dark Main Surfaces
          darkSurface2: '#3D2C25',  // Dark Secondary Surfaces
          darkBorder: '#4E3A32',
          darkText: '#FAF6F2',      // Dark Main Text
          darkMuted: '#B8A89F',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'Consolas', 'monospace']
      }
    },
  },
  plugins: [],
}
