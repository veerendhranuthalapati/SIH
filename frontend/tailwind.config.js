module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        // Canvas & paper
        rice: {
          DEFAULT: '#F4F1E8',
          50: '#FBF9F4',
          100: '#F4F1E8',
          150: '#EFEBDD',
          200: '#E9E4D3',
          300: '#DDD6C0',
        },
        // Primary brand — deep forest
        forest: {
          DEFAULT: '#12372A',
          50: '#EEF4F0',
          100: '#D9E7DF',
          200: '#B4CFBF',
          300: '#88B39B',
          400: '#4E8668',
          500: '#2C6247',
          600: '#1B4634',
          700: '#12372A',
          800: '#0E2C21',
          900: '#0A231B',
          950: '#061711',
        },
        // Agricultural green — positive / selected / recommended
        leaf: {
          DEFAULT: '#5FAF72',
          50: '#F0F7F1',
          100: '#DEEEDF',
          200: '#C0DEC6',
          300: '#97CCA6',
          400: '#5FAF72',
          500: '#47995C',
          600: '#387A4A',
          700: '#2D623C',
          800: '#254F32',
          900: '#1E4029',
        },
        // Legacy alias (pre-redesign screens) → maps onto the leaf system
        kisan: {
          50: '#F0F7F1',
          100: '#DEEEDF',
          200: '#C0DEC6',
          300: '#97CCA6',
          400: '#5FAF72',
          500: '#47995C',
          600: '#387A4A',
          700: '#2D623C',
          800: '#254F32',
          900: '#1E4029',
        },
        // Warm earth neutrals
        earth: {
          DEFAULT: '#D7C6A4',
          100: '#F3EDDF',
          200: '#E8DCC4',
          300: '#D7C6A4',
          400: '#C6AD82',
          500: '#AB9062',
          600: '#8B7350',
          700: '#6E5B41',
        },
        // Accent amber — attention / opportunity / forecast
        gold: {
          DEFAULT: '#E5A83B',
          100: '#FBF1DC',
          200: '#F6E0B4',
          300: '#EEC77E',
          400: '#E5A83B',
          500: '#D2901F',
          600: '#AA720F',
          700: '#7E5409',
        },
        // Ink / structure
        charcoal: {
          DEFAULT: '#11151A',
          50: '#F4F5F6',
          100: '#E6E8EA',
          200: '#CBD0D6',
          300: '#A6ADB6',
          400: '#767F8A',
          500: '#55606C',
          600: '#3D4753',
          700: '#2A333E',
          800: '#181D24',
          900: '#11151A',
        },
      },
      boxShadow: {
        panel: '0 1px 2px rgba(17,21,26,0.05), 0 10px 28px -18px rgba(17,21,26,0.25)',
        lift: '0 2px 4px rgba(17,21,26,0.06), 0 18px 44px -20px rgba(17,21,26,0.35)',
        hero: 'inset 0 1px 0 rgba(255,255,255,0.06), 0 30px 60px -30px rgba(6,23,17,0.55)',
      },
      fontFamily: {
        sans: [
          'Inter',
          'Manrope',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'sans-serif',
        ],
      },
      maxWidth: {
        shell: '1440px',
      },
    },
  },
  plugins: [],
};
