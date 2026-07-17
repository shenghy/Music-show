import { ListMusic, Music2, Plus } from 'lucide-react';
import type { ReactElement } from 'react';
import type { Track } from '../types';
import { formatTime } from '../utils/format';

type TrackWithMedia = Track & { mediaUrl: string };

type PlaylistProps = {
  tracks: TrackWithMedia[];
  currentId: string | null;
  onPickFiles: () => void | Promise<void>;
  onSelectTrack: (track: TrackWithMedia) => void;
};

export function Playlist({ tracks, currentId, onPickFiles, onSelectTrack }: PlaylistProps): ReactElement {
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

      {tracks.length === 0 ? (
        <div className="empty-library">
          <ListMusic size={34} />
          <p>从浏览器载入本地 MP3 / FLAC / WAV，文件只在当前页面播放，不会上传。</p>
          <button className="text-button" type="button" onClick={onPickFiles}>
            <Plus size={16} />
            添加音乐
          </button>
        </div>
      ) : (
        <div className="track-list">
          {tracks.map((track) => (
            <button
              className={`track-row ${track.id === currentId ? 'active' : ''}`}
              key={track.id}
              type="button"
              onClick={() => onSelectTrack(track)}
            >
              <Music2 size={17} />
              <span className="track-copy">
                <strong>{track.title}</strong>
                <small>{track.artist}</small>
              </span>
              <span className="track-duration">{formatTime(track.duration)}</span>
            </button>
          ))}
        </div>
      )}
    </aside>
  );
}
