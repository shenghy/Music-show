import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useEffect, type ReactElement, type ReactNode } from 'react';

export type PlaylistDrawerAction = 'open' | 'close' | 'toggle';

type PlaylistDrawerProps = {
  children: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function reducePlaylistDrawer(open: boolean, action: PlaylistDrawerAction): boolean {
  if (action === 'toggle') {
    return !open;
  }
  return action === 'open';
}

export function isPlaylistDrawerCloseKey(key: string): boolean {
  return key === 'Escape';
}

export function PlaylistDrawer({ children, open, onOpenChange }: PlaylistDrawerProps): ReactElement {
  useEffect(() => {
    if (!open) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isPlaylistDrawerCloseKey(event.key)) {
        onOpenChange(false);
      }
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
