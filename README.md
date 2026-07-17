# Music Show 网页版

在浏览器中选择本地音乐，以实时 FFT 驱动 GPU 实例化的 3D 声音星球。镜头贴近行星地平线，让每个频段都成为可见的地表活动。音乐文件通过浏览器 File API 在本机播放，不会上传到服务器。

## 直接运行

```powershell
npm install
npm run dev
```

浏览器访问 `http://127.0.0.1:5173`，点击左侧“添加音乐”，选择 MP3、FLAC、WAV、OGG、M4A、AAC、Opus 或 WebM 音频即可播放。

## 构建网页版

```powershell
npm test
npm run build
npm run preview
```

网页产物生成在 `dist/`，`npm run dist` 同样构建网页。需要兼容旧桌面入口时，可单独使用 `npm run dev:electron` 或 `npm run dist:electron`。

## 网页能力

- 方柱沿球面法线生长，铺成具有纵深感的行星地平线
- 低频唤醒板块隆起与球面涟漪，中频刻出方向脊线
- 高频点亮极光闪烁，为星球边缘添上瞬时光晕
- 紫晶核心、深渊蓝、熔岩红三套连续渐变，支持语义自动选色
- 无音乐时保持轻柔呼吸；自适应画质提供性能保护
- 参数自动保存到浏览器 localStorage
