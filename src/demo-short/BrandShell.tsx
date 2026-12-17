import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  interpolate,
  Sequence,
  Series,
  staticFile,
  useCurrentFrame,
  Video,
} from 'remotion';
import type { DemoShortThemeTokens } from './theme';

export const FPS = 30;
export const INTRO_SHORT_FRAMES = 72; // 2.4s (intro_shorts_*.mp4)

export function resolveMediaSrc(src: string): string {
  if (/^https?:\/\//i.test(src)) {
    return src;
  }
  return staticFile(src);
}

export const ShortWithOutro: React.FC<{
  theme: DemoShortThemeTokens;
  mainFrames: number;
  children: React.ReactNode;
}> = ({ theme, mainFrames, children }) => {
  return (
    <AbsoluteFill style={{ backgroundColor: theme.bgColor }}>
      <Sequence from={mainFrames} durationInFrames={INTRO_SHORT_FRAMES}>
        <Audio src={staticFile('intro/trilha_shorts.wav')} volume={0.6} />
      </Sequence>

      <Series>
        <Series.Sequence durationInFrames={mainFrames}>
          {children}
        </Series.Sequence>

        <Series.Sequence durationInFrames={INTRO_SHORT_FRAMES}>
          <AbsoluteFill style={{ backgroundColor: theme.bgColor }}>
            <Video
              src={staticFile(theme.introVideoPath)}
              muted
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
              }}
            />
          </AbsoluteFill>
        </Series.Sequence>
      </Series>
    </AbsoluteFill>
  );
};

export const BrandBackground: React.FC<{
  theme: DemoShortThemeTokens;
  children: React.ReactNode;
}> = ({ theme, children }) => {
  return (
    <AbsoluteFill
      style={{
        backgroundColor: theme.bgColor,
        backgroundImage: `radial-gradient(${theme.dotColor} 2px, transparent 2px)`,
        backgroundSize: '30px 30px',
        color: theme.textPrimary,
        fontFamily: 'Ubuntu, system-ui, -apple-system, sans-serif',
        overflow: 'hidden',
      }}
    >
      {/* Brilho radial suave da paleta */}
      <div
        style={{
          position: 'absolute',
          top: '30%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: '880px',
          height: '880px',
          borderRadius: '50%',
          background: `radial-gradient(circle, ${theme.glowColor} 0%, rgba(0,0,0,0) 70%)`,
          filter: 'blur(44px)',
          pointerEvents: 'none',
        }}
      />

      {/* Símbolos decorativos da marca nos cantos */}
      <Img
        src={staticFile(theme.symbols.plus)}
        style={{
          position: 'absolute',
          top: 40,
          left: 44,
          width: 34,
          transform: 'rotate(-14deg)',
          pointerEvents: 'none',
        }}
      />
      <Img
        src={staticFile(theme.symbols.cross)}
        style={{
          position: 'absolute',
          top: 44,
          right: 48,
          width: 30,
          transform: 'rotate(18deg)',
          pointerEvents: 'none',
        }}
      />
      <Img
        src={staticFile(theme.symbols.starPrimary)}
        style={{
          position: 'absolute',
          bottom: 102,
          left: 28,
          width: 44,
          zIndex: 5,
          pointerEvents: 'none',
        }}
      />
      <Img
        src={staticFile(theme.symbols.starSecondary)}
        style={{
          position: 'absolute',
          bottom: 102,
          right: 28,
          width: 44,
          zIndex: 5,
          pointerEvents: 'none',
        }}
      />

      {children}
    </AbsoluteFill>
  );
};

export const BrandHeader: React.FC<{
  theme: DemoShortThemeTokens;
  badgeLabel?: string;
}> = ({ theme, badgeLabel = 'PROJETO AUTORAL • DEV & GAME DEV' }) => {
  return (
    <div
      style={{
        position: 'absolute',
        top: 34,
        left: 0,
        right: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
        zIndex: 40,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <span style={{ fontSize: 44, fontWeight: 900, color: theme.primary, lineHeight: 1 }}>
          {'{'}
        </span>
        <Img
          src={staticFile(theme.logoPath)}
          style={{ height: 54, objectFit: 'contain' }}
        />
        <span style={{ fontSize: 44, fontWeight: 900, color: theme.primary, lineHeight: 1 }}>
          {'}'}
        </span>
      </div>

      <div
        style={{
          backgroundColor: theme.badgeBg,
          color: theme.badgeText,
          padding: '5px 20px',
          borderRadius: '9999px',
          fontSize: 14,
          fontWeight: 900,
          letterSpacing: '0.06em',
          boxShadow: theme.shadowCard,
        }}
      >
        {badgeLabel}
      </div>
    </div>
  );
};

export const XpProgressBar: React.FC<{
  theme: DemoShortThemeTokens;
  mainFrames: number;
  width?: string;
}> = ({ theme, mainFrames, width = '90%' }) => {
  const frame = useCurrentFrame();
  const xpPercent = Math.min(
    100,
    Math.round(
      interpolate(frame, [0, Math.max(15, mainFrames - 18)], [15, 100], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      }),
    ),
  );

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, width }}>
      <span style={{ fontSize: 15, fontWeight: 900, color: theme.primary }}>XP</span>
      <div
        style={{
          flex: 1,
          height: 12,
          backgroundColor: theme.xpTrackBg,
          borderRadius: '9999px',
          overflow: 'hidden',
          padding: 2,
        }}
      >
        <div
          style={{
            width: `${xpPercent}%`,
            height: '100%',
            borderRadius: '9999px',
            background: theme.xpGradient,
          }}
        />
      </div>
      <span
        style={{
          fontSize: 14,
          fontWeight: 900,
          color: theme.textPrimary,
          minWidth: 44,
          textAlign: 'right',
        }}
      >
        {xpPercent}%
      </span>
    </div>
  );
};

export const BrandFooter: React.FC<{
  theme: DemoShortThemeTokens;
  projectUrl?: string;
}> = ({ theme, projectUrl }) => {
  const cleanUrl = projectUrl?.trim();

  return (
    <div
      style={{
        position: 'absolute',
        bottom: 22,
        left: 0,
        right: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 6,
        zIndex: 45,
      }}
    >
      {cleanUrl ? (
        <div
          style={{
            backgroundColor: theme.primary,
            color: '#FFFFFF',
            padding: '4px 16px',
            borderRadius: '9999px',
            fontSize: 14,
            fontWeight: 800,
            maxWidth: '880px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {cleanUrl}
        </div>
      ) : null}

      <div
        style={{
          backgroundColor: theme.footerBg,
          border: `2px solid ${theme.footerBorder}`,
          padding: '7px 22px',
          borderRadius: '9999px',
          fontSize: 15,
          fontWeight: 700,
          color: theme.footerText,
          boxShadow: theme.shadowCard,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <span style={{ color: theme.primary, fontWeight: 900 }}>{'{'}</span>
        <span>
          Desenvolvido por{' '}
          <span style={{ color: theme.primary, fontWeight: 900 }}>Camis GameDev</span> (
          <span style={{ color: theme.footerLink }}>http://cmbelem.vercel.app/</span>)
        </span>
        <span style={{ color: theme.primary, fontWeight: 900 }}>{'}'}</span>
      </div>
    </div>
  );
};
