import { Settings, X } from 'lucide-react';
import { useEffect, type ReactElement, type ReactNode } from 'react';

export type SettingsDrawerAction = 'open' | 'close' | 'toggle';

type SettingsDrawerProps = {
  children: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function reduceSettingsDrawer(open: boolean, action: SettingsDrawerAction): boolean {
  if (action === 'toggle') {
    return !open;
  }
  return action === 'open';
}

export function isSettingsDrawerCloseKey(key: string): boolean {
  return key === 'Escape';
}

export function SettingsDrawer({ children, open, onOpenChange }: SettingsDrawerProps): ReactElement {
  useEffect(() => {
    if (!open) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isSettingsDrawerCloseKey(event.key)) {
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onOpenChange, open]);

  return (
    <>
      <button
        aria-controls="settings-drawer"
        aria-expanded={open}
        aria-label={open ? '关闭设置面板' : '打开设置面板'}
        className={`settings-trigger ${open ? 'open' : 'closed'}`}
        type="button"
        onClick={() => onOpenChange(reduceSettingsDrawer(open, 'toggle'))}
      >
        <Settings size={21} />
      </button>

      <div
        aria-hidden="true"
        className={`settings-backdrop ${open ? 'open' : 'closed'}`}
        onClick={() => onOpenChange(false)}
      />

      <section
        aria-hidden={!open}
        className={`settings-drawer-shell ${open ? 'open' : 'closed'}`}
        id="settings-drawer"
        inert={!open ? true : undefined}
      >
        <button
          aria-label="关闭设置面板"
          className="settings-drawer-close"
          type="button"
          onClick={() => onOpenChange(false)}
        >
          <X size={18} />
        </button>
        {children}
      </section>
    </>
  );
}
