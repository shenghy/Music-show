# Music Show

一款纯浏览器运行的本地音乐播放器：使用 Web Audio API 实时分析频谱，让 Three.js 声音地形随音乐生长、旋转与爆发。

![Music Show 预览](docs/images/music-show-preview.png)

## 特性

- 从浏览器选择 MP3、FLAC、WAV、OGG、M4A、AAC、Opus 或 WebM 音频
- GPU 实例化 3D 声音地形，实时响应低频冲击、中频律动与高频高亮
- 多套视觉主题、自定义颜色、阈值、密度与性能保护
- 设置保存在 localStorage，Chrome / Edge 可通过 IndexedDB 恢复已授权的本地音乐
- 纯静态部署，不需要数据库、Node.js 服务端或上传接口
- 115 个测试文件覆盖播放、存储、设置和视觉算法

## 隐私说明

Music Show 在浏览器本机读取并播放用户选择的音乐，不会把音乐上传到服务器。

支持 File System Access API 的浏览器可以把文件句柄保存到当前网站来源的 IndexedDB；可视化设置和必要的界面状态保存在 localStorage。更换域名或端口会产生一套新的浏览器存储，清除站点数据也会清除播放列表记录、授权记录和设置。浏览器仍可能在后续访问时要求用户重新确认文件权限。

公开仓库不包含体验歌曲，也不收集使用数据。

## 技术栈

- React 19 + TypeScript
- Three.js + Web Audio API
- Vite
- Vitest
- 浏览器 File API、File System Access API、IndexedDB 和 localStorage

## 快速开始

环境要求：Node.js 22.12 或更高版本。

克隆仓库并进入项目目录后运行：

~~~powershell
npm ci
npm run dev
~~~

浏览器访问 http://127.0.0.1:5173，点击“添加音乐”选择本地音频。

## 可选：配置私有体验音乐

仓库默认不显示体验音乐。维护者可以在本地自行提供歌曲：

1. 把已获授权的音频放到 public/test.mp3。
2. 复制 .env.example 为 .env.local。
3. 写入以下配置：

~~~dotenv
VITE_DEMO_TRACK_URL=/test.mp3
~~~

.env.local、public 目录下的常见音频、dist 和压缩包均已被 Git 忽略。请勿提交无权再分发的歌曲。

## 常用命令

~~~powershell
npm run dev      # 开发服务器
npm test         # 完整测试
npm run build    # 生产构建
npm run preview  # 预览生产构建
npm run dist     # 与 npm run build 相同
~~~

生产文件生成在 dist/。

## 项目结构

~~~text
Music-show/
├─ public/                 # 本地静态资源；私有歌曲会被忽略
├─ src/
│  ├─ audio/               # 频谱分析
│  ├─ components/          # 播放器与设置界面
│  ├─ playback/            # 本地音乐选择、队列与持久化
│  ├─ settings/            # 视觉设置与预设
│  ├─ startup/             # 启动进度
│  └─ visual/              # Three.js 场景与音频响应效果
├─ test/                   # Vitest 测试
├─ .github/                # Issue、PR、CI 与 Pages 配置
└─ vite.config.ts
~~~

## 浏览器兼容性

推荐使用最新版 Chrome 或 Edge，以获得本地文件句柄持久化能力。其他现代浏览器仍可选择并播放本地音乐，但关闭页面后可能需要重新添加文件。

WebGL、Web Audio API 和浏览器支持的音频解码格式会影响实际效果。移动设备和较低性能设备可能自动降低视觉密度。

## 静态部署

~~~powershell
npm run build
~~~

将 dist/ 中的全部文件部署到支持 HTTPS 的静态服务器即可。仓库内置 GitHub Pages 工作流；创建 GitHub 仓库后，在 Settings → Pages 中将 Source 设为 GitHub Actions。

正式环境建议：

- 使用固定的 HTTPS 地址
- 正确提供音频 MIME 类型
- 为音频启用 HTTP Range 请求
- 不要把 .env.local 或私人歌曲上传到托管平台

## 常见问题

**为什么刷新后需要重新授权音乐？**

文件权限由浏览器管理。点击“恢复上次音乐”重新确认权限即可；浏览器不支持持久文件句柄时，需要重新添加音乐。

**为什么更换域名后播放列表消失？**

IndexedDB 和 localStorage 与网站来源绑定，域名、协议或端口变化都会得到新的存储空间。

**为什么公开演示没有体验歌曲？**

歌曲不是本项目的开源组成部分。公开版本默认让访问者选择自己的本地音乐。

**为什么拖动进度条异常？**

确认静态服务器返回正确的音频 MIME 类型并支持 HTTP Range 请求。

## 参与贡献

欢迎提交 Issue 和 Pull Request。开始开发前请阅读 [贡献指南](CONTRIBUTING.md) 与 [社区行为准则](CODE_OF_CONDUCT.md)。

## 安全问题

请不要在公开 Issue 中披露漏洞利用细节。报告方式见 [安全策略](SECURITY.md)。

## 许可证

代码基于 [MIT License](LICENSE) 开源，版权归 JSPang 所有。

歌曲、第三方媒体及未明确包含在仓库中的素材不因本许可证获得授权。
