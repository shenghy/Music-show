# 内置视觉预设设计

## 目标

把当前 Google Chrome 中的全部 5 套个人视觉预设固化到网页源码中，使所有访客首次进入即可使用，同时保留用户基于内置预设调整参数并保存个人副本的能力。

## 内置预设清单

所有预设未在界面暴露的字段统一使用 `visualIntensity: 0.85` 和 `particleQuality: 'medium'`。

### 黑绿科技

- `sensitivity: 1.1`
- `terrainHeight: 0.9`
- `motionSpeed: 1.2`
- `responseRadius: 0.9`
- `cameraRotation: true`
- `gridDensity: 'high'`
- `ripplesEnabled: true`
- `sparksEnabled: true`
- `reactorTheme: 'techGreen'`
- `impactColorStart: '#06e03c'`
- `impactColorEnd: '#008a3c'`
- `pulseColorStart: '#65c88b'`
- `pulseColorEnd: '#056b19'`
- `trebleHighlightColor: '#23a432'`
- `trebleHighlightThreshold: 0.7`

### 黑紫酷炫

- `sensitivity: 1.3`
- `terrainHeight: 0.95`
- `motionSpeed: 1.3`
- `responseRadius: 0.75`
- `cameraRotation: true`
- `gridDensity: 'high'`
- `ripplesEnabled: true`
- `sparksEnabled: true`
- `reactorTheme: 'black'`
- `impactColorStart: '#b830f8'`
- `impactColorEnd: '#bf03b9'`
- `pulseColorStart: '#da90ee'`
- `pulseColorEnd: '#ff6beb'`
- `trebleHighlightColor: '#c601ac'`
- `trebleHighlightThreshold: 0.55`

### 蓝色大海

- `sensitivity: 1.5`
- `terrainHeight: 1.15`
- `motionSpeed: 1.7`
- `responseRadius: 0.65`
- `cameraRotation: true`
- `gridDensity: 'high'`
- `ripplesEnabled: true`
- `sparksEnabled: true`
- `reactorTheme: 'abyss'`
- `impactColorStart: '#b4d2f8'`
- `impactColorEnd: '#0010f0'`
- `pulseColorStart: '#ffffff'`
- `pulseColorEnd: '#788cf2'`
- `trebleHighlightColor: '#77b1fd'`
- `trebleHighlightThreshold: 0.57`

### 黑金律动

- `sensitivity: 1.2`
- `terrainHeight: 1`
- `motionSpeed: 0.8`
- `responseRadius: 0.75`
- `cameraRotation: true`
- `gridDensity: 'high'`
- `ripplesEnabled: true`
- `sparksEnabled: true`
- `reactorTheme: 'black'`
- `impactColorStart: '#ff9238'`
- `impactColorEnd: '#ff830f'`
- `pulseColorStart: '#ecbb09'`
- `pulseColorEnd: '#916403'`
- `trebleHighlightColor: '#ffa305'`
- `trebleHighlightThreshold: 0.7`

### 黑白森林

- `sensitivity: 1.5`
- `terrainHeight: 0.95`
- `motionSpeed: 1`
- `responseRadius: 0.55`
- `cameraRotation: true`
- `gridDensity: 'medium'`
- `ripplesEnabled: true`
- `sparksEnabled: true`
- `reactorTheme: 'ricePaper'`
- `impactColorStart: '#aaaaac'`
- `impactColorEnd: '#87858a'`
- `pulseColorStart: '#1a1a1a'`
- `pulseColorEnd: '#fafafa'`
- `trebleHighlightColor: '#666666'`
- `trebleHighlightThreshold: 0.63`

## 数据模型

- 新增只读的 `BUILT_IN_VISUAL_PRESETS` 常量，包含稳定的 `builtin:` 前缀 ID、名称和完整 `VisualPresetSettings`。
- 内置预设随 JavaScript 包发布，不依赖 localStorage、账号、接口或数据库。
- 个人预设继续保存在现有 localStorage 文档中，保持当前上限和持久化格式兼容。
- 下拉框使用统一的预设选项视图模型，明确标记 `origin: 'builtin' | 'user'`，避免把内置项误写回个人文档。

## 选择与编辑流程

- 下拉框按“内置预设”和“我的预设”两个分组显示。
- 选择内置预设后直接把完整设置应用到当前画面。
- 内置预设选中时，“覆盖”“重命名”“删除”不可用，“保存为”可用。
- 用户修改任意参数后，继续显示当前内置预设为已修改状态。
- 点击“保存为”沿用现有命名流程，生成可覆盖、重命名和删除的个人预设，不改动内置原版。
- 选择个人预设时保持现有全部行为。

## 选择持久化

- 现有 `selectedPresetId` 继续用于持久化最后选择，允许保存稳定的 `builtin:` ID。
- 加载文档时，合法的内置 ID 或仍存在的个人 ID 可以恢复；无效 ID 回退为临时配置。
- 不改变当前设置本身的持久化，刷新页面后画面参数和预设选中状态保持一致。

## 同名去重

- 如果个人预设与内置预设名称相同且全部视觉参数相同，下拉框只显示内置版本；个人数据保留在 localStorage 中，不进行删除。
- 如果名称相同但参数不同，内置版本保持原名，个人版本显示为“名称（个人）”。
- 比较前先标准化设置和名称，避免大小写、空格或旧字段造成误判。

## 组件边界

- `builtInVisualPresets.ts` 只负责官方预设数据和查询。
- `visualPresets.ts` 继续负责个人预设文档、标准化、选择和比较纯函数。
- `useVisualPresets.ts` 负责合并内置与个人选项、应用设置和操作权限。
- `PresetControls.tsx` 只负责分组渲染和根据选中来源禁用按钮。
- `InsightPanel`、`App`、播放器、FFT 和 Three.js 不增加新的数据职责。

## 验证

- 精确测试 5 套内置预设的名称、ID、顺序和全部参数。
- 测试内置 ID 和个人 ID 的选择持久化及旧文档迁移。
- 测试同名同参数去重、同名不同参数加“个人”后缀。
- 测试内置预设不可覆盖、重命名或删除，但可以另存为个人预设。
- 组件测试验证两个分组和按钮禁用状态。
- 运行完整测试、生产构建，并分别在无本地预设的浏览器会话和现有 Chrome 会话验证显示、应用、去重与控制台状态。

## 非目标

- 不增加账号、云同步、后端接口或数据库。
- 不允许用户修改内置预设源码版本。
- 不改变任何音乐分析或视觉动效算法。
