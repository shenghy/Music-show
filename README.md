# Music Show 网页版

在浏览器中载入本地音乐，以实时 FFT 驱动 GPU 实例化的 3D 反应堆声音地形。音乐文件通过浏览器 File API 在本机播放，不会上传到服务器。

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

纯网页产物生成在 `dist/`。`npm run dist` 现在同样只生成网页，不再创建 EXE。需要兼容旧桌面入口时，可单独使用 `npm run dev:electron` 或 `npm run dist:electron`。

## 网页能力

- 低频驱动中心抬升与扩散涟漪
- 中频驱动方向性地形起伏
- 高频驱动火花和流星
- 紫晶核心、深渊蓝、熔岩红及语义自动配色
- Bloom、雾、动态灯光、镜头缓慢旋转
- 参数自动保存到浏览器 localStorage
