import type { DemoShortProps } from './types';

export const DEFAULT_DEMO_SHORT_PROPS: DemoShortProps = {
  title: 'Skill de IA Camis GameDev',
  description: 'Automação de identidade visual e gamificação para projetos reais.',
  projectUrl: 'http://cmbelem.vercel.app/',
  themeMode: 'light',
  palette: 'neon-blue',
  chamadaSrc: 'media/camera_chamada.mp4',
  demoSrc: 'media/tela.mp4',
  chamadaDurationSec: 46.75,
  demoDurationSec: 20,
  chamadaAspectRatio: 0.5625,
  demoAspectRatio: 1.7778,
  hookDurationSec: 3.5,
  keepDemoAudio: false,
  captions: [
    {
      text: 'Olha',
      startMs: 100,
      endMs: 420,
      timestampMs: 260,
      confidence: 0.99,
    },
    {
      text: ' esse',
      startMs: 430,
      endMs: 680,
      timestampMs: 555,
      confidence: 0.99,
    },
    {
      text: ' projeto',
      startMs: 690,
      endMs: 1120,
      timestampMs: 905,
      confidence: 0.99,
    },
    {
      text: ' incrível!',
      startMs: 1130,
      endMs: 1650,
      timestampMs: 1390,
      confidence: 0.99,
    },
  ],
};
