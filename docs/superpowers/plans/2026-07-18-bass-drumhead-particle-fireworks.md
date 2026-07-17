# Bass Drumhead Particle Fireworks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 Bass 砸击改为 40% 越阈值单次触发，加入 GPU 粒子喷泉爆炸、深蓝顶部光照、Bass 全局鼓膜和 Mid/Treble 随机局部网格律动。

**Architecture:** 门控、网格形变和烟花粒子数值逻辑分别保留或拆为纯函数模块，通过 TypedArray 写入现有 `ParticleDirector` 的 Three.js 资源池。渲染循环只组合预计算权重和纯函数输出，不创建逐帧对象，也不触发 React 状态更新。

**Tech Stack:** TypeScript、React、Three.js、Web Audio API、Vitest、Vite

---

### Task 1: 将 Bass 门控改为 40% 单次越阈触发

**Files:**
- Modify: `src/visual/bassImpact.ts`
- Modify: `test/bassImpact.test.ts`

- [ ] **Step 1: 写失败测试**

将门控测试改为以下行为：

```ts
it('triggers once at two fifths and does not repeat while bass stays high', () => {
  const state = createBassImpactState();
  expect(advanceBassImpact(state, 0.39, 1, true).trigger).toBe(false);
  expect(advanceBassImpact(state, 0.4, 1.01, true).trigger).toBe(true);
  expect(advanceBassImpact(state, 0.9, 2, true).trigger).toBe(false);
});

it('rearams only after bass releases below 0.3', () => {
  const state = createBassImpactState();
  advanceBassImpact(state, 0.4, 1, true);
  advanceBassImpact(state, 0.29, 1.5, true);
  expect(advanceBassImpact(state, 0.4, 1.9, true).trigger).toBe(true);
});
```

- [ ] **Step 2: 运行测试确认 RED**

Run: `npx vitest run test/bassImpact.test.ts`

Expected: FAIL，旧实现会在 `0.25` 触发并在高 Bass 保持时重复触发。

- [ ] **Step 3: 实现最小门控修改**

```ts
const ENGAGE = 0.4;
const RELEASE = 0.3;
const COOLDOWN = 0.72;
```

在 `advanceBassImpact` 中仅允许 `state.armed && energy >= ENGAGE` 触发；触发后保持 `armed = false`，只有 `energy <= RELEASE` 时重新设为 `true`。冷却仍负责过滤快速回落抖动，但不得让持续高位自动重复。

- [ ] **Step 4: 运行测试确认 GREEN**

Run: `npx vitest run test/bassImpact.test.ts`

Expected: `test/bassImpact.test.ts` 全部通过。

- [ ] **Step 5: 提交**

```bash
git add src/visual/bassImpact.ts test/bassImpact.test.ts
git commit -m "fix: rebalance bass impact gate"
```

### Task 2: 增加鼓膜和稳定随机局部律动纯函数

**Files:**
- Create: `src/visual/musicGridMotion.ts`
- Create: `test/musicGridMotion.test.ts`

- [ ] **Step 1: 写失败测试**

```ts
import { createGridMotionSeed, sampleBassDrumhead, sampleLocalGridPulse } from '../src/visual/musicGridMotion';

it('makes the bass drumhead strongest at the center and bounded at the edge', () => {
  expect(sampleBassDrumhead(0, 0, 0.8)).toBeGreaterThan(sampleBassDrumhead(1, 1, 0.8));
  expect(sampleBassDrumhead(0, 0, 0)).toBe(0);
  expect(sampleBassDrumhead(0, 0, 2)).toBeLessThanOrEqual(1);
});

it('keeps local pulse deterministic and varies across cells', () => {
  const a = createGridMotionSeed(4);
  const b = createGridMotionSeed(5);
  expect(a).toEqual(createGridMotionSeed(4));
  expect(sampleLocalGridPulse(a, 0.7, 0.8, 2)).not.toBe(sampleLocalGridPulse(b, 0.7, 0.8, 2));
});
```

- [ ] **Step 2: 运行测试确认 RED**

Run: `npx vitest run test/musicGridMotion.test.ts`

Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现纯函数模块**

```ts
export type GridMotionSeed = { weight: number; phase: number; bandMix: number };

export function createGridMotionSeed(index: number): GridMotionSeed;
export function sampleBassDrumhead(u: number, v: number, bass: number): number;
export function sampleLocalGridPulse(
  seed: GridMotionSeed,
  mid: number,
  treble: number,
  elapsed: number
): number;
```

`sampleBassDrumhead` 使用 `1 - smoothstep(0.15, 1.25, hypot(u, v))` 形成中心强、边缘弱的有界权重。`sampleLocalGridPulse` 用固定种子、慢速分组轮换和正弦相位产生稀疏错峰脉冲，Mid/Treble 为零时返回零。

- [ ] **Step 4: 运行测试确认 GREEN**

Run: `npx vitest run test/musicGridMotion.test.ts`

Expected: 新测试全部通过。

- [ ] **Step 5: 提交**

```bash
git add src/visual/musicGridMotion.ts test/musicGridMotion.test.ts
git commit -m "feat: sample bass drumhead and local grid motion"
```

### Task 3: 增加粒子喷泉数值模型

**Files:**
- Create: `src/visual/fireworkParticles.ts`
- Create: `test/fireworkParticles.test.ts`

- [ ] **Step 1: 写失败测试**

```ts
import { createFireworkLaunch, sampleFireworkParticle } from '../src/visual/fireworkParticles';

it('launches upward-biased particles with deterministic spread', () => {
  const launch = createFireworkLaunch(7, 0.8);
  expect(launch.outwardSpeed).toBeGreaterThan(0);
  expect(launch.life).toBeGreaterThan(0.45);
  expect(launch.life).toBeLessThanOrEqual(1.1);
  expect(launch).toEqual(createFireworkLaunch(7, 0.8));
});

it('applies gravity and fades particles over their lifetime', () => {
  const start = sampleFireworkParticle(0, 1, 4.5);
  const later = sampleFireworkParticle(0.6, 1, 4.5);
  expect(later.verticalOffset).toBeLessThan(4.5 * 0.6);
  expect(later.opacity).toBeLessThan(start.opacity);
});
```

- [ ] **Step 2: 运行测试确认 RED**

Run: `npx vitest run test/fireworkParticles.test.ts`

Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现粒子纯函数**

```ts
export type FireworkLaunch = {
  tangentSpeed: number;
  bitangentSpeed: number;
  outwardSpeed: number;
  life: number;
  size: number;
};

export function createFireworkLaunch(seed: number, energy: number): FireworkLaunch;
export function sampleFireworkParticle(age: number, life: number, outwardSpeed: number): {
  verticalOffset: number;
  opacity: number;
};
```

使用确定性哈希生成散射和寿命，竖直位移使用 `outwardSpeed * age - 0.5 * gravity * age²`，透明度使用有界生命周期衰减。

- [ ] **Step 4: 运行测试确认 GREEN**

Run: `npx vitest run test/fireworkParticles.test.ts`

Expected: 新测试全部通过。

- [ ] **Step 5: 提交**

```bash
git add src/visual/fireworkParticles.ts test/fireworkParticles.test.ts
git commit -m "feat: model pooled firework particles"
```

### Task 4: 集成深蓝顶光、双层网格和 GPU 粒子烟花

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `src/visual/reactorThemes.ts`
- Modify: `test/particleDirector.test.ts`
- Modify: `test/reactorThemes.test.ts`

- [ ] **Step 1: 写失败测试**

在 `test/particleDirector.test.ts` 增加容量和环境配置测试：

```ts
expect(getFireworkParticleCapacity()).toBeGreaterThanOrEqual(480);
expect(getTopLightConfig().color).toBe(0x77bfff);
expect(getTopLightConfig().intensity).toBeGreaterThan(1);
```

在 `test/reactorThemes.test.ts` 验证三个主题背景均属于深蓝范围，而主题渐变仍不同。

- [ ] **Step 2: 运行测试确认 RED**

Run: `npx vitest run test/particleDirector.test.ts test/reactorThemes.test.ts`

Expected: FAIL，新导出和深蓝背景配置尚不存在。

- [ ] **Step 3: 增加预计算网格参数**

在 `rebuildTerrain` 中为每个网格索引生成 `GridMotionSeed` 并保存到 TypedArray。渲染循环的高度组合改为：

```ts
const targetHeight = getUniformGridBaseHeight(elapsedTime)
  + sampleBassDrumhead(frame.u, frame.v, features.bassEnergy * sensitivity) * 2.8 * terrainHeight
  + sampleLocalGridPulse(seed, features.midEnergy, features.trebleEnergy, elapsedTime) * 2.2 * terrainHeight
  + treblePeakLift[index]
  + bassImpactLift[index] * 5.8 * terrainHeight;
```

- [ ] **Step 4: 增加固定 GPU 粒子池**

在 `ParticleDirector` 中创建独立 `THREE.Points` 烟花池，使用固定容量位置、速度、寿命、年龄、起始色和结束色 TypedArray。Bass 包络首次进入 `flash > 0` 时只发射一次粒子；每帧原地更新粒子位置、颜色、透明度/尺寸属性，死亡粒子复用。`dispose()` 释放几何和材质。

- [ ] **Step 5: 应用深蓝环境和顶部光照**

三个主题背景与雾色都改为深蓝基调；增加 `DirectionalLight(0x77bfff, 2.4)` 从上方照向网格。添加低透明度、深度不写入的锥形体积光材质，并保证主题只改变网格、粒子和砸击渐变。

- [ ] **Step 6: 运行聚焦测试确认 GREEN**

Run: `npx vitest run test/bassImpact.test.ts test/musicGridMotion.test.ts test/fireworkParticles.test.ts test/particleDirector.test.ts test/reactorThemes.test.ts`

Expected: 所有聚焦测试通过。

- [ ] **Step 7: 提交**

```bash
git add src/visual/ParticleDirector.ts src/visual/reactorThemes.ts test/particleDirector.test.ts test/reactorThemes.test.ts
git commit -m "feat: render drumhead grid and particle fireworks"
```

### Task 5: 完整验证与网页版验收

**Files:**
- Modify only if verification exposes a defect.

- [ ] **Step 1: 运行完整测试**

Run: `npx vitest run --exclude '.worktrees/**'`

Expected: 所有主项目测试通过，0 failures。

- [ ] **Step 2: 构建网页版**

Run: `npm run dist`

Expected: TypeScript 和 Vite 构建成功，产物位于 `dist/`。

- [ ] **Step 3: 浏览器视觉验收**

启动 `npm run preview -- --host 127.0.0.1 --port 4175`，检查：

- 背景为深蓝而非黑色，顶部有可见但不刺眼的光照。
- Bass 低于 40% 不砸击，越过门槛只砸击一次。
- 落地爆闪后产生向天空运动的粒子火花。
- Bass 驱动整面网格做鼓膜式同步起伏。
- Mid/Treble 驱动稀疏随机点错峰跳动。
- 控制台无错误，页面与构建 JS 资源均返回 HTTP 200。

- [ ] **Step 4: 最终状态检查**

Run: `git status --short`

Expected: 仅保留用户原有未跟踪文件 `sea-wave-preview.png`，无其他未提交改动。
