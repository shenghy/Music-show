# Tempo Dust Stage Gradient Grid Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 用鼓点驱动砸击频率、随机范围和扩散速度，以七束虚拟灯照亮共享微尘粒子场，并将网格升级为更高更细的单柱与全局双重渐变。

**Architecture:** 新增纯函数节奏跟踪、冲击参数、舞台灯和网格外观模块，将可测试的数值逻辑从 `ParticleDirector` 分离。`ParticleDirector` 只维护固定 TypedArray、Uniform、粒子池和 InstancedMesh；可见灯束由尘埃 Shader 形成，不创建实体光锥或七个阴影灯。

**Tech Stack:** TypeScript、Three.js、Web Audio API、Vitest、Vite

---

### Task 1: 鼓点上升沿与动态节奏映射

**Files:**
- Create: `src/visual/tempoTracker.ts`
- Create: `test/tempoTracker.test.ts`

- [ ] **Step 1: 写失败测试**

```ts
import {
  advanceTempoTracker,
  createTempoTrackerState,
  mapBeatIntervalToImpactDuration,
  mapBeatIntervalToLightSpeed
} from '../src/visual/tempoTracker';

it('triggers on a supported beat rising edge without repeating on a held pulse', () => {
  const state = createTempoTrackerState();
  expect(advanceTempoTracker(state, 0.7, 0.35, 1, true).trigger).toBe(true);
  expect(advanceTempoTracker(state, 0.8, 0.7, 1.1, true).trigger).toBe(false);
  advanceTempoTracker(state, 0.1, 0.35, 1.2, true);
  expect(advanceTempoTracker(state, 0.75, 0.35, 1.6, true).trigger).toBe(true);
});

it('maps fast beats to faster impact waves and faster bounded lights', () => {
  expect(mapBeatIntervalToImpactDuration(0.3)).toBeLessThan(mapBeatIntervalToImpactDuration(0.9));
  expect(mapBeatIntervalToImpactDuration(0.01)).toBeGreaterThanOrEqual(0.65);
  expect(mapBeatIntervalToImpactDuration(5)).toBeLessThanOrEqual(1.6);
  expect(mapBeatIntervalToLightSpeed(0.3)).toBeGreaterThan(mapBeatIntervalToLightSpeed(0.9));
  expect(mapBeatIntervalToLightSpeed(0)).toBeLessThanOrEqual(0.65);
});
```

- [ ] **Step 2: 运行测试确认 RED**

Run: `npx vitest run test/tempoTracker.test.ts`

Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现节奏模块**

```ts
export type TempoTrackerState = {
  pulseHigh: boolean;
  lastBeatAt: number;
  beatInterval: number;
  beatIndex: number;
};

export type TempoDecision = {
  state: TempoTrackerState;
  trigger: boolean;
  beatInterval: number;
};

export function createTempoTrackerState(): TempoTrackerState;
export function advanceTempoTracker(
  state: TempoTrackerState,
  beatPulse: number,
  bassEnergy: number,
  elapsed: number,
  enabled: boolean,
  target?: TempoDecision
): TempoDecision;
export function mapBeatIntervalToImpactDuration(interval: number): number;
export function mapBeatIntervalToLightSpeed(interval: number): number;
```

触发阈值使用 `beatPulse >= 0.42 && bassEnergy >= 0.24`，释放阈值使用 `beatPulse <= 0.20`。动态保护间隔为 `clamp(beatInterval * 0.55, 0.22, 0.65)`；有效间隔用 `previous * 0.65 + current * 0.35` 平滑并限制到 `0.28–1.10s`。

- [ ] **Step 4: 运行测试确认 GREEN**

Run: `npx vitest run test/tempoTracker.test.ts`

Expected: 新测试全部通过。

- [ ] **Step 5: 提交**

```bash
git add src/visual/tempoTracker.ts test/tempoTracker.test.ts
git commit -m "feat: track beat-driven visual tempo"
```

### Task 2: 随机冲击配置与中后部落点约束

**Files:**
- Modify: `src/visual/bassImpact.ts`
- Modify: `test/bassImpact.test.ts`

- [ ] **Step 1: 写失败测试**

```ts
import { createBassImpactProfile, selectBassImpactIndex } from '../src/visual/bassImpact';

it('creates deterministic impact profiles with varied bounded radii', () => {
  const profiles = [1, 2, 3, 4].map((seed) => createBassImpactProfile(seed, 0.6));
  expect(new Set(profiles.map((profile) => profile.radiusScale)).size).toBeGreaterThan(1);
  expect(profiles.every((profile) => profile.radiusScale >= 0.18 && profile.radiusScale <= 0.34)).toBe(true);
  expect(profiles[0]).toEqual(createBassImpactProfile(1, 0.6));
});

it('selects only central rear cells', () => {
  const weights = new Float32Array(20 * 20).fill(1);
  const selected = selectBassImpactIndex(weights, 20, 5, new Int32Array(0), 3, {
    minU: 0.2, maxU: 0.8, minV: 0.48, maxV: 0.72
  });
  const row = Math.floor(selected / 20);
  const column = selected % 20;
  expect((column + 0.5) / 20).toBeGreaterThanOrEqual(0.2);
  expect((column + 0.5) / 20).toBeLessThanOrEqual(0.8);
  expect((row + 0.5) / 20).toBeGreaterThanOrEqual(0.48);
  expect((row + 0.5) / 20).toBeLessThanOrEqual(0.72);
});
```

- [ ] **Step 2: 运行测试确认 RED**

Run: `npx vitest run test/bassImpact.test.ts`

Expected: FAIL，随机配置和区域参数不存在。

- [ ] **Step 3: 实现冲击配置和区域筛选**

```ts
export type BassImpactProfile = {
  duration: number;
  radiusScale: number;
  bandScale: number;
  secondaryDelay: number;
};

export type BassImpactRegion = {
  minU: number; maxU: number; minV: number; maxV: number;
};

export function createBassImpactProfile(seed: number, beatInterval: number): BassImpactProfile;
```

`createBassImpactProfile` 使用确定性哈希生成 `0.18–0.34` 半径、`0.85–1.25` 波宽和 `0.06–0.14` 第二波延迟；时长调用 `mapBeatIntervalToImpactDuration`。`sampleBassImpactEnvelope` 增加 `duration` 参数，扩散阶段按事件时长计算；`sampleBassGridWave` 接收 profile 并使用随机半径、波宽和延迟。`selectBassImpactIndex` 在评分前过滤归一化 `u/v`。

- [ ] **Step 4: 运行测试确认 GREEN**

Run: `npx vitest run test/bassImpact.test.ts test/tempoTracker.test.ts`

Expected: 两组测试全部通过。

- [ ] **Step 5: 提交**

```bash
git add src/visual/bassImpact.ts test/bassImpact.test.ts
git commit -m "feat: vary tempo impact waves and constrain targets"
```

### Task 3: 七灯运动与共享微尘参数

**Files:**
- Create: `src/visual/stageDust.ts`
- Create: `test/stageDust.test.ts`

- [ ] **Step 1: 写失败测试**

```ts
import {
  STAGE_DUST_CAPACITY,
  STAGE_LIGHT_COUNT,
  STAGE_LIGHT_STRIDE,
  createStageDustSeed,
  writeStageLightRig
} from '../src/visual/stageDust';

it('uses seven virtual lights and a fixed dust field', () => {
  expect(STAGE_LIGHT_COUNT).toBe(7);
  expect(STAGE_DUST_CAPACITY).toBe(1200);
});

it('writes bounded analogous lights and moves faster for fast beats', () => {
  const slow = new Float32Array(STAGE_LIGHT_COUNT * STAGE_LIGHT_STRIDE);
  const fast = new Float32Array(STAGE_LIGHT_COUNT * STAGE_LIGHT_STRIDE);
  writeStageLightRig(2, 0.9, slow);
  writeStageLightRig(2, 0.3, fast);
  expect(Array.from(slow).every(Number.isFinite)).toBe(true);
  expect(fast).not.toEqual(slow);
});

it('creates deterministic bounded dust seeds', () => {
  const target = new Float32Array(4);
  expect(createStageDustSeed(12, target)).toBe(target);
  expect(target).toEqual(createStageDustSeed(12, new Float32Array(4)));
  expect(Array.from(target).every((value) => value >= 0 && value <= 1)).toBe(true);
});
```

- [ ] **Step 2: 运行测试确认 RED**

Run: `npx vitest run test/stageDust.test.ts`

Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现舞台灯与尘埃参数模块**

```ts
export const STAGE_LIGHT_COUNT = 7;
export const STAGE_DUST_CAPACITY = 1200;
export const STAGE_LIGHT_STRIDE = 11;
export const STAGE_LIGHT_COLORS = [0x4ba8ff, 0x55d8ff, 0x6878ff, 0x8a63ff] as const;
export function createStageDustSeed(index: number, target?: Float32Array): Float32Array;
export function writeStageLightRig(elapsed: number, beatInterval: number, target: Float32Array): Float32Array;
```

每盏灯在连续 `11` 个浮点槽位写入原点 `3`、方向 `3`、RGB `3`、锥角余弦 `1` 和强度 `1`；不同相位和频率产生错峰扫描，速度使用 `mapBeatIntervalToLightSpeed`。尘埃 seed 保存归一化位置和漂移相位。

- [ ] **Step 4: 运行测试确认 GREEN**

Run: `npx vitest run test/stageDust.test.ts test/tempoTracker.test.ts`

Expected: 新测试全部通过。

- [ ] **Step 5: 提交**

```bash
git add src/visual/stageDust.ts test/stageDust.test.ts
git commit -m "feat: model seven-light dust stage"
```

### Task 4: 高细柱与双重渐变配置

**Files:**
- Create: `src/visual/gridAppearance.ts`
- Create: `test/gridAppearance.test.ts`

- [ ] **Step 1: 写失败测试**

```ts
import {
  GRID_BASE_HEIGHT,
  GRID_COLUMN_WIDTH_SCALE,
  GRID_MAX_HEIGHT,
  sampleGridGradientPhase
} from '../src/visual/gridAppearance';

it('uses taller thinner bounded columns', () => {
  expect(GRID_COLUMN_WIDTH_SCALE).toBeCloseTo(0.62);
  expect(GRID_BASE_HEIGHT).toBeCloseTo(1);
  expect(GRID_MAX_HEIGHT).toBeGreaterThan(8);
});

it('keeps the global gradient deterministic and bounded', () => {
  const phase = sampleGridGradientPhase(0.3, 0.7, 5, 0.4);
  expect(phase).toBe(sampleGridGradientPhase(0.3, 0.7, 5, 0.4));
  expect(phase).toBeGreaterThanOrEqual(0);
  expect(phase).toBeLessThanOrEqual(1);
});
```

- [ ] **Step 2: 运行测试确认 RED**

Run: `npx vitest run test/gridAppearance.test.ts`

Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现网格外观配置**

```ts
export const GRID_COLUMN_WIDTH_SCALE = 0.62;
export const GRID_BASE_HEIGHT = 1;
export const GRID_MAX_HEIGHT = 12;
export function sampleGridGradientPhase(u: number, v: number, elapsed: number, tempoSpeed: number): number;
```

渐变相位使用横纵坐标和慢速时间正弦组合并限制到 `0–1`。该函数同时用于 CPU 颜色验收和 Shader 参数对照测试。

- [ ] **Step 4: 运行测试确认 GREEN**

Run: `npx vitest run test/gridAppearance.test.ts`

Expected: 新测试全部通过。

- [ ] **Step 5: 提交**

```bash
git add src/visual/gridAppearance.ts test/gridAppearance.test.ts
git commit -m "feat: define tall gradient grid appearance"
```

### Task 5: 集成节奏冲击、尘埃 Shader 与渐变网格材质

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: 写失败测试**

```ts
import {
  getStageDustCapacity,
  getStageLightCount,
  getVisibleBeamMeshCount,
  getGridColumnProportions
} from '../src/visual/ParticleDirector';

expect(getStageDustCapacity()).toBe(1200);
expect(getStageLightCount()).toBe(7);
expect(getVisibleBeamMeshCount()).toBe(0);
expect(getGridColumnProportions()).toEqual({ widthScale: 0.62, baseHeight: 1, maxHeight: 12 });
```

- [ ] **Step 2: 运行测试确认 RED**

Run: `npx vitest run test/particleDirector.test.ts`

Expected: FAIL，新导出不存在。

- [ ] **Step 3: 接入节奏跟踪和每事件冲击参数**

用 `TempoTrackerState` 替换旧固定 Bass 门控。为六个冲击槽增加 duration、radiusScale、bandScale、secondaryDelay TypedArray；触发时写入 `createBassImpactProfile` 快照，更新时传给 envelope 和 grid-wave 采样。落点选择固定传入 `{ minU: 0.2, maxU: 0.8, minV: 0.48, maxV: 0.72 }`。

- [ ] **Step 4: 删除实体光锥并创建共享尘埃 Points**

删除 `skyBeam` 的 ConeGeometry、材质、场景挂载和 dispose 逻辑。创建 `1200` 点 BufferGeometry，属性包含初始位置和漂移 seed；ShaderMaterial 接收时间、节奏速度以及七灯方向/颜色/强度 Uniform 数组。顶点着色器循环七灯计算照亮程度，片元着色器用 `gl_PointCoord` 生成柔和微尘圆点。整个尘埃场一次 Draw Call。

- [ ] **Step 5: 更新七灯 Uniform**

每帧调用 `writeStageLightRig` 写入复用 Float32Array，再将数值复制到已创建的 Vector3/Color Uniform 对象；不得创建新数组、Vector 或 Color。灯转速使用当前平滑 beat interval。

- [ ] **Step 6: 接入高细柱和渐变材质**

网格单元宽度乘 `GRID_COLUMN_WIDTH_SCALE`，基础高度调用 `GRID_BASE_HEIGHT`，合并高度后 clamp 到 `GRID_MAX_HEIGHT`。通过 `MeshStandardMaterial.onBeforeCompile` 注入局部 `position.y`、网格 `x/z`、时间、底部深蓝色和主题顶部色；片元颜色混合单柱纵向渐变、顶部高光和移动全局渐变。保存 shader 引用并在每帧更新 time/tempo uniform。

- [ ] **Step 7: 运行聚焦测试和构建**

Run: `npx vitest run test/tempoTracker.test.ts test/bassImpact.test.ts test/stageDust.test.ts test/gridAppearance.test.ts test/particleDirector.test.ts && npm run build`

Expected: 聚焦测试和 TypeScript/Vite 构建全部通过。

- [ ] **Step 8: 提交**

```bash
git add src/visual/ParticleDirector.ts test/particleDirector.test.ts
git commit -m "feat: render tempo dust stage and gradient columns"
```

### Task 6: 完整验证与浏览器视觉验收

**Files:**
- Modify only if verification reveals a defect.

- [ ] **Step 1: 运行完整测试**

Run: `npx vitest run --exclude '.worktrees/**'`

Expected: 所有主项目测试通过，0 failures。

- [ ] **Step 2: 构建网页版**

Run: `npm run dist`

Expected: TypeScript 和 Vite 构建成功，产物位于 `dist/`。

- [ ] **Step 3: 浏览器验收**

启动生产预览并验证：鼓点触发比上一版更频繁；快节奏扩散快、慢节奏扩散慢；落点仅在中间偏后；多次扩散半径不同；七束光完全由细尘粒子勾勒且没有实体光锥；灯光随节奏扫描；柱子更高更细并具有纵向和全局移动渐变；浏览器控制台无错误。

- [ ] **Step 4: HTTP 与状态检查**

确认 `/` 和构建 JS 资源均返回 HTTP 200。运行 `git status --short`，预期仅保留用户原有 `sea-wave-preview.png`。
