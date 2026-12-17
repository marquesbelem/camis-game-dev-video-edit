import React, { useMemo } from 'react';
import { createTikTokStyleCaptions, type Caption } from '@remotion/captions';
import { spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { DemoShortThemeTokens } from './theme';

export const DynamicCaptions: React.FC<{
  captions: Caption[];
  theme: DemoShortThemeTokens;
  bottom?: number;
}> = ({ captions, theme, bottom = 128 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const { pages } = useMemo(() => {
    if (!captions || captions.length === 0) {
      return { pages: [] };
    }
    return createTikTokStyleCaptions({
      captions,
      combineTokensWithinMilliseconds: 1300,
    });
  }, [captions]);

  if (pages.length === 0) {
    return null;
  }

  const currentTimeMs = (frame / fps) * 1000;

  let activePageIndex = -1;
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    const nextPage = pages[i + 1];
    const pageEndMs = nextPage
      ? Math.min(page.startMs + page.durationMs + 250, nextPage.startMs)
      : page.startMs + page.durationMs + 350;

    if (currentTimeMs >= page.startMs && currentTimeMs <= pageEndMs) {
      activePageIndex = i;
      break;
    }
  }

  if (activePageIndex === -1) {
    return null;
  }

  const currentPage = pages[activePageIndex];
  const pageStartFrame = Math.floor((currentPage.startMs / 1000) * fps);
  const popSpring = spring({
    frame: Math.max(0, frame - pageStartFrame),
    fps,
    config: { damping: 14, stiffness: 210, mass: 0.6 },
  });

  return (
    <div
      style={{
        position: 'absolute',
        bottom,
        left: '50%',
        transform: `translateX(-50%) scale(${0.92 + 0.08 * popSpring})`,
        maxWidth: '860px',
        width: 'max-content',
        zIndex: 60,
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          backgroundColor: theme.captionCardBg,
          border: `3px solid ${theme.captionCardBorder}`,
          borderRadius: '24px',
          padding: '12px 24px',
          boxShadow: '0 16px 36px rgba(0, 0, 0, 0.48)',
          textAlign: 'center',
          lineHeight: 1.32,
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          alignItems: 'center',
          gap: '4px 6px',
        }}
      >
        {currentPage.tokens.map((token, idx) => {
          const isActive =
            currentTimeMs >= token.fromMs && currentTimeMs < token.toMs;
          const cleanWord = token.text.trim();
          if (!cleanWord) return null;

          return (
            <span
              key={`${idx}-${token.fromMs}`}
              style={{
                display: 'inline-block',
                fontSize: 34,
                fontWeight: 900,
                padding: isActive ? '2px 12px' : '2px 4px',
                borderRadius: '14px',
                backgroundColor: isActive ? theme.captionActiveBg : 'transparent',
                color: isActive ? theme.captionActiveText : theme.captionText,
                letterSpacing: '-0.01em',
                textShadow: isActive ? 'none' : '0 2px 8px rgba(0,0,0,0.45)',
              }}
            >
              {cleanWord}
            </span>
          );
        })}
      </div>
    </div>
  );
};
