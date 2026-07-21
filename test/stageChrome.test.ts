import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('stage chrome', () => {
  it('removes the complete left brand block but keeps audio meters', () => {
    const source = readFileSync(
      new URL('../src/components/VisualizerStage.tsx', import.meta.url),
      'utf8'
    );

    expect(source).not.toContain('声音星球');
    expect(source).not.toContain('Scene Director');
    expect(source).toContain('className="meter-bank"');
    expect(source).toContain('label="Bass"');
    expect(source).toContain('label="Mid"');
    expect(source).toContain('label="Treble"');
  });

  it('initializes the playlist drawer open in App', () => {
    const source = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');

    expect(source).toContain("import { PlaylistDrawer } from './components/PlaylistDrawer';");
    expect(source).toContain('const [playlistDrawerOpen, setPlaylistDrawerOpen] = useState(true);');
    expect(source).toContain('<PlaylistDrawer open={playlistDrawerOpen}');
    expect(source).toContain('onOpenChange={setPlaylistDrawerOpen}');
  });
});
