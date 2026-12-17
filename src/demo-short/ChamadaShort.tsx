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
import { DynamicCaptions } from './DynamicCaptions';
import { resolveDemoShortTheme } from './theme';
import type { DemoShortProps } from './types';

export const calculateChamadaShortMetadata: CalculateMetadataFunction<DemoShortProps> = ({
  props,
}) => {
  const mainFrames = Math.max(FPS, Math.ceil((props.chamadaDurationSec || 15) * FPS));
  return {
    durationInFrames: mainFrames + INTRO_SHORT_FRAMES,
    fps: FPS,
    width: 1080,
    height: 1920,
  };
};

export const ChamadaShort: React.FC<DemoShortProps> = (props) => {
  const theme = resolveDemoShortTheme(props.themeMode, props.palette);
  const mainFrames = Math.max(FPS, Math.ceil((props.chamadaDurationSec || 15) * FPS));

  return (
    <ShortWithOutro theme={theme} mainFrames={mainFrames}>
      <ChamadaMainContent {...props} mainFrames={mainFrames} />
    </ShortWithOutro>
  );
};

const ChamadaMainContent: React.FC<DemoShortProps & { mainFrames: number }> = ({
  title,
  projectUrl,
  themeMode,
  palette,
  chamadaSrc,
  chamadaAspectRatio,
  captions,
  mainFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = resolveDemoShortTheme(themeMode, palette);

  const titleSpring = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 140 },
  });

  const isHorizontalCamera = chamadaAspectRatio > 1.05;

  return (
    <BrandBackground theme={theme}>
      {/* Trilha Lofi suave sob a voz */}
      <Audio
        src={staticFile('audio/lofi_bgm.wav')}
        volume={(f) =>
          interpolate(f, [0, 10, Math.max(11, mainFrames - 12), mainFrames], [0.04, 0.08, 0.08, 0], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          })
        }
        loop
      />

      <BrandHeader theme={theme} badgeLabel="APRESENTAÇÃO DO PROJETO" />

      {/* Card do Título em Destaque */}
      <div
        style={{
          position: 'absolute',
          top: 158,
          left: '50%',
          transform: `translateX(-50%) scale(${0.92 + 0.08 * titleSpring})`,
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
            gap: 12,
            width: '100%',
          }}
        >
          <span style={{ fontSize: 36, fontWeight: 900, color: theme.primary, flexShrink: 0 }}>
            {'{'}
          </span>
          <span
            style={{
              fontSize: 33,
              fontWeight: 900,
              color: theme.textPrimary,
              textTransform: 'uppercase',
              textAlign: 'center',
              lineHeight: 1.15,
              letterSpacing: '0.01em',
            }}
          >
            {title}
          </span>
          <span style={{ fontSize: 36, fontWeight: 900, color: theme.primary, flexShrink: 0 }}>
            {'}'}
          </span>
        </div>

        <XpProgressBar theme={theme} mainFrames={mainFrames} width="88%" />
      </div>

      {/* Moldura Principal da Câmera (Chamada) */}
      <div
        style={{
          position: 'absolute',
          top: 338,
          left: '50%',
          transform: 'translateX(-50%)',
          width: '960px',
          height: '1420px',
          borderRadius: '30px',
          overflow: 'hidden',
          border: `4px solid ${theme.borderPrimary}`,
          boxShadow: theme.shadowCard,
          backgroundColor: theme.mediaBackdropBg,
          zIndex: 20,
        }}
      >
        <Video
          src={resolveMediaSrc(chamadaSrc)}
          style={{
            width: '100%',
            height: '100%',
            objectFit: isHorizontalCamera ? 'contain' : 'cover',
            objectPosition: 'center center',
          }}
        />
      </div>

      {/* Legendas Dinâmicas na Zona Segura */}
      <DynamicCaptions captions={captions} theme={theme} bottom={190} />

      <BrandFooter theme={theme} projectUrl={projectUrl} />
    </BrandBackground>
  );
};
