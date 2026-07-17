import { Pause, Play, SkipBack, SkipForward, Volume2 } from 'lucide-react';
import type { ReactElement } from 'react';
import type { Track } from '../types';
import { formatTime } from '../utils/format';

type PlayerControlsProps = {
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  onTogglePlay: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onVolume: (volume: number) => void;
};

export function PlayerControls({
  currentTrack,
  isPlaying,
  currentTime,
  duration,
  volume,
  onTogglePlay,
  onPrevious,
  onNext,
  onSeek,
  onVolume
}: PlayerControlsProps): ReactElement {
  return (
    <footer className="player-controls">
      <div className="now-playing">
        <span className="eyebrow">Now Playing</span>
        <strong>{currentTrack?.title ?? '等待选择音乐'}</strong>
        <small>{currentTrack?.artist ?? '本地音乐粒子播放器'}</small>
      </div>

      <div className="transport">
        <button className="icon-button" type="button" onClick={onPrevious} title="上一首">
          <SkipBack size={18} />
        </button>
        <button className="play-button" type="button" onClick={onTogglePlay} title={isPlaying ? '暂停' : '播放'}>
          {isPlaying ? <Pause size={22} /> : <Play size={22} />}
        </button>
        <button className="icon-button" type="button" onClick={onNext} title="下一首">
          <SkipForward size={18} />
        </button>
      </div>

      <div className="timeline">
        <span>{formatTime(currentTime)}</span>
        <input
          aria-label="播放进度"
          max={duration || 0}
          min={0}
          step={0.1}
          type="range"
          value={Math.min(currentTime, duration || 0)}
          onChange={(event) => onSeek(Number(event.target.value))}
        />
        <span>{formatTime(duration)}</span>
      </div>

      <div className="volume">
        <Volume2 size={17} />
        <input
          aria-label="音量"
          max={1}
          min={0}
          step={0.01}
          type="range"
          value={volume}
          onChange={(event) => onVolume(Number(event.target.value))}
        />
      </div>
    </footer>
  );
}
