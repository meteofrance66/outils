import type { Config } from 'tailwindcss';

// Les couleurs viennent de variables CSS (globals.css) => mode sombre sans duplication.
// Avec une opacité (« bg-primary/10 »), color-mix : sans lui, Tailwind ne génère pas la classe pour une variable. Sans opacité,
// la variable telle quelle, pour que les exports lisent toujours un fond en rgb() (ExportJpg, FormatExport).
// Tailwind 3 accepte une fonction comme couleur ; son type ne la déclare plus, d'où la conversion.
const v = (n: string) =>
  (({ opacityValue }: { opacityValue?: string }) =>
    opacityValue === undefined || opacityValue === '1' || opacityValue.startsWith('var(') ? `var(--${n})` : `color-mix(in srgb, var(--${n}) calc(${opacityValue} * 100%), transparent)`) as unknown as string;
export default {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: v('bg'), surface: v('surface'), text: v('text'), muted: v('muted'),
        border: v('border'), primary: v('primary'), danger: v('danger'),
        ok: v('ok'), warn: v('warn'), anthracite: v('anthracite'),
        brand: v('brand'), 'brand-soft': v('brand-soft'),
      },
      borderRadius: { xl: '14px' },
    },
  },
  plugins: [],
} satisfies Config;
