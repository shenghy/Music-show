export const STARTUP_STAGES = {
  boot: { progress: 8, label: '唤醒声音引擎' },
  modules: { progress: 25, label: '加载视觉模块' },
  settings: { progress: 50, label: '恢复个性设置' },
  terrain: { progress: 78, label: '构建声音地形' },
  firstFrame: { progress: 92, label: '渲染第一帧' },
  ready: { progress: 100, label: '场景已就绪' }
} as const;

export type StartupStage = keyof typeof STARTUP_STAGES;
export type StartupProgressState = 'active' | 'leaving' | 'failed';

export type StartupProgressView = {
  setProgress(value: number): void;
  setStage(label: string): void;
  setState(state: StartupProgressState): void;
  remove(): void;
};

type StartupTimer = unknown;

type StartupProgressControllerOptions = {
  view: StartupProgressView;
  startedAt?: number;
  now?: () => number;
  schedule?: (callback: () => void, delay: number) => StartupTimer;
  cancel?: (timer: StartupTimer) => void;
  minimumDisplayMs?: number;
  fadeDurationMs?: number;
};

export type StartupProgressController = {
  report(stage: StartupStage): void;
  complete(): void;
  fail(): void;
  dispose(): void;
};

const INITIAL_PROGRESS = STARTUP_STAGES.boot.progress;

export function nextStartupProgress(current: number, target: number): number {
  if (target <= current) {
    return current;
  }

  return Math.min(target, current + Math.max(0.25, (target - current) * 0.08));
}

export function createStartupProgressController(
  options: StartupProgressControllerOptions
): StartupProgressController {
  const {
    view,
    startedAt = readStartupStartedAt(),
    now = readNow,
    schedule = scheduleTimer,
    cancel = cancelTimer,
    minimumDisplayMs = 1200,
    fadeDurationMs = 450
  } = options;

  let currentProgress: number = INITIAL_PROGRESS;
  let targetProgress: number = INITIAL_PROGRESS;
  let progressTimer: StartupTimer | null = null;
  let completionTimer: StartupTimer | null = null;
  let removalTimer: StartupTimer | null = null;
  let completed = false;
  let failed = false;

  const clearTimer = (timer: StartupTimer | null): void => {
    if (timer !== null) {
      cancel(timer);
    }
  };

  const scheduleProgressTick = (): void => {
    if (progressTimer !== null || completed || failed || currentProgress >= targetProgress) {
      return;
    }

    progressTimer = schedule(() => {
      progressTimer = null;
      currentProgress = nextStartupProgress(currentProgress, targetProgress);
      view.setProgress(currentProgress);
      scheduleProgressTick();
    }, 32);
  };

  const report = (stage: StartupStage): void => {
    if (completed || failed) {
      return;
    }

    const milestone = STARTUP_STAGES[stage];
    if (milestone.progress <= targetProgress) {
      return;
    }

    targetProgress = milestone.progress;
    view.setStage(milestone.label);
    scheduleProgressTick();
  };

  const complete = (): void => {
    if (completed || failed) {
      return;
    }

    completed = true;
    clearTimer(progressTimer);
    progressTimer = null;
    currentProgress = STARTUP_STAGES.ready.progress;
    targetProgress = STARTUP_STAGES.ready.progress;
    view.setStage(STARTUP_STAGES.ready.label);
    view.setProgress(STARTUP_STAGES.ready.progress);

    const remainingDisplayTime = Math.max(0, minimumDisplayMs - (now() - startedAt));
    completionTimer = schedule(() => {
      completionTimer = null;
      view.setState('leaving');
      removalTimer = schedule(() => {
        removalTimer = null;
        view.remove();
      }, fadeDurationMs);
    }, remainingDisplayTime);
  };

  const fail = (): void => {
    if (failed) {
      return;
    }

    failed = true;
    completed = false;
    clearTimer(progressTimer);
    clearTimer(completionTimer);
    clearTimer(removalTimer);
    progressTimer = null;
    completionTimer = null;
    removalTimer = null;
    view.setStage('图形引擎初始化失败，请刷新重试');
    view.setState('failed');
  };

  const dispose = (): void => {
    clearTimer(progressTimer);
    clearTimer(completionTimer);
    clearTimer(removalTimer);
    progressTimer = null;
    completionTimer = null;
    removalTimer = null;
  };

  return { report, complete, fail, dispose };
}

function readNow(): number {
  return typeof performance === 'undefined' ? Date.now() : performance.now();
}

function readStartupStartedAt(): number {
  if (typeof window !== 'undefined' && typeof window.__MUSIC_SHOW_LOADER_STARTED_AT__ === 'number') {
    return window.__MUSIC_SHOW_LOADER_STARTED_AT__;
  }

  return readNow();
}

function scheduleTimer(callback: () => void, delay: number): StartupTimer {
  return globalThis.setTimeout(callback, delay);
}

function cancelTimer(timer: StartupTimer): void {
  globalThis.clearTimeout(timer as ReturnType<typeof setTimeout>);
}

function createDomView(doc: Document): StartupProgressView | null {
  const loader = doc.getElementById('startup-loader');
  const progress = doc.getElementById('startup-progress');
  const fill = doc.getElementById('startup-progress-fill');
  const percent = doc.getElementById('startup-percent');
  const status = doc.getElementById('startup-status');

  if (!loader || !progress || !fill || !percent || !status) {
    return null;
  }

  return {
    setProgress(value) {
      const rounded = Math.round(Math.min(100, Math.max(0, value)));
      progress.setAttribute('aria-valuenow', String(rounded));
      fill.style.width = `${rounded}%`;
      percent.textContent = `${rounded}%`;
    },
    setStage(label) {
      status.textContent = label;
    },
    setState(state) {
      loader.dataset.state = state;
    },
    remove() {
      loader.remove();
    }
  };
}

let startupController: StartupProgressController | null | undefined;

function getStartupController(): StartupProgressController | null {
  if (startupController !== undefined) {
    return startupController;
  }

  if (typeof document === 'undefined') {
    startupController = null;
    return startupController;
  }

  const view = createDomView(document);
  startupController = view ? createStartupProgressController({ view }) : null;
  return startupController;
}

export function reportStartupStage(stage: StartupStage): void {
  getStartupController()?.report(stage);
}

export function completeStartup(): void {
  getStartupController()?.complete();
}

export function failStartup(): void {
  getStartupController()?.fail();
}
