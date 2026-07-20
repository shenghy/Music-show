import { describe, expect, it, vi } from 'vitest';
import {
  createStartupProgressController,
  nextStartupProgress,
  STARTUP_STAGES,
  type StartupProgressView
} from '../src/startup/startupProgress';

function createView(): StartupProgressView {
  return {
    setProgress: vi.fn(),
    setStage: vi.fn(),
    setState: vi.fn(),
    remove: vi.fn()
  };
}

describe('startup progress', () => {
  it('moves monotonically without passing the reported target', () => {
    expect(nextStartupProgress(20, 50)).toBeGreaterThan(20);
    expect(nextStartupProgress(49.9, 50)).toBeLessThanOrEqual(50);
    expect(nextStartupProgress(80, 50)).toBe(80);
  });

  it('keeps all pre-frame stages at or below 92 percent', () => {
    expect(STARTUP_STAGES.boot.progress).toBe(8);
    expect(STARTUP_STAGES.firstFrame.progress).toBe(92);
    expect(STARTUP_STAGES.ready.progress).toBe(100);
  });

  it('reports only forward-moving stages and interpolates toward them', () => {
    const view = createView();
    const timers: Array<() => void> = [];
    const controller = createStartupProgressController({
      view,
      schedule: (callback) => {
        timers.push(callback);
        return timers.length;
      },
      cancel: () => undefined
    });

    controller.report('settings');
    controller.report('modules');
    expect(view.setStage).toHaveBeenCalledTimes(1);
    expect(view.setStage).toHaveBeenCalledWith('恢复个性设置');

    timers.shift()?.();
    const firstProgress = vi.mocked(view.setProgress).mock.calls[0]?.[0] ?? 0;
    expect(firstProgress).toBeGreaterThan(8);
    expect(firstProgress).toBeLessThanOrEqual(50);
  });

  it('completes once after the minimum display time and then fades out', () => {
    const view = createView();
    let now = 200;
    const timers: Array<{ callback: () => void; delay: number }> = [];
    const controller = createStartupProgressController({
      view,
      startedAt: 0,
      now: () => now,
      schedule: (callback, delay) => {
        timers.push({ callback, delay });
        return timers.length;
      },
      cancel: () => undefined
    });

    controller.complete();
    controller.complete();

    expect(view.setStage).toHaveBeenCalledWith('场景已就绪');
    expect(view.setProgress).toHaveBeenCalledWith(100);
    expect(timers).toHaveLength(1);
    expect(timers[0]?.delay).toBe(1000);
    expect(view.remove).not.toHaveBeenCalled();

    now = 1200;
    timers.shift()?.callback();
    expect(view.setState).toHaveBeenCalledWith('leaving');
    expect(timers[0]?.delay).toBe(450);

    timers.shift()?.callback();
    expect(view.remove).toHaveBeenCalledTimes(1);
  });

  it('stops progress and preserves a visible initialization error', () => {
    const view = createView();
    const cancelled: unknown[] = [];
    const controller = createStartupProgressController({
      view,
      schedule: () => 17,
      cancel: (timer) => cancelled.push(timer)
    });

    controller.report('terrain');
    controller.fail();
    controller.complete();

    expect(cancelled).toContain(17);
    expect(view.setStage).toHaveBeenLastCalledWith('图形引擎初始化失败，请刷新重试');
    expect(view.setState).toHaveBeenCalledWith('failed');
    expect(view.setProgress).not.toHaveBeenCalledWith(100);
  });
});
