# 能量核心加载页面 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在网页主包执行前立即显示蓝紫能量核心加载页，以真实启动里程碑驱动进度，并在 Three.js 第一帧完成且至少展示 1.2 秒后自动进入现有播放器。

**Architecture:** `index.html` 承担零依赖首屏 DOM 与关键样式；独立的 `startupProgress` 模块管理单调进度、阶段文案、最短展示时间、淡出和错误状态。`main.tsx`、`App.tsx`、`VisualizerStage.tsx` 只上报各自已经完成的启动里程碑，不修改播放器、设置恢复或 Three.js 渲染算法。

**Tech Stack:** React 19、TypeScript、Vite、Three.js、Vitest、原生 DOM/CSS

---

### Task 1: 启动进度模型与 DOM 控制器

**Files:**
- Create: `src/startup/startupProgress.ts`
- Create: `test/startupProgress.test.ts`

- [ ] **Step 1: 写进度边界和控制器失败测试**

在 `test/startupProgress.test.ts` 中覆盖单调递增、首帧前 92% 封顶、阶段文案、幂等完成、1.2 秒最短展示和错误状态。测试使用注入的假时钟与假视图，不依赖 jsdom：

```ts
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

  it('keeps pre-frame stages at or below 92 percent', () => {
    expect(STARTUP_STAGES.firstFrame.progress).toBe(92);
    expect(STARTUP_STAGES.ready.progress).toBe(100);
  });

  it('completes once after the minimum display time', () => {
    const view = createView();
    let now = 200;
    const timers: Array<() => void> = [];
    const controller = createStartupProgressController({
      view,
      startedAt: 0,
      now: () => now,
      schedule: (callback) => { timers.push(callback); return timers.length; },
      cancel: () => undefined
    });

    controller.complete();
    controller.complete();
    expect(view.setStage).toHaveBeenCalledWith('场景已就绪');
    expect(view.setProgress).toHaveBeenCalledWith(100);
    expect(view.remove).not.toHaveBeenCalled();
    now = 1200;
    timers.shift()?.();
    expect(view.setState).toHaveBeenCalledWith('leaving');
  });

  it('stops on initialization failure', () => {
    const view = createView();
    const controller = createStartupProgressController({ view });
    controller.fail();
    expect(view.setStage).toHaveBeenCalledWith('图形引擎初始化失败，请刷新重试');
    expect(view.setState).toHaveBeenCalledWith('failed');
  });
});
```

- [ ] **Step 2: 运行测试并确认 RED**

Run: `npm test -- test/startupProgress.test.ts`

Expected: FAIL，提示无法找到 `../src/startup/startupProgress`。

- [ ] **Step 3: 实现最小启动控制器**

创建 `src/startup/startupProgress.ts`，包含以下公共契约：

```ts
export const STARTUP_STAGES = {
  boot: { progress: 8, label: '唤醒声音引擎' },
  modules: { progress: 25, label: '加载视觉模块' },
  settings: { progress: 50, label: '恢复个性设置' },
  terrain: { progress: 78, label: '构建声音地形' },
  firstFrame: { progress: 92, label: '渲染第一帧' },
  ready: { progress: 100, label: '场景已就绪' }
} as const;

export type StartupStage = keyof typeof STARTUP_STAGES;

export type StartupProgressView = {
  setProgress(value: number): void;
  setStage(label: string): void;
  setState(state: 'active' | 'leaving' | 'failed'): void;
  remove(): void;
};

export function nextStartupProgress(current: number, target: number): number {
  if (target <= current) return current;
  return Math.min(target, current + Math.max(0.25, (target - current) * 0.08));
}
```

控制器应实现 `report(stage)`、`complete()`、`fail()`、`dispose()`；`report` 只接受更高里程碑并平滑接近目标；`complete` 立即写入 100% 和“场景已就绪”，等待从 HTML 记录的起始时间累计满 1.2 秒后设置 `leaving`，450ms 后移除；重复 `complete` 不创建第二套定时器；`fail` 取消进度与完成定时器并保留错误页。

同文件增加浏览器单例适配器：通过 `#startup-loader`、`#startup-progress`、`#startup-progress-fill`、`#startup-percent`、`#startup-status` 更新 DOM，导出 `reportStartupStage`、`completeStartup`、`failStartup`。不存在加载 DOM 时所有方法安全无操作。

- [ ] **Step 4: 运行聚焦测试并确认 GREEN**

Run: `npm test -- test/startupProgress.test.ts`

Expected: PASS，4 tests passed。

- [ ] **Step 5: 提交进度控制器**

```powershell
git add -- src/startup/startupProgress.ts test/startupProgress.test.ts
git commit -m "feat: add startup progress controller"
```

### Task 2: 主包之前可见的能量核心加载页

**Files:**
- Modify: `index.html`
- Create: `test/startupLoadingScreen.test.ts`

- [ ] **Step 1: 写首屏结构与视觉契约失败测试**

创建 `test/startupLoadingScreen.test.ts`：

```ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('startup loading screen', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

  it('exists before the application module', () => {
    expect(html).toContain('id="startup-loader"');
    expect(html).toContain('role="progressbar"');
    expect(html.indexOf('id="startup-loader"')).toBeLessThan(html.indexOf('/src/main.tsx'));
    expect(html).toContain('id="startup-progress-fill"');
    expect(html).toContain('id="startup-percent">8%</');
    expect(html).toContain('唤醒声音引擎');
  });

  it('defines the energy core, fade, failure and reduced-motion states', () => {
    expect(html).toContain('.startup-core');
    expect(html).toContain('linear-gradient(90deg');
    expect(html).toContain('#startup-loader[data-state="leaving"]');
    expect(html).toContain('#startup-loader[data-state="failed"]');
    expect(html).toContain('@media (prefers-reduced-motion: reduce)');
  });
});
```

- [ ] **Step 2: 运行测试并确认 RED**

Run: `npm test -- test/startupLoadingScreen.test.ts`

Expected: FAIL，因为 `index.html` 尚无 `#startup-loader`。

- [ ] **Step 3: 在 `index.html` 添加立即加载结构和关键 CSS**

在 `<head>` 内加入内联关键样式，使用以下固定结构和状态选择器：

```html
<body>
  <div
    id="startup-loader"
    data-state="active"
    aria-label="正在加载声音地形"
  >
    <div class="startup-stars" aria-hidden="true"></div>
    <div class="startup-loader-content">
      <div class="startup-core" aria-hidden="true">
        <i></i><i></i><i></i>
      </div>
      <div
        id="startup-progress"
        class="startup-progress"
        role="progressbar"
        aria-valuemin="0"
        aria-valuemax="100"
        aria-valuenow="8"
      >
        <span id="startup-progress-fill"></span>
      </div>
      <div class="startup-readout">
        <strong id="startup-percent">8%</strong>
        <span id="startup-status" role="status" aria-live="polite">唤醒声音引擎</span>
      </div>
    </div>
  </div>
  <div id="root"></div>
  <script>window.__MUSIC_SHOW_LOADER_STARTED_AT__ = performance.now();</script>
  <script type="module" src="/src/main.tsx"></script>
</body>
```

CSS 要求：深蓝径向渐变与轻量星点背景；核心使用三层旋转/呼吸光环；进度条为青蓝、蓝紫、洋红渐变；白色只用于可读文字且不产生高强度 Bloom；`leaving` 仅改变透明度和可见性，过渡 450ms；`failed` 停止动画并把状态文案改为错误色；减少动态偏好下禁用旋转、缩放和流光。

- [ ] **Step 4: 运行加载页测试并确认 GREEN**

Run: `npm test -- test/startupLoadingScreen.test.ts`

Expected: PASS，2 tests passed。

- [ ] **Step 5: 提交静态加载页**

```powershell
git add -- index.html test/startupLoadingScreen.test.ts
git commit -m "feat: add immediate energy core loading screen"
```

### Task 3: 将真实 React 和 Three.js 里程碑接入加载页

**Files:**
- Modify: `src/vite-env.d.ts`
- Modify: `src/main.tsx`
- Modify: `src/App.tsx`
- Modify: `src/components/VisualizerStage.tsx`
- Create: `test/startupMilestones.test.ts`

- [ ] **Step 1: 写启动链路契约失败测试**

创建 `test/startupMilestones.test.ts`，读取源码并验证：

```ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('startup milestone wiring', () => {
  it('reports module and settings milestones', () => {
    expect(read('../src/main.tsx')).toContain("reportStartupStage('modules')");
    expect(read('../src/App.tsx')).toContain("reportStartupStage('settings')");
  });

  it('completes only after the first visual frame', () => {
    const stage = read('../src/components/VisualizerStage.tsx');
    expect(stage).toContain("reportStartupStage('terrain')");
    expect(stage).toContain("reportStartupStage('firstFrame')");
    expect(stage.indexOf('director.update(')).toBeLessThan(stage.indexOf('completeStartup()'));
  });

  it('keeps startup failures visible', () => {
    const main = read('../src/main.tsx');
    expect(main).toContain("window.addEventListener('error'");
    expect(main).toContain("window.addEventListener('unhandledrejection'");
    expect(main).toContain('failStartup()');
  });
});
```

- [ ] **Step 2: 运行契约测试并确认 RED**

Run: `npm test -- test/startupMilestones.test.ts`

Expected: FAIL，启动模块尚未导入或调用里程碑 API。

- [ ] **Step 3: 接入启动里程碑**

在 `src/vite-env.d.ts` 扩展 `Window`：

```ts
interface Window {
  __MUSIC_SHOW_LOADER_STARTED_AT__?: number;
}
```

在 `src/main.tsx` 导入 `reportStartupStage` 和 `failStartup`，先注册 `error` / `unhandledrejection` 监听，再调用 `reportStartupStage('modules')`。现有渲染树保持不变，但用同步保护确保根节点或首次渲染立即失败时加载页进入错误态：

```tsx
window.addEventListener('error', () => failStartup());
window.addEventListener('unhandledrejection', () => failStartup());
reportStartupStage('modules');

try {
  createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
} catch (error) {
  failStartup();
  throw error;
}
```

在 `src/App.tsx` 导入 `reportStartupStage`，新增只运行于挂载生命周期的 effect：

```ts
useEffect(() => {
  reportStartupStage('settings');
}, []);
```

在 `src/components/VisualizerStage.tsx` 导入三个启动函数。`ParticleDirector` 构造成功后报告 `terrain`；第一次渲染闭包中先报告 `firstFrame`，调用现有 `director.update(...)`，确认调用返回后只执行一次 `completeStartup()`：

```ts
let firstFramePending = true;
reportStartupStage('terrain');

const render = () => {
  if (firstFramePending) reportStartupStage('firstFrame');
  director.update(featureSource.current, (performance.now() - startedAtRef.current) / 1000);
  if (firstFramePending) {
    firstFramePending = false;
    completeStartup();
  }
  animationFrame = requestAnimationFrame(render);
};
```

如果构造或首次 `update` 抛错，调用 `failStartup()` 后继续抛出错误，让开发控制台保留根因。不得改动 `ParticleDirector`、FFT、音频或现有每帧状态逻辑。

- [ ] **Step 4: 运行启动链路测试并确认 GREEN**

Run: `npm test -- test/startupProgress.test.ts test/startupLoadingScreen.test.ts test/startupMilestones.test.ts`

Expected: PASS，9 tests passed。

- [ ] **Step 5: 提交启动链路接线**

```powershell
git add -- src/vite-env.d.ts src/main.tsx src/App.tsx src/components/VisualizerStage.tsx test/startupMilestones.test.ts
git commit -m "feat: complete loader after first visual frame"
```

### Task 4: 完整验证与浏览器验收

**Files:**
- Modify only if verification exposes a loader-specific defect.

- [ ] **Step 1: 运行所有测试**

Run: `npm test`

Expected: 全部 Vitest 测试通过；不能新增失败、未处理拒绝或资源泄漏告警。

- [ ] **Step 2: 运行生产构建**

Run: `npm run build`

Expected: TypeScript 和 Vite 构建成功，`dist/index.html` 包含 `startup-loader`；允许保留仓库现有的大 chunk 警告，但不得出现新错误。

- [ ] **Step 3: 启动独立预览端口并验证 HTTP**

Run:

```powershell
Start-Process -FilePath npm.cmd -ArgumentList 'run','preview','--','--port','4176' -WorkingDirectory 'E:\Code\Music-show' -WindowStyle Hidden
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:4176/ | Select-Object StatusCode
```

Expected: `StatusCode` 为 `200`。

- [ ] **Step 4: 浏览器验证真实首屏和自动进入**

在 Chromium 中刷新 `http://127.0.0.1:4176/` 并确认：

1. 页面导航后立即出现深蓝星空和蓝紫能量核心，不先闪出空白或播放器。
2. 百分比单调增长，文案依次进入视觉模块、个性设置、声音地形和第一帧阶段。
3. 即使缓存命中，加载页仍至少展示约 1.2 秒。
4. 100% 后约 450ms 淡出，现有播放器、歌单抽屉、设置抽屉和声音地形可正常操作。
5. 控制台没有应用错误；设置刷新恢复行为与修改前一致。

- [ ] **Step 5: 检查改动边界**

Run:

```powershell
git diff --check
git status --short
```

Expected: 本功能只涉及计划列出的启动文件和测试；用户原有未提交改动仍保留，未被重置或覆盖。
