/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#0076F8',
          hover: '#005ec4',
          accent: '#02D0F8',
          soft: '#E8F5FF',
        },
        navy: '#14213D',
        surface: {
          bg: '#F6F8FC',
          card: '#FFFFFF',
          border: '#E8EEF7',
        },
        ink: {
          primary: '#0F172A',
          secondary: '#475569',
          muted: '#94A3B8',
        },
        danger: {
          DEFAULT: '#DC2626',
          soft: '#FEF2F2',
        },
        status: {
          menunggu: '#DC2626',
          menungguBg: '#FEF2F2',
          diproses: '#0284C7',
          diprosesBg: '#E0F2FE',
          selesai: '#0076F8',
          selesaiBg: '#E8F5FF',
        },
        category: {
          sampah: '#EA8A24',
          limbah: '#9A3412',
          air: '#D94C4C',
          udara: '#64748B',
          hutan: '#D6A000',
          ekosistem: '#8958C9',
          tambang: '#B96A3C',
          drainase: '#287FC5',
          lainnya: '#334155',
        }
      },
      fontFamily: {
        sans: ['var(--font-poppins)', 'Poppins', 'system-ui', 'sans-serif'],
        display: ['var(--font-jakarta)', 'var(--font-poppins)', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        subtle: '0 1px 3px 0 rgba(15, 23, 42, 0.04), 0 1px 2px -1px rgba(15, 23, 42, 0.04)',
        card: '0 4px 12px -2px rgba(15, 23, 42, 0.05), 0 2px 6px -2px rgba(15, 23, 42, 0.05)',
        dropdown: '0 10px 25px -5px rgba(15, 23, 42, 0.1), 0 8px 10px -6px rgba(15, 23, 42, 0.08)',
      },
      borderRadius: {
        card: '18px',
        btn: '12px',
      }
    },
  },
  plugins: [],
}
