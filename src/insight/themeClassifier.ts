import type { VisualTheme } from '../types.js';

type ThemeScore = {
  theme: VisualTheme;
  score: number;
};

const KEYWORDS: Record<Exclude<VisualTheme, 'abstract'>, string[]> = {
  sea: [
    '海',
    '大海',
    '浪',
    '浪花',
    '潮',
    '蓝色',
    'ocean',
    'sea',
    'wave',
    'tide',
    'shore'
  ],
  love_duet: [
    '爱',
    '恋',
    '情歌',
    '心',
    '吻',
    '拥抱',
    '男女',
    '对唱',
    'duet',
    'love',
    'heart',
    'kiss'
  ],
  landscape: [
    '山',
    '风景',
    '草原',
    '森林',
    '云',
    '月光',
    '河流',
    'landscape',
    'mountain',
    'forest',
    'river',
    'sky'
  ],
  city: [
    '城市',
    '街',
    '霓虹',
    '夜',
    '地铁',
    '灯',
    'city',
    'street',
    'neon',
    'night',
    'metro'
  ]
};

export function classifyTheme(text: string): { theme: VisualTheme; confidence: number } {
  const source = text.toLowerCase();
  const scores: ThemeScore[] = Object.entries(KEYWORDS).map(([theme, words]) => {
    const score = words.reduce((total, word) => {
      const matches = source.match(new RegExp(escapeRegExp(word.toLowerCase()), 'g'));
      return total + (matches?.length ?? 0);
    }, 0);
    return { theme: theme as VisualTheme, score };
  });

  scores.sort((left, right) => right.score - left.score);
  const winner = scores[0];

  if (!winner || winner.score === 0) {
    return { theme: 'abstract', confidence: 0.25 };
  }

  const total = scores.reduce((sum, item) => sum + item.score, 0);
  const confidence = Math.min(0.95, 0.45 + winner.score / Math.max(total, 1) * 0.5);

  return { theme: winner.theme, confidence };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
