import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import Store from 'electron-store';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parseFile } from 'music-metadata';
import type { AppSettings, Track } from '../src/types.js';
import { resolveSongInsight } from '../src/insight/songInsight.js';
import { defaultSettings } from '../src/settings/defaultSettings.js';
import { normalizeSettings } from '../src/settings/visualizerSettings.js';
import { MediaServer } from './mediaServer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isDev = process.env.VITE_DEV_SERVER_URL || !app.isPackaged;
const mediaServer = new MediaServer();
const store = new Store<{ settings: AppSettings; insightCache: Record<string, unknown> }>({
  defaults: {
    settings: defaultSettings,
    insightCache: {}
  }
});

async function createWindow(): Promise<void> {
  const mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1080,
    minHeight: 700,
    title: 'Music Show',
    backgroundColor: '#090d10',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  if (isDev) {
    await mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL ?? 'http://localhost:5173');
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    await mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.whenReady().then(async () => {
  await mediaServer.start();
  registerIpc();
  await createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  mediaServer.close();
});

function registerIpc(): void {
  ipcMain.handle('music:pickFiles', async () => {
    const result = await dialog.showOpenDialog({
      title: '选择音乐文件',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Music', extensions: ['mp3', 'flac', 'wav', 'ogg', 'm4a'] }
      ]
    });

    if (result.canceled) {
      return [];
    }

    return Promise.all(result.filePaths.map((filePath) => readTrackMetadata(filePath)));
  });

  ipcMain.handle('music:readMetadata', async (_event, filePath: string) => readTrackMetadata(filePath));

  ipcMain.handle('insight:searchSong', async (_event, track: Track) => {
    const settings = normalizeSettings(store.get('settings'));
    const cacheKey = `${track.title}|${track.artist}|${track.album}`;
    const cached = store.get(`insightCache.${cacheKey}`) as unknown;
    if (cached) {
      return cached;
    }

    const insight = await resolveSongInsight(track, {
      onlineSearch: settings.onlineSearch,
      defaultTheme: settings.defaultTheme
    });
    store.set(`insightCache.${cacheKey}`, insight);
    return insight;
  });

  ipcMain.handle('settings:get', () => {
    const settings = normalizeSettings(store.get('settings'));
    store.set('settings', settings);
    return settings;
  });
  ipcMain.handle('settings:set', (_event, patch: Partial<AppSettings>) => {
    const next = normalizeSettings({ ...store.get('settings'), ...patch });
    store.set('settings', next);
    return next;
  });
}

async function readTrackMetadata(filePath: string): Promise<Track & { mediaUrl: string }> {
  try {
    const metadata = await parseFile(filePath);
    const parsed = path.parse(filePath);

    return {
      id: `${filePath}-${metadata.format.duration ?? 0}`,
      filePath,
      mediaUrl: mediaServer.registerFile(filePath),
      title: metadata.common.title || parsed.name,
      artist: metadata.common.artist || 'Unknown Artist',
      album: metadata.common.album || '',
      duration: metadata.format.duration ?? 0,
      metadataStatus: metadata.common.title || metadata.common.artist ? 'ready' : 'fallback'
    };
  } catch {
    const parsed = path.parse(filePath);
    return {
      id: filePath,
      filePath,
      mediaUrl: mediaServer.registerFile(filePath),
      title: parsed.name,
      artist: 'Unknown Artist',
      album: '',
      duration: 0,
      metadataStatus: 'fallback'
    };
  }
}
