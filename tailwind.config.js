/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#0B131F',
          900: '#111B2A',
          850: '#162336',
          800: '#1B2B42',
          700: '#263C58',
          600: '#334E70',
        },
        amber: {
          rescue: '#EAB83E',
          dim: '#B88D24',
        },
        signal: {
          critical: '#E35858',
          verified: '#49B88A',
          info: '#5CA4EA',
        },
        ink: {
          primary: '#F4F6F8',
          secondary: '#B2C0D1',
          muted: '#7E90A6',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Manrope', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
