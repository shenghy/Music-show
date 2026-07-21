export type MediaBufferPhase = 'idle' | 'loading' | 'ready' | 'complete' | 'waiting' | 'error';

export interface MediaBufferState {
  phase: MediaBufferPhase;
  percent: number;
}

export const idleMediaBufferState: MediaBufferState = {
  phase: 'idle',
  percent: 0
};

export function bufferedPercent(
  buffered: Pick<TimeRanges, 'length' | 'end'>,
  duration: number
): number {
  if (!Number.isFinite(duration) || duration <= 0 || buffered.length <= 0) {
    return 0;
  }

  let furthestEnd = 0;
  for (let index = 0; index < buffered.length; index += 1) {
    try {
      const end = buffered.end(index);
      if (Number.isFinite(end)) {
        furthestEnd = Math.max(furthestEnd, end);
      }
    } catch {
      // A range can disappear while the browser updates its media buffer.
    }
  }

  return Math.round(Math.min(1, Math.max(0, furthestEnd / duration)) * 100);
}

export function mediaBufferLabel(state: MediaBufferState): string {
  switch (state.phase) {
    case 'idle':
      return '';
    case 'loading':
      return state.percent > 0 ? `正在缓存 ${state.percent}%` : '正在连接…';
    case 'ready':
      return `正在缓存 ${state.percent}% · 已可播放`;
    case 'complete':
      return '本次播放已缓存完成';
    case 'waiting':
      return '网络较慢，继续缓冲…';
    case 'error':
      return '加载失败，可添加本地音乐';
  }
}
