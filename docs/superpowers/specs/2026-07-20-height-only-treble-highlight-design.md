# 柱高独立触发高亮设计

## 目标

修复柱体已经达到高位却没有显示用户高亮色的问题。柱体是否变色只由当前平滑后的实际高度决定，不再要求 FFT 高频平均能量同时超过额外门槛。

## 视觉规则

- 继续使用用户设置的“高亮触发高度”和“高频高亮颜色”。
- 柱体低于阈值时保持现有主题、流光、律动色和内部发光。
- 柱体达到阈值时开始向用户高亮色平滑过渡。
- 柱体继续升高时，高亮颜色占比和受控辉光同步增强；达到参考高度上限时显示完整高亮。
- 固定舞台热点继续限制普通高亮出现的区域，不改变圆盘旋转和普通柱体选择概率。
- 爆炸 tint、emissive 和 heat 继续在高亮之后合成，保持最高视觉优先级。

## 数据与实现

高亮使用现有 `rememberedGpuHeight`，并继续以 `STAGE_HOTSPOT.highlightReferenceHeight = 10` 归一化。高度渐变保持现有 `smoothstep(threshold, threshold + 0.08, normalizedHeight)`。

最终普通高亮混合值改为：

```text
trebleHighlightMix = highlightCenter * highlightHeight
```

移除 `audioTreble` 对高亮混合值的乘法硬门槛。音频仍负责驱动柱体高度，因此高频、低频和中频对柱体的真实抬升会自然反映到高亮结果中。

## 测试与验收

- 运行时实际 Shader 片段不得再使用 `audioTreble` 计算高亮混合值。
- 数值测试验证：阈值以下为 0，阈值处开始变化，柱体越高混合值越大，参考高度处达到完整高亮。
- 固定热点外仍为 0；爆炸颜色合成顺序保持在高亮之后。
- 完整 Vitest、TypeScript/Vite 构建和浏览器 WebGL 冒烟检查通过。
