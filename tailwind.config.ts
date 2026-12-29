import type { Config } from 'tailwindcss';

export default {
  darkMode: ['class'],
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    // Shared class strings (page frames) live here; without it their classes are never generated
    './src/lib/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    /*
     * The design system — see src/docs/design-system/Tokens.mdx. These keys REPLACE Tailwind's defaults, so a size,
     * weight, radius or shadow outside the scale does not exist (and scripts/design-audit/token-lint.mjs bans the
     * arbitrary [..] values that would get around it).
     */
    // 7-step type scale, each size with its line height
    fontSize: {
      xs: ['0.75rem', { lineHeight: '1rem' }], // 12/16 metadata, counters, overline — never table data or errors
      sm: ['0.875rem', { lineHeight: '1.25rem' }], // 14/20 default: body, tables, fields, buttons, badges
      base: ['1rem', { lineHeight: '1.5rem' }], // 16/24 reading text, page description, fields on phones
      lg: ['1.125rem', { lineHeight: '1.75rem' }], // 18/28 card and dialog titles
      xl: ['1.25rem', { lineHeight: '1.75rem' }], // 20/28 section titles (h2)
      '2xl': ['1.5rem', { lineHeight: '2rem' }], // 24/32 page title on phones, KPI figure
      '3xl': ['1.875rem', { lineHeight: '2.25rem' }], // 30/36 page title from md up (h1)
    },
    fontWeight: {
      normal: '400', // text
      medium: '500', // labels, buttons, badges
      semibold: '600', // titles, figures
    },
    // 3 radii (+ full for avatars and dots)
    borderRadius: {
      none: '0',
      sm: 'calc(var(--radius) - 8px)', // 4 px: badge, text chip, checkbox, menu/tab item, inline focus ring
      DEFAULT: 'calc(var(--radius) - 8px)', // kept so nothing renders square, but token-lint bans bare `rounded`
      md: 'calc(var(--radius) - 4px)', // 8 px: controls, floating layers, anything nested in a 12 px surface
      lg: 'var(--radius)', // 12 px: surfaces on the page background only (card, dialog, status strip, page tiles)
      full: '9999px',
    },
    // 3 elevations: flat (in-page content keeps a 1 px border), raised (clickable cards), overlay
    boxShadow: {
      none: 'none',
      sm: '0 1px 2px 0 rgb(16 24 40 / 0.06)',
      lg: '0 12px 24px -6px rgb(16 24 40 / 0.14), 0 4px 8px -4px rgb(16 24 40 / 0.08)',
    },
    extend: {
      transitionProperty: { width: 'width' },
      screens: {
        // Content stops widening here (see src/lib/page-frames.ts)
        '3xl': '2036px',
      },
      spacing: {
        '15': '3.75rem', // 60 px page gutter on very wide screens
        '18': '4.5rem', // 72 px: page-size and zoom controls
        '144': '36rem', // 576 px: kanban column height
      },
      maxWidth: {
        page: '2036px',
      },
      backgroundImage: {
        // the navigation surface (header, mobile menu): barely darker at the bottom
        nav: 'linear-gradient(to bottom, hsl(var(--nav-from)), hsl(var(--nav-to)))',
      },
      fontFamily: {
        body: ['var(--font-inter)', 'sans-serif'],
        headline: ['var(--font-inter)', 'sans-serif'],
        code: ['var(--font-jetbrains-mono)', 'monospace'],
        // font-mono used to fall back to the system's monospace while JetBrains Mono was loaded for nothing
        mono: ['var(--font-jetbrains-mono)', 'monospace'],
      },
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
          hover: 'hsl(var(--primary-hover))',
          text: 'hsl(var(--primary-text))',
          subtle: 'hsl(var(--primary) / 0.08)',
          border: 'hsl(var(--primary) / 0.3)',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
          hover: 'hsl(var(--destructive-hover))',
          subtle: 'hsl(var(--destructive) / 0.08)',
          border: 'hsl(var(--destructive) / 0.3)',
        },
        warning: {
          DEFAULT: 'hsl(var(--warning))',
          foreground: 'hsl(var(--warning-foreground))',
          hover: 'hsl(var(--warning-hover))',
          text: 'hsl(var(--warning-text))',
          subtle: 'hsl(var(--warning) / 0.12)',
          'subtle-hover': 'hsl(var(--warning) / 0.2)',
          border: 'hsl(var(--warning) / 0.45)',
        },
        success: {
          DEFAULT: 'hsl(var(--success))',
          foreground: 'hsl(var(--success-foreground))',
          hover: 'hsl(var(--success-hover))',
          subtle: 'hsl(var(--success) / 0.08)',
          border: 'hsl(var(--success) / 0.3)',
        },
        info: {
          DEFAULT: 'hsl(var(--info))',
          text: 'hsl(var(--info-text))',
          subtle: 'hsl(var(--info) / 0.08)',
          border: 'hsl(var(--info) / 0.3)',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
          // half-strength secondary surface: table row hover, read-only zones
          subtle: 'hsl(var(--muted) / 0.5)',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        chart: {
          '1': 'hsl(var(--chart-1))',
          '2': 'hsl(var(--chart-2))',
          '3': 'hsl(var(--chart-3))',
          '4': 'hsl(var(--chart-4))',
          '5': 'hsl(var(--chart-5))',
        },
        phase: {
          preparation: 'hsl(var(--phase-preparation))',
          passation: 'hsl(var(--phase-passation))',
          execution: 'hsl(var(--phase-execution))',
          payment: 'hsl(var(--phase-payment))',
        },
      },
      keyframes: {
        'skeleton-reveal': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
      },
      animation: {
        // Held invisible for 150 ms, so a load that ends sooner never flashes a skeleton
        'skeleton-reveal': 'skeleton-reveal 200ms ease-out 150ms both',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
} satisfies Config;
