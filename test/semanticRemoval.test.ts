import { existsSync, globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function read(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
}

describe('semantic scene removal boundaries', () => {
  it('keeps the browser runtime independent from song insights', () => {
    const app = read('src/App.tsx');
    const stage = read('src/components/VisualizerStage.tsx');
    const director = read('src/visual/ParticleDirector.ts');

    expect(app).not.toContain('createFallbackInsight');
    expect(app).not.toContain('searchSong');
    expect(stage).not.toContain('createRenderInsight');
    expect(stage).not.toContain('insightRef');
    expect(director).not.toContain('SongInsight');
  });

  it('wraps the existing settings panel in a controlled drawer without changing the stage inputs', () => {
    const app = read('src/App.tsx');
    const drawerStart = app.indexOf('<SettingsDrawer');
    const drawerEnd = app.indexOf('</SettingsDrawer>');
    const panelPosition = app.indexOf('<InsightPanel');

    expect(app).toContain("import { SettingsDrawer } from './components/SettingsDrawer';");
    expect(app).toContain('const [settingsDrawerOpen, setSettingsDrawerOpen] = useState(false);');
    expect(drawerStart).toBeGreaterThan(-1);
    expect(panelPosition).toBeGreaterThan(drawerStart);
    expect(panelPosition).toBeLessThan(drawerEnd);
    expect(app).toContain('open={settingsDrawerOpen}');
    expect(app).toContain('onOpenChange={setSettingsDrawerOpen}');
    expect(app).toContain('<VisualizerStage\n          features={features}\n          featureSource={featureSourceRef}\n          settings={settings}\n        />');
  });

  it('contains only browser runtime entrypoints', () => {
    const app = read('src/App.tsx');
    const viteEnvironment = read('src/vite-env.d.ts');
    const gitignore = read('.gitignore');
    const lockfile = JSON.parse(read('package-lock.json')) as {
      packages?: Record<string, unknown>;
    };
    const packageJson = JSON.parse(read('package.json')) as {
      main?: string;
      scripts?: Record<string, string>;
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
      build?: unknown;
    };

    expect(existsSync(new URL('../electron/', import.meta.url))).toBe(false);
    expect(existsSync(new URL('../tsconfig.electron.json', import.meta.url))).toBe(false);
    expect(packageJson.main).toBeUndefined();
    expect(packageJson.build).toBeUndefined();
    expect(Object.entries(packageJson.scripts ?? {}).filter(
      ([name, command]) => /electron|ipc/i.test(`${name} ${command}`)
    )).toEqual([]);
    for (const name of [
      'electron',
      'electron-builder',
      'electron-store',
      'music-metadata',
      'concurrently',
      'wait-on'
    ]) {
      expect(packageJson.dependencies?.[name]).toBeUndefined();
      expect(packageJson.devDependencies?.[name]).toBeUndefined();
      expect(lockfile.packages?.[`node_modules/${name}`]).toBeUndefined();
    }
    expect(app).not.toContain('window.musicShow');
    expect(viteEnvironment).not.toContain('MusicShowApi');
    expect(viteEnvironment).not.toContain('musicShow?:');
    expect(gitignore).not.toMatch(/^dist-electron\/$/m);
    expect(gitignore).not.toMatch(/^release\/$/m);

    const activeFiles = [
      'package.json',
      'README.md',
      'tsconfig.json',
      'vite.config.ts',
      ...globSync('src/**/*.{ts,tsx}', { cwd: new URL('../', import.meta.url) })
    ];
    const forbiddenReferences = activeFiles.flatMap((path) => {
      const matches = read(path).match(/\b(?:electron|ipcMain|ipcRenderer|musicShow|MusicShowApi|dist-electron)\b/gi);
      return matches?.map((match) => `${path}: ${match}`) ?? [];
    });
    expect(forbiddenReferences).toEqual([]);
  });
});
