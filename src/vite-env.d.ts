/// <reference types="vite/client" />

import type { MusicShowApi } from '../electron/preload';

declare global {
  interface Window {
    musicShow?: MusicShowApi;
  }
}
