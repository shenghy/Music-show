import { ListMusic, Music2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { ReactElement } from 'react';
import { DEFAULT_DEMO_TRACK_ID } from '../playback/defaultTrack';
import { mediaBufferLabel, type MediaBufferState } from '../playback/mediaBuffer';
import type { Track } from '../types';
import { formatTime } from '../utils/format';

type TrackWithMedia = Track & { mediaUrl: string };

type PlaylistProps = {
  tracks: TrackWithMedia[];
  currentId: string | null;
  pendingRestoreCount: number;
  onPickFiles: () => void | Promise<void>;
  onRestoreLibrary: () => void | Promise<void>;
  onSelectTrack: (track: TrackWithMedia) => void;
  onRemoveTrack: (track: TrackWithMedia) => void;
  demoBufferState: MediaBufferState;
};

export function Playlist({
  tracks,
  currentId,
  pendingRestoreCount,
  onPickFiles,
  onRestoreLibrary,
  onSelectTrack,
  onRemoveTrack,
  demoBufferState
}: PlaylistProps): ReactElement {
  return (
    <aside className="playlist-panel">
      <div className="panel-header">
        <div>
          <span className="eyebrow">Local Library</span>
          <h2>播放队列</h2>
        </div>
        <button className="icon-button primary" type="button" onClick={onPickFiles} title="添加音乐">
          <Plus size={18} />
        </button>
      </div>

      {pendingRestoreCount > 0 ? (
        <button className="restore-library-button" type="button" onClick={onRestoreLibrary}>
          <RefreshCw size={16} />
          恢复上次音乐（{pendingRestoreCount}）
        </button>
      ) : null}

      {tracks.length === 0 ? (
        <div className="empty-library">
          <ListMusic size={34} />
          <p>从浏览器载入本地 MP3 / FLAC / WAV。音乐不会上传，Chrome / Edge 可在下次访问时恢复。</p>
          <button className="text-button" type="button" onClick={onPickFiles}>
            <Plus size={16} />
            添加音乐
          </button>
        </div>
      ) : (
        <div className="track-list">
          {tracks.map((track) => {
            const showDemoBuffer =
              track.id === DEFAULT_DEMO_TRACK_ID && demoBufferState.phase !== 'idle';

            return (
              <div className={`track-row ${track.id === currentId ? 'active' : ''}`} key={track.id}>
                <button className="track-select" type="button" onClick={() => onSelectTrack(track)}>
                  <Music2 size={17} />
                  <span className="track-copy">
                    <strong>{track.title}</strong>
                    <small>{track.artist}</small>
                  </span>
                  <span className="track-duration">{formatTime(track.duration)}</span>
                </button>
                <button
                  className="track-remove"
                  type="button"
                  aria-label={`删除 ${track.title}`}
                  title={`删除 ${track.title}`}
                  onClick={() => onRemoveTrack(track)}
                >
                  <Trash2 size={15} />
                </button>

                {showDemoBuffer ? (
                  <div className={`track-buffer ${demoBufferState.phase}`}>
                    <span className="track-buffer-label">{mediaBufferLabel(demoBufferState)}</span>
                    <div
                      className="track-buffer-bar"
                      role="progressbar"
                      aria-label="体验音乐缓存进度"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={demoBufferState.percent}
                    >
                      <span
                        className="track-buffer-fill"
                        style={{ width: `${demoBufferState.percent}%` }}
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}
