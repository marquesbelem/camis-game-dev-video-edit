import React from 'react';
import {
  Audio,
  type CalculateMetadataFunction,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
  Video,
} from 'remotion';
import {
  BrandBackground,
  BrandFooter,
  BrandHeader,
  FPS,
  INTRO_SHORT_FRAMES,
  resolveMediaSrc,
  ShortWithOutro,
  XpProgressBar,
} from './BrandShell';
import { resolveDemoShortTheme } from './theme';
import type { DemoShortProps } from './types';

const MAX_DEMO_MAIN_SEC = 57.6; // 57.6s + 2.4s intro = 60.0s máx.
const MAX_PLAYBACK_RATE = 1.75;

export function computeDemoTiming(demoDurationSec: number) {
  const safeDuration = Math.max(2, demoDurationSec || 15);
  if (safeDuration <= MAX_DEMO_MAIN_SEC) {
    return {
      playbackRate: 1,
      mainDurationSec: safeDuration,
    };
  }
  const playbackRate = Math.min(
    MAX_PLAYBACK_RATE,
    Number((safeDuration / MAX_DEMO_MAIN_SEC).toFixed(3)),
  );
  return {
    playbackRate,
    mainDurationSec: Math.min(MAX_DEMO_MAIN_SEC, safeDuration / playbackRate),
  };
}

export const calculateDemoShortMetadata: CalculateMetadataFunction<DemoShortProps> = ({
  props,
}) => {
  const { mainDurationSec } = computeDemoTiming(props.demoDurationSec);
  const mainFrames = Math.max(FPS, Math.ceil(mainDurationSec * FPS));
  return {
    durationInFrames: mainFrames + INTRO_SHORT_FRAMES,
    fps: FPS,
    width: 1080,
    height: 1920,
  };
};

export const DemoShort: React.FC<DemoShortProps> = (props) => {
  const theme = resolveDemoShortTheme(props.themeMode, props.palette);
  const { playbackRate, mainDurationSec } = computeDemoTiming(props.demoDurationSec);
  const mainFrames = Math.max(FPS, Math.ceil(mainDurationSec * FPS));

  return (
    <ShortWithOutro theme={theme} mainFrames={mainFrames}>
      <DemoMainContent {...props} mainFrames={mainFrames} playbackRate={playbackRate} />
    </ShortWithOutro>
  );
};

const DemoMainContent: React.FC<
  DemoShortProps & { mainFrames: number; playbackRate: number }
> = ({
  title,
  description,
  projectUrl,
  themeMode,
  palette,
  demoSrc,
  demoAspectRatio,
  keepDemoAudio,
  mainFrames,
  playbackRate,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = resolveDemoShortTheme(themeMode, palette);

  const cardSpring = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 130 },
  });

  const isHorizontalDemo = (demoAspectRatio || 16 / 9) >= 1;
  const showcaseWidth = isHorizontalDemo ? 992 : 660;
  const topbarHeight = 46;
  const showcaseContentHeight = isHorizontalDemo
    ? Math.min(840, Math.max(460, Math.round(showcaseWidth / (demoAspectRatio || 16 / 9))))
    : 1040;
  const showcaseTotalHeight = showcaseContentHeight + topbarHeight;

  // Centraliza verticalmente na área livre entre o card de título e o rodapé
  const topAreaEnd = 420;
  const bottomAreaStart = 1790;
  const availableHeight = bottomAreaStart - topAreaEnd;
  const showcaseTop = Math.round(
    topAreaEnd + Math.max(20, (availableHeight - showcaseTotalHeight) / 2),
  );

  return (
    <BrandBackground theme={theme}>
      {/* Trilha Lofi protagonista no Showcase */}
      <Audio
        src={staticFile('audio/lofi_bgm.wav')}
        volume={(f) =>
          interpolate(
            f,
            [0, 15, Math.max(16, mainFrames - 18), mainFrames],
            [0.06, 0.3, 0.3, 0],
            {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            },
          )
        }
        loop
      />

      <BrandHeader theme={theme} badgeLabel="DEMO DO PROJETO EM EXECUÇÃO" />

      {/* Card de Título + Breve Descrição */}
      <div
        style={{
          position: 'absolute',
          top: 158,
          left: '50%',
          transform: `translateX(-50%) scale(${0.94 + 0.06 * cardSpring})`,
          width: '960px',
          backgroundColor: theme.surfaceBg,
          border: `3px solid ${theme.borderAccent}`,
          borderRadius: '26px',
          padding: '18px 28px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 10,
          boxShadow: theme.shadowCard,
          zIndex: 42,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            width: '100%',
          }}
        >
          <span style={{ fontSize: 34, fontWeight: 900, color: theme.primary }}>{'{'}</span>
          <span
            style={{
              fontSize: 31,
              fontWeight: 900,
              color: theme.textPrimary,
              textTransform: 'uppercase',
              textAlign: 'center',
              lineHeight: 1.15,
            }}
          >
            {title}
          </span>
          <span style={{ fontSize: 34, fontWeight: 900, color: theme.primary }}>{'}'}</span>
        </div>

        {description ? (
          <p
            style={{
              margin: 0,
              fontSize: 22,
              fontWeight: 600,
              color: theme.textSecondary,
              textAlign: 'center',
              lineHeight: 1.3,
              maxWidth: '880px',
            }}
          >
            {description}
          </p>
        ) : null}

        <XpProgressBar theme={theme} mainFrames={mainFrames} width="88%" />
      </div>

      {/* Janela Showcase Adaptativa da Demo */}
      <div
        style={{
          position: 'absolute',
          top: showcaseTop,
          left: '50%',
          transform: `translateX(-50%) scale(${0.95 + 0.05 * cardSpring})`,
          width: showcaseWidth,
          height: showcaseTotalHeight,
          borderRadius: '28px',
          overflow: 'hidden',
          border: `4px solid ${theme.borderPrimary}`,
          boxShadow: theme.shadowCard,
          backgroundColor: theme.mediaBackdropBg,
          display: 'flex',
          flexDirection: 'column',
          zIndex: 25,
        }}
      >
        {/* Topbar estilo janela de projeto */}
        <div
          style={{
            height: topbarHeight,
            backgroundColor: theme.surfaceAltBg,
            borderBottom: `2px solid ${theme.borderPrimary}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 20px',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 12, height: 12, borderRadius: '50%', backgroundColor: '#EF4444' }} />
            <span style={{ width: 12, height: 12, borderRadius: '50%', backgroundColor: '#F59E0B' }} />
            <span style={{ width: 12, height: 12, borderRadius: '50%', backgroundColor: '#10B981' }} />
          </div>
          <span
            style={{
              fontSize: 15,
              fontWeight: 800,
              color: theme.textPrimary,
              letterSpacing: '0.03em',
            }}
          >
            LIVE DEMO • {playbackRate > 1 ? `${playbackRate.toFixed(2)}x` : '1.0x'}
          </span>
        </div>

        <div style={{ flex: 1, width: '100%', overflow: 'hidden', position: 'relative' }}>
          <Video
            src={resolveMediaSrc(demoSrc)}
            muted={!keepDemoAudio}
            playbackRate={playbackRate}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              objectPosition: 'center center',
            }}
          />
        </div>
      </div>

      <BrandFooter theme={theme} projectUrl={projectUrl} />
    </BrandBackground>
  );
};
