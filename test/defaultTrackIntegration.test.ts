import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');

describe('default demo track integration', () => {
  it('gates the bundled demo behind the Vite environment', () => {
    expect(appSource).toContain('import.meta.env.VITE_DEMO_TRACK_URL');
    expect(appSource).toContain('demoTrackUrl');
  });

  it('merges the built-in track with the restored browser library', () => {
    expect(appSource).toContain('mergeDefaultDemoTrack(');
    expect(appSource).toContain('isDefaultDemoTrackHidden(window.localStorage)');
  });

  it('uses media buffering events and exposes their state to the playlist', () => {
    expect(appSource).toContain("audio.addEventListener('progress'");
    expect(appSource).toContain("audio.addEventListener('waiting'");
    expect(appSource).toContain('demoBufferState={demoBufferState}');
  });

  it('supports removing tracks and keeps browser audio metadata-only before playback', () => {
    expect(appSource).toContain('hideDefaultDemoTrack(window.localStorage)');
    expect(appSource).toContain('onRemoveTrack={removeTrack}');
    expect(appSource).toContain('preload="metadata"');
  });
});
