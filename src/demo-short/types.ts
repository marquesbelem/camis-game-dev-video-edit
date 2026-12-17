import type { Caption } from '@remotion/captions';

export type DemoShortThemeMode = 'light' | 'dark';
export type DemoShortPaletteId = 'neon-blue' | 'crimson-rose' | 'solar-orange';

export type DemoShortProps = {
  title: string;
  description: string;
  projectUrl?: string;
  themeMode: DemoShortThemeMode;
  palette: DemoShortPaletteId;
  chamadaSrc: string;
  demoSrc: string;
  chamadaDurationSec: number;
  demoDurationSec: number;
  chamadaAspectRatio: number;
  demoAspectRatio: number;
  hookDurationSec?: number;
  keepDemoAudio?: boolean;
  captions: Caption[];
};
