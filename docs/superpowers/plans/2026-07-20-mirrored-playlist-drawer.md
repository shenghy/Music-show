# Mirrored Playlist Drawer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove the stage title, turn the playlist into a default-open mirrored drawer, and make both side panels use a 40% opaque glass surface.

**Architecture:** Add a focused `PlaylistDrawer` state/view component that mirrors the established settings drawer without a blocking backdrop. Keep playlist data and actions inside `Playlist`, move the app shell to a full-width stage, and express both drawer materials in CSS without container-level opacity.

**Tech Stack:** React 19, TypeScript, Lucide React, CSS, Vitest, React DOM server rendering, Vite

---

### Task 1: Build the left playlist drawer state component

**Files:**
- Create: `src/components/PlaylistDrawer.tsx`
- Create: `test/playlistDrawer.test.tsx`

- [ ] **Step 1: Write the failing state and markup tests**

Create `test/playlistDrawer.test.tsx`:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  isPlaylistDrawerCloseKey,
  PlaylistDrawer,
  reducePlaylistDrawer
} from '../src/components/PlaylistDrawer';

describe('playlist drawer', () => {
  it('renders the default-open contract and accessible trigger', () => {
    const html = renderToStaticMarkup(
      <PlaylistDrawer open onOpenChange={() => undefined}>
        <div>播放队列</div>
      </PlaylistDrawer>
    );
    expect(html).toContain('playlist-drawer-shell open');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('aria-label="收起播放队列"');
    expect(html).toContain('id="playlist-drawer"');
    expect(html).not.toContain('inert=""');
  });

  it('removes the closed drawer from focus order', () => {
    const html = renderToStaticMarkup(
      <PlaylistDrawer open={false} onOpenChange={() => undefined}>
        <button>歌曲</button>
      </PlaylistDrawer>
    );
    expect(html).toContain('playlist-drawer-shell closed');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('inert=""');
    expect(html).toContain('aria-label="展开播放队列"');
  });

  it('reduces drawer actions and recognizes Escape', () => {
    expect(reducePlaylistDrawer(true, 'toggle')).toBe(false);
    expect(reducePlaylistDrawer(false, 'toggle')).toBe(true);
    expect(reducePlaylistDrawer(true, 'close')).toBe(false);
    expect(reducePlaylistDrawer(false, 'open')).toBe(true);
    expect(isPlaylistDrawerCloseKey('Escape')).toBe(true);
    expect(isPlaylistDrawerCloseKey('Enter')).toBe(false);
  });
});
```

- [ ] **Step 2: Run the test and verify RED**

Run: `npm test -- test/playlistDrawer.test.tsx`

Expected: FAIL because `PlaylistDrawer.tsx` does not exist.

- [ ] **Step 3: Implement the minimal drawer component**

Create `src/components/PlaylistDrawer.tsx`:

```tsx
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useEffect, type ReactElement, type ReactNode } from 'react';

export type PlaylistDrawerAction = 'open' | 'close' | 'toggle';

type PlaylistDrawerProps = {
  children: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function reducePlaylistDrawer(open: boolean, action: PlaylistDrawerAction): boolean {
  if (action === 'toggle') return !open;
  return action === 'open';
}

export function isPlaylistDrawerCloseKey(key: string): boolean {
  return key === 'Escape';
}

export function PlaylistDrawer({ children, open, onOpenChange }: PlaylistDrawerProps): ReactElement {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isPlaylistDrawerCloseKey(event.key)) onOpenChange(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onOpenChange, open]);

  return (
    <>
      <button
        aria-controls="playlist-drawer"
        aria-expanded={open}
        aria-label={open ? '收起播放队列' : '展开播放队列'}
        className={`playlist-trigger ${open ? 'open' : 'closed'}`}
        type="button"
        onClick={() => onOpenChange(reducePlaylistDrawer(open, 'toggle'))}
      >
        {open ? <PanelLeftClose size={21} /> : <PanelLeftOpen size={21} />}
      </button>
      <section
        aria-hidden={!open}
        className={`playlist-drawer-shell ${open ? 'open' : 'closed'}`}
        id="playlist-drawer"
        inert={!open ? true : undefined}
      >
        {children}
      </section>
    </>
  );
}
```

- [ ] **Step 4: Run the drawer test and verify GREEN**

Run: `npm test -- test/playlistDrawer.test.tsx`

Expected: PASS with 3 tests.

### Task 2: Integrate the drawer, remove branding, and apply 40% glass surfaces

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/components/VisualizerStage.tsx`
- Modify: `src/styles.css`
- Create: `test/stageChrome.test.ts`
- Modify: `test/playlistDrawer.test.tsx`

- [ ] **Step 1: Write failing source and style contract tests**

Add to `test/playlistDrawer.test.tsx`:

```tsx
import { readFileSync } from 'node:fs';

it('uses a full-width stage and 40 percent drawer surfaces', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  expect(css).toMatch(/\.app-shell\s*\{[\s\S]*?position:\s*relative/);
  expect(css).toMatch(/\.playlist-drawer-shell\s*\{[\s\S]*?background:\s*rgba\(4,\s*13,\s*30,\s*0\.4\)/);
  expect(css).toMatch(/\.settings-drawer-shell\s*\{[\s\S]*?background:\s*rgba\(4,\s*13,\s*30,\s*0\.4\)/);
  expect(css).not.toMatch(/\.(?:playlist|settings)-drawer-shell\s*\{[\s\S]*?opacity:\s*0\.4/);
});
```

Create `test/stageChrome.test.ts`:

```ts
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
```

- [ ] **Step 2: Run the focused tests and verify RED**

Run: `npm test -- test/playlistDrawer.test.tsx test/stageChrome.test.ts`

Expected: FAIL because App is still a two-column grid, the title remains, and drawer CSS is missing.

- [ ] **Step 3: Integrate the drawer in App**

Add the import and default-open state in `App.tsx`:

```tsx
import { PlaylistDrawer } from './components/PlaylistDrawer';

const [playlistDrawerOpen, setPlaylistDrawerOpen] = useState(true);
```

Wrap the existing `Playlist` without changing its props:

```tsx
<PlaylistDrawer open={playlistDrawerOpen} onOpenChange={setPlaylistDrawerOpen}>
  <Playlist
    currentId={currentId}
    pendingRestoreCount={pendingRestoreCount}
    tracks={tracks}
    onPickFiles={pickFilesAndPlay}
    onRestoreLibrary={restoreBrowserLibrary}
    onSelectTrack={selectTrack}
  />
</PlaylistDrawer>
```

- [ ] **Step 4: Remove only the left brand block**

Replace the overlay content in `VisualizerStage.tsx` with:

```tsx
<div className="visualizer-overlay">
  <div className="meter-bank" aria-label="音频频段能量">
    <Meter label="Bass" value={features.bassEnergy} />
    <Meter label="Mid" value={features.midEnergy} />
    <Meter label="Treble" value={features.trebleEnergy} />
  </div>
</div>
```

Update `.visualizer-overlay` to use `justify-content: flex-end` so the meter bank remains at the upper right.

- [ ] **Step 5: Add mirrored layout and material CSS**

Change the shell to a full-width positioned container:

```css
.app-shell {
  position: relative;
  width: 100vw;
  height: 100vh;
}

.stage-column {
  display: grid;
  grid-template-rows: minmax(0, 1fr) 118px;
  width: 100%;
  height: 100%;
  min-width: 0;
}
```

Make `.playlist-panel` transparent with `width: 100%; height: 100%`, then add:

```css
.playlist-trigger {
  position: fixed;
  top: 50%;
  left: 18px;
  z-index: 42;
  display: grid;
  width: 48px;
  height: 48px;
  padding: 0;
  place-items: center;
  border: 1px solid rgba(137, 190, 255, 0.3);
  border-radius: 50%;
  color: #dcecff;
  background: rgba(5, 18, 39, 0.4);
  backdrop-filter: blur(16px) saturate(135%);
  cursor: pointer;
  transform: translateY(-50%);
  transition: left 280ms cubic-bezier(0.22, 1, 0.36, 1);
}

.playlist-trigger.open { left: 294px; }

.playlist-drawer-shell {
  position: fixed;
  inset: 0 auto 0 0;
  z-index: 36;
  width: 280px;
  height: 100vh;
  overflow: hidden;
  border-right: 1px solid rgba(153, 190, 255, 0.22);
  background: rgba(4, 13, 30, 0.4);
  box-shadow: 20px 0 46px rgba(0, 0, 20, 0.2);
  backdrop-filter: blur(20px) saturate(135%);
  pointer-events: none;
  transform: translateX(calc(-100% - 24px));
  transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1);
}

.playlist-drawer-shell.open {
  pointer-events: auto;
  transform: translateX(0);
}
```

Replace the layered `.settings-drawer-shell` background with `background: rgba(4, 13, 30, 0.4)` and reduce its outer shadow alpha to `0.2`. Add playlist selectors to the existing reduced-motion media query.

- [ ] **Step 6: Run focused tests and verify GREEN**

Run: `npm test -- test/playlistDrawer.test.tsx test/stageChrome.test.ts test/settingsDrawer.test.tsx`

Expected: PASS.

### Task 3: Complete regression and browser verification

**Files:**
- Modify only when a test exposes a defect: the files listed above

- [ ] **Step 1: Run the complete test suite**

Run: `npm test`

Expected: all tests pass with zero failures.

- [ ] **Step 2: Run the production build**

Run: `npm run build`

Expected: TypeScript and Vite succeed; the existing large-chunk warning is acceptable.

- [ ] **Step 3: Verify the real page**

Reload `http://127.0.0.1:4175/` and verify:

```text
1. The complete upper-left brand block is absent.
2. The playlist starts open and its trigger sits at the left center edge.
3. Closing it leaves no empty black column and the stage remains full width.
4. Opening the playlist does not block player controls.
5. Both drawers reveal the visualizer beneath their 40% glass surfaces.
6. No application console error appears.
```

- [ ] **Step 4: Review the final diff**

Run:

```powershell
git diff --check -- src/App.tsx src/components/PlaylistDrawer.tsx src/components/VisualizerStage.tsx src/styles.css test/playlistDrawer.test.tsx test/stageChrome.test.ts
```

Expected: no whitespace errors and no changes to playback, preset, FFT, Three.js, or particle algorithms.
