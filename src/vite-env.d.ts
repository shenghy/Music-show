/// <reference types="vite/client" />

import type { PersistedFileHandle } from './playback/browserLibrary';

interface ImportMetaEnv {
  readonly VITE_DEMO_TRACK_URL?: string;
}

declare global {
  interface Window {
    __MUSIC_SHOW_LOADER_STARTED_AT__?: number;
    showOpenFilePicker?: (options?: {
      multiple?: boolean;
      types?: Array<{
        description?: string;
        accept: Record<string, string[]>;
      }>;
    }) => Promise<PersistedFileHandle[]>;
  }
}
