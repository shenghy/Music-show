import { describe, expect, it } from 'vitest';
import {
  bufferedPercent,
  idleMediaBufferState,
  mediaBufferLabel,
  type MediaBufferState
} from '../src/playback/mediaBuffer';

function ranges(...values: Array<[number, number]>): Pick<TimeRanges, 'length' | 'end'> {
  return {
    length: values.length,
    end: (index) => values[index][1]
  };
}

describe('media buffering state', () => {
  it('returns zero for missing ranges or an invalid duration', () => {
    expect(bufferedPercent(ranges(), 288)).toBe(0);
    expect(bufferedPercent(ranges([0, 40]), 0)).toBe(0);
    expect(bufferedPercent(ranges([0, 40]), Number.NaN)).toBe(0);
  });

  it('uses the furthest buffered end and rounds to a whole percent', () => {
    expect(bufferedPercent(ranges([0, 20], [80, 180]), 288)).toBe(63);
  });

  it('clamps malformed buffered ends into the zero to one hundred range', () => {
    expect(bufferedPercent(ranges([0, -10]), 288)).toBe(0);
    expect(bufferedPercent(ranges([0, 400]), 288)).toBe(100);
  });

  it('starts idle without a visible label', () => {
    expect(idleMediaBufferState).toEqual({ phase: 'idle', percent: 0 });
    expect(mediaBufferLabel(idleMediaBufferState)).toBe('');
  });

  it.each<[MediaBufferState, string]>([
    [{ phase: 'loading', percent: 0 }, '正在连接…'],
    [{ phase: 'loading', percent: 62 }, '正在缓存 62%'],
    [{ phase: 'ready', percent: 62 }, '正在缓存 62% · 已可播放'],
    [{ phase: 'complete', percent: 100 }, '本次播放已缓存完成'],
    [{ phase: 'waiting', percent: 62 }, '网络较慢，继续缓冲…'],
    [{ phase: 'error', percent: 0 }, '加载失败，可添加本地音乐']
  ])('formats $phase at $percent percent', (state, label) => {
    expect(mediaBufferLabel(state)).toBe(label);
  });
});
