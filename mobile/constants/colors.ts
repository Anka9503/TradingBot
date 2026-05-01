// ── Anka Trading Premium Design System ──────────────────
// Theme: "Midnight Luxe" — Cyan/Violet gradient + Neon accents

export const Colors = {
  // ── Primary Gradient ──
  primary: '#00D4FF',        // Bright cyan
  primaryDark: '#00B4DB',
  primaryGlow: 'rgba(0, 212, 255, 0.15)',
  primaryGlowStrong: 'rgba(0, 212, 255, 0.30)',
  accent: '#8B5CF6',         // Violet
  accentGlow: 'rgba(139, 92, 246, 0.20)',
  gold: '#FFD700',           // Anka Score gold accent
  goldGlow: 'rgba(255, 215, 0, 0.15)',

  // ── Backgrounds ──
  bgDark: '#050810',         // Near-black with blue tint
  bgSurface: '#0C1220',      // Card surface
  bgCard: '#111B2E',         // Elevated card
  bgCardHover: '#162236',    // Card hover/active
  bgElevated: '#182640',     // Highest elevation

  // ── Glass / Border ──
  glass: 'rgba(12, 18, 32, 0.85)',
  glassBorder: 'rgba(255, 255, 255, 0.06)',
  glassBorderHover: 'rgba(255, 255, 255, 0.12)',
  glowBorderCyan: 'rgba(0, 212, 255, 0.25)',
  glowBorderViolet: 'rgba(139, 92, 246, 0.25)',

  // ── Text ──
  textMain: '#FFFFFF',
  textSecondary: '#94A3B8',
  textMuted: '#475569',
  textGradientStart: '#00D4FF',
  textGradientEnd: '#8B5CF6',

  // ── Status ──
  success: '#00FF88',        // Neon green
  successDark: '#00CC6A',
  successGlow: 'rgba(0, 255, 136, 0.12)',
  successGlowStrong: 'rgba(0, 255, 136, 0.25)',

  danger: '#FF4D6A',         // Bright coral
  dangerDark: '#E63950',
  dangerGlow: 'rgba(255, 77, 106, 0.12)',
  dangerGlowStrong: 'rgba(255, 77, 106, 0.25)',

  warning: '#FFB800',        // Amber
  warningGlow: 'rgba(255, 184, 0, 0.15)',

  // ── Trading ──
  buyColor: '#00FF88',
  sellColor: '#FF4D6A',
  waitColor: '#475569',
} as const;

export const Radius = {
  full: 9999,  // Pill shape
  xl: 20,
  lg: 16,
  md: 12,
  sm: 8,
  xs: 6,
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

// Predefined shadow configs for glow effects
export const Shadows = {
  cardDefault: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  cardGlow: (color: string) => ({
    shadowColor: color,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 10,
  }),
  neonGlow: (color: string) => ({
    shadowColor: color,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 12,
  }),
} as const;
