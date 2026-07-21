import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Playlist } from '../src/components/Playlist';
import { createDefaultDemoTrack } from '../src/playback/defaultTrack';
import type { MediaBufferState } from '../src/playback/mediaBuffer';
import type { Track } from '../src/types';

type TrackWithMedia = Track & { mediaUrl: string };

const demo = createDefaultDemoTrack('test.mp3', 'https://music.example.com/');
const local: TrackWithMedia = {
  ...demo,
  id: 'local-track',
  filePath: 'local.mp3',
  mediaUrl: 'blob:local-track',
  title: '本地歌曲',
  artist: '本地文件'
};

function renderPlaylist(state: MediaBufferState, tracks: TrackWithMedia[] = [demo, local]): string {
  return renderToStaticMarkup(
    <Playlist
      currentId={demo.id}
      demoBufferState={state}
      pendingRestoreCount={0}
      tracks={tracks}
      onPickFiles={() => undefined}
      onRemoveTrack={() => undefined}
      onRestoreLibrary={() => undefined}
      onSelectTrack={() => undefined}
    />
  );
}

describe('playlist demo buffering row', () => {
  it('renders separate selection and deletion buttons for every track', () => {
    const html = renderPlaylist({ phase: 'idle', percent: 0 });

    expect(html).toContain('class="track-select"');
    expect(html).toContain('aria-label="删除 体验音乐"');
    expect(html).toContain('aria-label="删除 本地歌曲"');
    expect(html).not.toContain('role="progressbar"');
  });

  it('renders B-style inline progress only for the bundled demo', () => {
    const html = renderPlaylist({ phase: 'ready', percent: 62 });

    expect(html).toContain('正在缓存 62% · 已可播放');
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="62"');
    expect(html).toContain('style="width:62%"');
    expect(html.match(/role="progressbar"/g)).toHaveLength(1);
  });

  it.each<[MediaBufferState, string]>([
    [{ phase: 'loading', percent: 0 }, '正在连接…'],
    [{ phase: 'complete', percent: 100 }, '本次播放已缓存完成'],
    [{ phase: 'waiting', percent: 48 }, '网络较慢，继续缓冲…'],
    [{ phase: 'error', percent: 0 }, '加载失败，可添加本地音乐']
  ])('renders $phase state', (state, label) => {
    expect(renderPlaylist(state, [demo])).toContain(label);
  });
});
