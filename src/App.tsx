import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, ReactElement } from 'react';
import { AudioAnalyzer } from './audio/AudioAnalyzer';
import { analyzeFrequencyBins } from './audio/analyzeFrequencyBins';
import { InsightPanel } from './components/InsightPanel';
import { PlayerControls } from './components/PlayerControls';
import { Playlist } from './components/Playlist';
import { PlaylistDrawer } from './components/PlaylistDrawer';
import { SettingsDrawer } from './components/SettingsDrawer';
import { VisualizerStage } from './components/VisualizerStage';
import { reportStartupStage } from './startup/startupProgress';
import { defaultSettings } from './settings/defaultSettings';
import { loadBrowserSettings, saveBrowserSettings } from './settings/browserSettings';
import { normalizeSettings } from './settings/visualizerSettings';
import { useVisualPresets } from './settings/useVisualPresets';
import { createBrowserTracks } from './playback/browserFiles';
import {
  createBrowserLibrarySnapshot,
  loadBrowserLibrarySnapshot,
  materializeBrowserLibrary,
  materializePickedFileHandles,
  saveBrowserLibrarySnapshot,
  type PersistedFileHandle
} from './playback/browserLibrary';
import {
  DEFAULT_DEMO_TRACK_ID,
  hideDefaultDemoTrack,
  isDefaultDemoTrackHidden,
  mergeDefaultDemoTrack
} from './playback/defaultTrack';
import {
  bufferedPercent,
  idleMediaBufferState,
  type MediaBufferPhase
} from './playback/mediaBuffer';
import { resolvePickedTracks } from './playback/trackQueue';
import type { AppSettings, AudioFeatures, Track } from './types';

type TrackWithMedia = Track & { mediaUrl: string };

const silentFeatures = analyzeFrequencyBins(new Uint8Array(), 0);
const demoTrackUrl = import.meta.env.VITE_DEMO_TRACK_URL?.trim() || null;

function createInitialQueue(): { tracks: TrackWithMedia[]; selectedId: string | null } {
  if (typeof window === 'undefined') {
    return { tracks: [], selectedId: null };
  }

  return mergeDefaultDemoTrack(
    [],
    null,
    isDefaultDemoTrackHidden(window.localStorage),
    demoTrackUrl,
    document.baseURI
  );
}

export function App(): ReactElement {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const analyzerRef = useRef<AudioAnalyzer | null>(null);
  const animationRef = useRef<number | null>(null);
  const featureSourceRef = useRef<AudioFeatures>(silentFeatures);
  const lastMeterUpdateRef = useRef(0);
  const loadedMediaUrlRef = useRef<string | null>(null);
  const loadedTrackIdRef = useRef<string | null>(null);
  const demoBufferActivatedRef = useRef(false);
  const browserInputRef = useRef<HTMLInputElement | null>(null);
  const browserPlayAfterPickRef = useRef(false);
  const browserObjectUrlsRef = useRef(new Set<string>());
  const browserPersistedTracksRef = useRef(new Map<string, PersistedFileHandle>());
  const browserStoredSelectedIdRef = useRef<string | null>(null);
  const browserLibraryHydratedRef = useRef(false);
  const [initialQueue] = useState(createInitialQueue);
  const [tracks, setTracks] = useState<TrackWithMedia[]>(initialQueue.tracks);
  const [currentId, setCurrentId] = useState<string | null>(initialQueue.selectedId);
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [features, setFeatures] = useState<AudioFeatures>(silentFeatures);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.82);
  const [pendingRestoreCount, setPendingRestoreCount] = useState(0);
  const [demoBufferState, setDemoBufferState] = useState(idleMediaBufferState);
  const [playlistDrawerOpen, setPlaylistDrawerOpen] = useState(true);
  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState(false);

  const currentTrack = useMemo(
    () => tracks.find((track) => track.id === currentId) ?? null,
    [currentId, tracks]
  );

  useEffect(() => {
    reportStartupStage('settings');
  }, []);

  useEffect(() => {
    setSettings(loadBrowserSettings(window.localStorage));
  }, []);

  useEffect(() => {
    let active = true;
    void loadBrowserLibrarySnapshot().then(async (snapshot) => {
      if (!active) {
        return;
      }

      browserPersistedTracksRef.current = new Map(
        snapshot.tracks.map((entry) => [entry.id, entry.handle])
      );
      browserStoredSelectedIdRef.current = snapshot.selectedId;
      const restored = await materializeBrowserLibrary(snapshot, false, (file) => {
        const mediaUrl = URL.createObjectURL(file);
        browserObjectUrlsRef.current.add(mediaUrl);
        return mediaUrl;
      });
      if (!active) {
        return;
      }

      for (const id of restored.unavailableIds) {
        browserPersistedTracksRef.current.delete(id);
      }
      const merged = mergeDefaultDemoTrack(
        restored.tracks,
        restored.selectedId,
        isDefaultDemoTrackHidden(window.localStorage),
        demoTrackUrl,
        document.baseURI
      );
      setTracks(merged.tracks);
      setCurrentId(merged.selectedId);
      setPendingRestoreCount(restored.pendingPermissionIds.length);
      browserLibraryHydratedRef.current = true;
      await saveBrowserLibrarySnapshot(createBrowserLibrarySnapshot(
        Array.from(browserPersistedTracksRef.current, ([id, handle]) => ({ id, handle })),
        browserStoredSelectedIdRef.current
      ));
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!browserLibraryHydratedRef.current) {
      return;
    }

    if (currentId && browserPersistedTracksRef.current.has(currentId)) {
      browserStoredSelectedIdRef.current = currentId;
    }
    void saveBrowserLibrarySnapshot(createBrowserLibrarySnapshot(
      Array.from(browserPersistedTracksRef.current, ([id, handle]) => ({ id, handle })),
      browserStoredSelectedIdRef.current
    ));
  }, [currentId, tracks]);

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
    loadedTrackIdRef.current = track.id;

    setDuration(track.duration);
    return true;
  }, []);

  const playTrack = useCallback(async (track: TrackWithMedia) => {
    const audio = audioRef.current;
    if (!audio || !loadTrack(track)) {
      return false;
    }

    if (track.id === DEFAULT_DEMO_TRACK_ID) {
      demoBufferActivatedRef.current = true;
      setDemoBufferState({
        phase: 'loading',
        percent: bufferedPercent(audio.buffered, audio.duration || track.duration)
      });
    } else {
      demoBufferActivatedRef.current = false;
      setDemoBufferState(idleMediaBufferState);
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
      if (track.id === DEFAULT_DEMO_TRACK_ID) {
        setDemoBufferState((previous) => ({ ...previous, phase: 'error' }));
      }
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
    const syncDemoBuffer = (phase: MediaBufferPhase) => {
      if (
        !demoBufferActivatedRef.current ||
        loadedTrackIdRef.current !== DEFAULT_DEMO_TRACK_ID
      ) {
        return;
      }

      const percent = bufferedPercent(
        audio.buffered,
        audio.duration || currentTrack?.duration || 0
      );
      setDemoBufferState({
        phase: percent >= 100 ? 'complete' : phase,
        percent
      });
    };
    const handleProgress = () => {
      setDemoBufferState((previous) => {
        if (
          !demoBufferActivatedRef.current ||
          loadedTrackIdRef.current !== DEFAULT_DEMO_TRACK_ID
        ) {
          return previous;
        }

        const percent = bufferedPercent(
          audio.buffered,
          audio.duration || currentTrack?.duration || 0
        );
        const phase = percent >= 100
          ? 'complete'
          : previous.phase === 'ready'
            ? 'ready'
            : 'loading';
        return { phase, percent };
      });
    };
    const handleWaiting = () => syncDemoBuffer('waiting');
    const handleCanPlay = () => syncDemoBuffer('ready');
    const handleCanPlayThrough = () => syncDemoBuffer('ready');
    const handleMediaError = () => {
      if (
        demoBufferActivatedRef.current &&
        loadedTrackIdRef.current === DEFAULT_DEMO_TRACK_ID
      ) {
        setDemoBufferState((previous) => ({ ...previous, phase: 'error' }));
      }
    };

    audio.addEventListener('timeupdate', syncTime);
    audio.addEventListener('loadedmetadata', syncMetadata);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('progress', handleProgress);
    audio.addEventListener('waiting', handleWaiting);
    audio.addEventListener('stalled', handleWaiting);
    audio.addEventListener('canplay', handleCanPlay);
    audio.addEventListener('canplaythrough', handleCanPlayThrough);
    audio.addEventListener('error', handleMediaError);

    return () => {
      audio.removeEventListener('timeupdate', syncTime);
      audio.removeEventListener('loadedmetadata', syncMetadata);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('progress', handleProgress);
      audio.removeEventListener('waiting', handleWaiting);
      audio.removeEventListener('stalled', handleWaiting);
      audio.removeEventListener('canplay', handleCanPlay);
      audio.removeEventListener('canplaythrough', handleCanPlayThrough);
      audio.removeEventListener('error', handleMediaError);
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
    if (window.showOpenFilePicker) {
      try {
        const handles = await window.showOpenFilePicker({
          multiple: true,
          types: [{
            description: 'Music',
            accept: {
              'audio/*': ['.mp3', '.flac', '.wav', '.ogg', '.m4a', '.aac', '.opus', '.webm']
            }
          }]
        });
        const picked = await materializePickedFileHandles(handles, (file) => {
          const mediaUrl = URL.createObjectURL(file);
          browserObjectUrlsRef.current.add(mediaUrl);
          return mediaUrl;
        });
        for (const entry of picked.persistedTracks) {
          browserPersistedTracksRef.current.set(entry.id, entry.handle);
        }
        await addPickedTracks(picked.tracks, playAfterPick);
      } catch (error) {
        if (!(error instanceof DOMException) || error.name !== 'AbortError') {
          browserPlayAfterPickRef.current = playAfterPick;
          browserInputRef.current?.click();
        }
      }
      return;
    }
    browserPlayAfterPickRef.current = playAfterPick;
    browserInputRef.current?.click();
  }, [addPickedTracks]);

  const restoreBrowserLibrary = useCallback(async () => {
    const snapshot = createBrowserLibrarySnapshot(
      Array.from(browserPersistedTracksRef.current, ([id, handle]) => ({ id, handle })),
      browserStoredSelectedIdRef.current
    );
    const restored = await materializeBrowserLibrary(snapshot, true, (file) => {
      const mediaUrl = URL.createObjectURL(file);
      browserObjectUrlsRef.current.add(mediaUrl);
      return mediaUrl;
    });
    for (const id of restored.unavailableIds) {
      browserPersistedTracksRef.current.delete(id);
    }
    const restoredUrls = new Set(restored.tracks.map((track) => track.mediaUrl));
    for (const mediaUrl of browserObjectUrlsRef.current) {
      if (!restoredUrls.has(mediaUrl)) {
        URL.revokeObjectURL(mediaUrl);
      }
    }
    browserObjectUrlsRef.current = restoredUrls;
    const merged = mergeDefaultDemoTrack(
      restored.tracks,
      restored.selectedId,
      isDefaultDemoTrackHidden(window.localStorage),
      demoTrackUrl,
      document.baseURI
    );
    setTracks(merged.tracks);
    setCurrentId(merged.selectedId);
    setPendingRestoreCount(restored.pendingPermissionIds.length);
  }, []);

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

  const removeTrack = useCallback((track: TrackWithMedia) => {
    const remaining = tracks.filter((candidate) => candidate.id !== track.id);

    if (track.id === DEFAULT_DEMO_TRACK_ID) {
      try {
        hideDefaultDemoTrack(window.localStorage);
      } catch {
        // The row still disappears for this visit when storage is unavailable.
      }
      demoBufferActivatedRef.current = false;
      setDemoBufferState(idleMediaBufferState);
    } else {
      browserPersistedTracksRef.current.delete(track.id);
      if (browserStoredSelectedIdRef.current === track.id) {
        browserStoredSelectedIdRef.current = null;
      }
    }

    if (currentId === track.id) {
      const audio = audioRef.current;
      demoBufferActivatedRef.current = false;
      audio?.pause();
      audio?.removeAttribute('src');
      audio?.load();
      loadedMediaUrlRef.current = null;
      loadedTrackIdRef.current = null;
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(remaining[0]?.duration ?? 0);
      featureSourceRef.current = silentFeatures;
      setFeatures(silentFeatures);
      setCurrentId(remaining[0]?.id ?? null);
    }

    if (browserObjectUrlsRef.current.delete(track.mediaUrl)) {
      URL.revokeObjectURL(track.mediaUrl);
    }
    setTracks(remaining);
  }, [currentId, tracks]);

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
    saveBrowserSettings(window.localStorage, next);
  }, [settings]);

  const resetSettings = useCallback(() => {
    void updateSettings(defaultSettings);
  }, [updateSettings]);

  const presetControls = useVisualPresets(settings, updateSettings);

  return (
    <main className="app-shell">
      <audio ref={audioRef} crossOrigin="anonymous" preload="metadata" />
      <input
        ref={browserInputRef}
        className="browser-file-input"
        accept="audio/*,.mp3,.flac,.wav,.ogg,.m4a,.aac,.opus,.webm"
        multiple
        type="file"
        onChange={handleBrowserFiles}
      />
      <PlaylistDrawer open={playlistDrawerOpen} onOpenChange={setPlaylistDrawerOpen}>
        <Playlist
          currentId={currentId}
          pendingRestoreCount={pendingRestoreCount}
          tracks={tracks}
          demoBufferState={demoBufferState}
          onPickFiles={pickFilesAndPlay}
          onRemoveTrack={removeTrack}
          onRestoreLibrary={restoreBrowserLibrary}
          onSelectTrack={selectTrack}
        />
      </PlaylistDrawer>

      <section className="stage-column">
        <VisualizerStage
          features={features}
          featureSource={featureSourceRef}
          settings={settings}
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

      <SettingsDrawer open={settingsDrawerOpen} onOpenChange={setSettingsDrawerOpen}>
        <InsightPanel
          {...presetControls}
          settings={settings}
          onResetSettings={resetSettings}
          onSettingsChange={updateSettings}
        />
      </SettingsDrawer>
    </main>
  );
}
