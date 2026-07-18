import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, ReactElement } from 'react';
import { AudioAnalyzer } from './audio/AudioAnalyzer';
import { analyzeFrequencyBins } from './audio/analyzeFrequencyBins';
import { InsightPanel } from './components/InsightPanel';
import { PlayerControls } from './components/PlayerControls';
import { Playlist } from './components/Playlist';
import { VisualizerStage } from './components/VisualizerStage';
import { defaultSettings } from './settings/defaultSettings';
import { loadBrowserSettings, saveBrowserSettings } from './settings/browserSettings';
import { normalizeSettings } from './settings/visualizerSettings';
import { useVisualPresets } from './settings/useVisualPresets';
import { createFallbackInsight } from './insight/songInsight';
import { createBrowserTracks } from './playback/browserFiles';
import { resolvePickedTracks } from './playback/trackQueue';
import type { AppSettings, AudioFeatures, SongInsight, Track } from './types';

type TrackWithMedia = Track & { mediaUrl: string };

const silentFeatures = analyzeFrequencyBins(new Uint8Array(), 0);

const welcomeTrack: TrackWithMedia = {
  id: 'welcome',
  filePath: '',
  mediaUrl: '',
  title: '选择一首本地音乐',
  artist: 'Music Show',
  album: '',
  duration: 0,
  metadataStatus: 'fallback'
};

export function App(): ReactElement {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const analyzerRef = useRef<AudioAnalyzer | null>(null);
  const animationRef = useRef<number | null>(null);
  const featureSourceRef = useRef<AudioFeatures>(silentFeatures);
  const lastMeterUpdateRef = useRef(0);
  const loadedMediaUrlRef = useRef<string | null>(null);
  const browserInputRef = useRef<HTMLInputElement | null>(null);
  const browserPlayAfterPickRef = useRef(false);
  const browserObjectUrlsRef = useRef(new Set<string>());
  const [tracks, setTracks] = useState<TrackWithMedia[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [features, setFeatures] = useState<AudioFeatures>(silentFeatures);
  const [insight, setInsight] = useState<SongInsight>(() => createFallbackInsight(welcomeTrack, 'abstract'));
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.82);

  const currentTrack = useMemo(
    () => tracks.find((track) => track.id === currentId) ?? null,
    [currentId, tracks]
  );

  useEffect(() => {
    if (window.musicShow) {
      void window.musicShow.getSettings().then((stored) => setSettings(normalizeSettings(stored)));
      return;
    }
    setSettings(loadBrowserSettings(window.localStorage));
  }, []);

  useEffect(() => () => {
    for (const mediaUrl of browserObjectUrlsRef.current) {
      URL.revokeObjectURL(mediaUrl);
    }
    browserObjectUrlsRef.current.clear();
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    audio.volume = volume;
  }, [volume]);

  useEffect(() => {
    if (!currentTrack) {
      setInsight(createFallbackInsight(welcomeTrack, settings.defaultTheme));
      return;
    }

    setInsight(createFallbackInsight(currentTrack, settings.defaultTheme));
    void window.musicShow?.searchSong(currentTrack).then(setInsight).catch(() => {
      setInsight(createFallbackInsight(currentTrack, settings.defaultTheme));
    });
  }, [currentTrack, settings.defaultTheme, settings.onlineSearch]);

  const loadTrack = useCallback((track: TrackWithMedia) => {
    const audio = audioRef.current;
    if (!audio) {
      return false;
    }

    if (loadedMediaUrlRef.current !== track.mediaUrl) {
      audio.src = track.mediaUrl;
      audio.load();
      loadedMediaUrlRef.current = track.mediaUrl;
      setCurrentTime(0);
    }

    setDuration(track.duration);
    return true;
  }, []);

  const playTrack = useCallback(async (track: TrackWithMedia) => {
    const audio = audioRef.current;
    if (!audio || !loadTrack(track)) {
      return false;
    }

    if (!analyzerRef.current) {
      analyzerRef.current = new AudioAnalyzer();
      analyzerRef.current.connect(audio);
    }

    await analyzerRef.current.resume();

    try {
      await audio.play();
      setIsPlaying(true);
      return true;
    } catch {
      setIsPlaying(false);
      setFeatures(silentFeatures);
      return false;
    }
  }, [loadTrack]);

  useEffect(() => {
    if (currentTrack) {
      loadTrack(currentTrack);
    }
  }, [currentTrack, loadTrack]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    const syncTime = () => {
      setCurrentTime(audio.currentTime);
      setDuration(audio.duration || currentTrack?.duration || 0);
    };
    const syncMetadata = () => {
      syncTime();
      const measuredDuration = Number.isFinite(audio.duration) ? audio.duration : 0;
      if (!currentId || measuredDuration <= 0) {
        return;
      }
      setTracks((previous) => previous.map((track) => (
        track.id === currentId && Math.abs(track.duration - measuredDuration) > 0.1
          ? { ...track, duration: measuredDuration }
          : track
      )));
    };
    const handleEnded = () => {
      playNext();
    };

    audio.addEventListener('timeupdate', syncTime);
    audio.addEventListener('loadedmetadata', syncMetadata);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('timeupdate', syncTime);
      audio.removeEventListener('loadedmetadata', syncMetadata);
      audio.removeEventListener('ended', handleEnded);
    };
  }, [currentTrack?.duration, tracks, currentId]);

  useEffect(() => {
    const tick = () => {
      const nextFeatures = analyzerRef.current?.read() ?? silentFeatures;
      featureSourceRef.current = nextFeatures;
      const now = performance.now();
      if (now - lastMeterUpdateRef.current >= 100) {
        lastMeterUpdateRef.current = now;
        setFeatures(nextFeatures);
      }
      animationRef.current = requestAnimationFrame(tick);
    };

    animationRef.current = requestAnimationFrame(tick);
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
      analyzerRef.current?.dispose();
      analyzerRef.current = null;
    };
  }, []);

  const addPickedTracks = useCallback(async (picked: TrackWithMedia[], playAfterPick: boolean) => {
    if (picked.length === 0) {
      return;
    }
    const result = resolvePickedTracks(tracks, picked, currentId, playAfterPick);
    setTracks(result.tracks);
    setCurrentId(result.selectedId);

    if (result.trackToPlay) {
      await playTrack(result.trackToPlay);
    }
  }, [currentId, playTrack, tracks]);

  const pickFiles = useCallback(async (playAfterPick = false) => {
    if (!window.musicShow) {
      browserPlayAfterPickRef.current = playAfterPick;
      browserInputRef.current?.click();
      return;
    }
    await addPickedTracks(await window.musicShow.pickFiles(), playAfterPick);
  }, [addPickedTracks]);

  const handleBrowserFiles = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    const picked = createBrowserTracks(files, (file) => {
      const mediaUrl = URL.createObjectURL(file);
      browserObjectUrlsRef.current.add(mediaUrl);
      return mediaUrl;
    });
    void addPickedTracks(picked, browserPlayAfterPickRef.current);
    browserPlayAfterPickRef.current = false;
  }, [addPickedTracks]);

  const togglePlay = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) {
      await pickFiles(true);
      return;
    }

    if (audio.paused) {
      await playTrack(currentTrack);
    } else {
      audio.pause();
      setIsPlaying(false);
      featureSourceRef.current = silentFeatures;
      setFeatures(silentFeatures);
    }
  }, [currentTrack, pickFiles, playTrack]);

  const pickFilesAndPlay = useCallback(() => {
    void pickFiles(true);
  }, [pickFiles]);

  const selectTrack = useCallback((track: TrackWithMedia) => {
    setCurrentId(track.id);
    void playTrack(track);
  }, [playTrack]);

  const playPrevious = useCallback(() => {
    if (tracks.length === 0 || !currentId) {
      return;
    }
    const index = tracks.findIndex((track) => track.id === currentId);
    const next = tracks[(index - 1 + tracks.length) % tracks.length];
    setCurrentId(next.id);
    void playTrack(next);
  }, [currentId, playTrack, tracks]);

  const playNext = useCallback(() => {
    if (tracks.length === 0 || !currentId) {
      return;
    }
    const index = tracks.findIndex((track) => track.id === currentId);
    const next = tracks[(index + 1) % tracks.length];
    setCurrentId(next.id);
    void playTrack(next);
  }, [currentId, playTrack, tracks]);

  const seek = useCallback((time: number) => {
    if (audioRef.current) {
      audioRef.current.currentTime = time;
      setCurrentTime(time);
    }
  }, []);

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const next = normalizeSettings({ ...settings, ...patch });
    setSettings(next);
    if (window.musicShow) {
      setSettings(normalizeSettings(await window.musicShow.setSettings(next)));
    } else {
      saveBrowserSettings(window.localStorage, next);
    }
  }, [settings]);

  const resetSettings = useCallback(() => {
    void updateSettings(defaultSettings);
  }, [updateSettings]);

  const presetControls = useVisualPresets(settings, updateSettings);

  return (
    <main className="app-shell">
      <audio ref={audioRef} crossOrigin="anonymous" />
      <input
        ref={browserInputRef}
        className="browser-file-input"
        accept="audio/*,.mp3,.flac,.wav,.ogg,.m4a,.aac,.opus,.webm"
        multiple
        type="file"
        onChange={handleBrowserFiles}
      />
      <Playlist
        currentId={currentId}
        tracks={tracks}
        onPickFiles={pickFilesAndPlay}
        onSelectTrack={selectTrack}
      />

      <section className="stage-column">
        <VisualizerStage
          features={features}
          featureSource={featureSourceRef}
          insight={insight}
          settings={settings}
          visualTheme={settings.defaultTheme}
        />
        <PlayerControls
          currentTime={currentTime}
          currentTrack={currentTrack}
          duration={duration}
          isPlaying={isPlaying}
          volume={volume}
          onNext={playNext}
          onPrevious={playPrevious}
          onSeek={seek}
          onTogglePlay={togglePlay}
          onVolume={setVolume}
        />
      </section>

      <InsightPanel
        {...presetControls}
        insight={insight}
        settings={settings}
        onResetSettings={resetSettings}
        onSettingsChange={updateSettings}
      />
    </main>
  );
}
