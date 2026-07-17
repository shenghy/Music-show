import { contextBridge, ipcRenderer } from 'electron';
import type { AppSettings, SongInsight, Track } from '../src/types.js';

type TrackWithMedia = Track & { mediaUrl: string };

const api = {
  pickFiles: () => ipcRenderer.invoke('music:pickFiles') as Promise<TrackWithMedia[]>,
  readMetadata: (filePath: string) => ipcRenderer.invoke('music:readMetadata', filePath) as Promise<TrackWithMedia>,
  searchSong: (track: Track) => ipcRenderer.invoke('insight:searchSong', track) as Promise<SongInsight>,
  getSettings: () => ipcRenderer.invoke('settings:get') as Promise<AppSettings>,
  setSettings: (patch: Partial<AppSettings>) => ipcRenderer.invoke('settings:set', patch) as Promise<AppSettings>
};

contextBridge.exposeInMainWorld('musicShow', api);

export type MusicShowApi = typeof api;
