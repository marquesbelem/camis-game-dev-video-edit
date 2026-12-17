import type { DemoShortPaletteId, DemoShortThemeMode } from './types';

export interface DemoShortThemeTokens {
  mode: DemoShortThemeMode;
  palette: DemoShortPaletteId;
  bgColor: string;
  dotColor: string;
  glowColor: string;
  surfaceBg: string;
  surfaceAltBg: string;
  mediaBackdropBg: string;
  textPrimary: string;
  textSecondary: string;
  primary: string;
  accent: string;
  accentTextOnFill: string;
  borderPrimary: string;
  borderAccent: string;
  badgeBg: string;
  badgeText: string;
  xpTrackBg: string;
  xpGradient: string;
  captionCardBg: string;
  captionCardBorder: string;
  captionText: string;
  captionActiveBg: string;
  captionActiveText: string;
  footerBg: string;
  footerBorder: string;
  footerText: string;
  footerLink: string;
  logoPath: string;
  introVideoPath: string;
  symbols: {
    plus: string;
    cross: string;
    starPrimary: string;
    starSecondary: string;
  };
  shadowCard: string;
}

const PALETTE_ACCENTS: Record<
  DemoShortPaletteId,
  {
    primary: string;
    accent: string;
    accentTextOnFill: string;
    xpGradient: string;
    glowLight: string;
    glowDark: string;
    logoLight: string;
    logoDark: string;
    plusSymbol: string;
    crossSymbol: string;
    starPrimary: string;
    starSecondary: string;
  }
> = {
  'neon-blue': {
    primary: '#2563EB',
    accent: '#F59E0B',
    accentTextOnFill: '#0F172A',
    xpGradient: 'linear-gradient(90deg, #2563EB 0%, #38BDF8 55%, #F59E0B 100%)',
    glowLight: 'rgba(37, 99, 235, 0.16)',
    glowDark: 'rgba(56, 189, 248, 0.35)',
    logoLight: 'brand-assets/logo/AMARELO E AZUL.png',
    logoDark: 'brand-assets/logo/BRANCO E AZUL.png',
    plusSymbol: 'brand-assets/simbolos/+ AZUL.png',
    crossSymbol: 'brand-assets/simbolos/X AMARELO.png',
    starPrimary: 'brand-assets/simbolos/ESTRELA AZUL.png',
    starSecondary: 'brand-assets/simbolos/ESTRELA AMARELA.png',
  },
  'crimson-rose': {
    primary: '#E11D48',
    accent: '#F59E0B',
    accentTextOnFill: '#0F172A',
    xpGradient: 'linear-gradient(90deg, #BE123C 0%, #E11D48 55%, #F59E0B 100%)',
    glowLight: 'rgba(225, 29, 72, 0.15)',
    glowDark: 'rgba(225, 29, 72, 0.36)',
    logoLight: 'brand-assets/logo/AMARELO E ROXO.png',
    logoDark: 'brand-assets/logo/BRANCO E AMARELO.png',
    plusSymbol: 'brand-assets/simbolos/+ ROXO.png',
    crossSymbol: 'brand-assets/simbolos/X AMARELO.png',
    starPrimary: 'brand-assets/simbolos/ESTRELA ROXA.png',
    starSecondary: 'brand-assets/simbolos/ESTRELA AMARELA.png',
  },
  'solar-orange': {
    primary: '#EA580C',
    accent: '#F59E0B',
    accentTextOnFill: '#0F172A',
    xpGradient: 'linear-gradient(90deg, #EA580C 0%, #F97316 55%, #FACC15 100%)',
    glowLight: 'rgba(234, 88, 12, 0.16)',
    glowDark: 'rgba(249, 115, 22, 0.35)',
    logoLight: 'brand-assets/logo/PRETO.png',
    logoDark: 'brand-assets/logo/BRANCO E AMARELO.png',
    plusSymbol: 'brand-assets/simbolos/+ AMARELO.png',
    crossSymbol: 'brand-assets/simbolos/X PRETO.png',
    starPrimary: 'brand-assets/simbolos/ESTRELA AMARELA.png',
    starSecondary: 'brand-assets/simbolos/ESTRELA ROXA.png',
  },
};

export function resolveDemoShortTheme(
  mode: DemoShortThemeMode,
  palette: DemoShortPaletteId,
): DemoShortThemeTokens {
  const p = PALETTE_ACCENTS[palette] ?? PALETTE_ACCENTS['neon-blue'];

  if (mode === 'dark') {
    const darkBg = palette === 'neon-blue' ? '#090D1A' : '#0B0719';
    return {
      mode,
      palette,
      bgColor: darkBg,
      dotColor: 'rgba(148, 163, 184, 0.22)',
      glowColor: p.glowDark,
      surfaceBg: 'rgba(15, 23, 42, 0.94)',
      surfaceAltBg: '#161E35',
      mediaBackdropBg: '#020617',
      textPrimary: '#F8FAFC',
      textSecondary: '#CBD5E1',
      primary: p.primary,
      accent: p.accent,
      accentTextOnFill: p.accentTextOnFill,
      borderPrimary: p.primary,
      borderAccent: p.accent,
      badgeBg: p.accent,
      badgeText: p.accentTextOnFill,
      xpTrackBg: '#1E293B',
      xpGradient: p.xpGradient,
      captionCardBg: 'rgba(11, 7, 25, 0.92)',
      captionCardBorder: p.accent,
      captionText: '#F8FAFC',
      captionActiveBg: p.accent,
      captionActiveText: '#0F172A',
      footerBg: 'rgba(15, 23, 42, 0.92)',
      footerBorder: 'rgba(148, 163, 184, 0.35)',
      footerText: '#E2E8F0',
      footerLink: '#38BDF8',
      logoPath: p.logoDark,
      introVideoPath: 'intro/intro_shorts_escuro_1080x1920.mp4',
      symbols: {
        plus: p.plusSymbol,
        cross: p.crossSymbol,
        starPrimary: p.starPrimary,
        starSecondary: p.starSecondary,
      },
      shadowCard: '0 20px 45px rgba(0, 0, 0, 0.72)',
    };
  }

  return {
    mode,
    palette,
    bgColor: '#F8FAFC',
    dotColor: 'rgba(15, 23, 42, 0.10)',
    glowColor: p.glowLight,
    surfaceBg: 'rgba(255, 255, 255, 0.96)',
    surfaceAltBg: '#F1F5F9',
    mediaBackdropBg: '#0F172A',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    primary: p.primary,
    accent: p.accent,
    accentTextOnFill: p.accentTextOnFill,
    borderPrimary: p.primary,
    borderAccent: p.accent,
    badgeBg: p.primary,
    badgeText: '#FFFFFF',
    xpTrackBg: '#E2E8F0',
    xpGradient: p.xpGradient,
    captionCardBg: 'rgba(15, 23, 42, 0.92)',
    captionCardBorder: p.accent,
    captionText: '#FFFFFF',
    captionActiveBg: p.accent,
    captionActiveText: '#0F172A',
    footerBg: 'rgba(255, 255, 255, 0.94)',
    footerBorder: 'rgba(15, 23, 42, 0.14)',
    footerText: '#1E293B',
    footerLink: p.primary,
    logoPath: p.logoLight,
    introVideoPath: 'intro/intro_shorts_claro_1080x1920.mp4',
    symbols: {
      plus: p.plusSymbol,
      cross: p.crossSymbol,
      starPrimary: p.starPrimary,
      starSecondary: p.starSecondary,
    },
    shadowCard: '0 18px 40px rgba(15, 23, 42, 0.14)',
  };
}
