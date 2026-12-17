import React from 'react';
import {
  Audio,
  type CalculateMetadataFunction,
  interpolate,
  Loop,
  Sequence,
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

function computeHookSec(chamadaDurationSec: number, requestedHookSec?: number): number {
  const safeChamada = Math.max(2, chamadaDurationSec || 15);
  return Math.min(requestedHookSec ?? 3.5, safeChamada * 0.3);
}

export const calculateChamadaDemoShortMetadata: CalculateMetadataFunction<DemoShortProps> = ({
  props,
}) => {
  const mainFrames = Math.max(60, Math.ceil((props.chamadaDurationSec || 15) * FPS));
  return {
    durationInFrames: mainFrames + INTRO_SHORT_FRAMES,
    fps: FPS,
    width: 1080,
    height: 1920,
  };
};

export const ChamadaDemoShort: React.FC<DemoShortProps> = (props) => {
  const theme = resolveDemoShortTheme(props.themeMode, props.palette);
  const mainFrames = Math.max(60, Math.ceil((props.chamadaDurationSec || 15) * FPS));

  return (
    <ShortWithOutro theme={theme} mainFrames={mainFrames}>
      <ChamadaDemoMainContent {...props} mainFrames={mainFrames} />
    </ShortWithOutro>
  );
};

const ChamadaDemoMainContent: React.FC<DemoShortProps & { mainFrames: number }> = ({
  title,
  projectUrl,
  themeMode,
  palette,
  chamadaSrc,
  demoSrc,
  chamadaDurationSec,
  demoDurationSec,
  chamadaAspectRatio,
  demoAspectRatio,
  hookDurationSec,
  captions,
  mainFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = resolveDemoShortTheme(themeMode, palette);

  const hookSec = computeHookSec(chamadaDurationSec, hookDurationSec);
  const hookFrames = Math.round(hookSec * FPS);

  // 0 durante o gancho, transiciona suavemente para 1 ao entrar no Split-Screen
  const transitionProgress =
    frame < hookFrames
      ? 0
      : spring({
          frame: frame - hookFrames,
          fps,
          config: { damping: 16, stiffness: 120 },
        });

  // Card da câmera (chamada) anima de Hero grande para o card inferior do Split-Screen
  // Mantendo UM ÚNICO <Video> montado desde o frame 0 para áudio contínuo sem cortes/clicks!
  const cameraTop = interpolate(transitionProgress, [0, 1], [320, 1068]);
  const cameraHeight = interpolate(transitionProgress, [0, 1], [1430, 702]);

  // Faixa do título desliza do topo (abaixo do header) para o centro entre Demo e Chamada
  const titleTop = interpolate(transitionProgress, [0, 1], [156, 902]);

  const splitFrames = Math.max(FPS, mainFrames - hookFrames);
  const splitSec = splitFrames / FPS;
  const safeDemoSec = Math.max(1, demoDurationSec || 10);

  const demoNeedsLoop = safeDemoSec < splitSec;
  const demoPlaybackRate = demoNeedsLoop
    ? 1
    : Math.min(1.75, Number((safeDemoSec / splitSec).toFixed(3)));
  const demoLoopFrames = Math.max(15, Math.floor(safeDemoSec * FPS));

  const isHorizontalCamera = chamadaAspectRatio > 1.05;
  const isHorizontalDemo = (demoAspectRatio || 16 / 9) >= 1.15;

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

      <BrandHeader theme={theme} badgeLabel="PROGRAMAÇÃO & GAME DEV" />

      {/* CARD SUPERIOR (DEMO): Entra com transição após o Gancho */}
      <Sequence from={hookFrames} durationInFrames={splitFrames}>
        <div
          style={{
            position: 'absolute',
            top: 158,
            left: '50%',
            transform: `translateX(-50%) translateY(${interpolate(
              transitionProgress,
              [0, 1],
              [-48, 0],
            )}px) scale(${interpolate(transitionProgress, [0, 1], [0.92, 1])})`,
            opacity: interpolate(transitionProgress, [0, 0.6, 1], [0, 0.85, 1], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            }),
            width: '980px',
            height: '724px',
            borderRadius: '28px',
            overflow: 'hidden',
            border: `4px solid ${theme.borderPrimary}`,
            boxShadow: theme.shadowCard,
            backgroundColor: theme.mediaBackdropBg,
            zIndex: 25,
          }}
        >
          {demoNeedsLoop ? (
            <Loop durationInFrames={demoLoopFrames}>
              <Video
                src={resolveMediaSrc(demoSrc)}
                muted
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: isHorizontalDemo ? 'contain' : 'cover',
                  objectPosition: 'center center',
                }}
              />
            </Loop>
          ) : (
            <Video
              src={resolveMediaSrc(demoSrc)}
              muted
              playbackRate={demoPlaybackRate}
              style={{
                width: '100%',
                height: '100%',
                objectFit: isHorizontalDemo ? 'contain' : 'cover',
                objectPosition: 'center center',
              }}
            />
          )}
        </div>
      </Sequence>

      {/* FAIXA DE TÍTULO + BARRA XP (Topo no Gancho -> Centro no Split-Screen) */}
      <div
        style={{
          position: 'absolute',
          top: titleTop,
          left: '50%',
          transform: 'translateX(-50%)',
          width: '940px',
          backgroundColor: theme.surfaceBg,
          border: `3px solid ${theme.borderAccent}`,
          borderRadius: '24px',
          padding: '14px 26px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 8,
          boxShadow: theme.shadowCard,
          zIndex: 45,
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
          <span style={{ fontSize: 34, fontWeight: 900, color: theme.primary, flexShrink: 0 }}>
            {'{'}
          </span>
          <span
            style={{
              fontSize: 30,
              fontWeight: 900,
              color: theme.textPrimary,
              textTransform: 'uppercase',
              textAlign: 'center',
              lineHeight: 1.12,
            }}
          >
            {title}
          </span>
          <span style={{ fontSize: 34, fontWeight: 900, color: theme.primary, flexShrink: 0 }}>
            {'}'}
          </span>
        </div>

        <XpProgressBar theme={theme} mainFrames={mainFrames} width="86%" />
      </div>

      {/* CARD ÚNICO CONTÍNUO DA CHAMADA (Hero no Gancho -> Base no Split-Screen) */}
      <div
        style={{
          position: 'absolute',
          top: cameraTop,
          left: '50%',
          transform: 'translateX(-50%)',
          width: '980px',
          height: cameraHeight,
          borderRadius: '28px',
          overflow: 'hidden',
          border: `4px solid ${theme.borderAccent}`,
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
            objectPosition: 'center 42%',
          }}
        />
      </div>

      {/* Legendas Dinâmicas na Zona Segura */}
      <DynamicCaptions captions={captions} theme={theme} bottom={166} />

      <BrandFooter theme={theme} projectUrl={projectUrl} />
    </BrandBackground>
  );
};
