# Music Show 纯静态网站迁移设计

## 目标

将当前仓库的可运行程序收敛为仅由 Vite、React、Three.js 和浏览器 Web API 组成的纯静态网站。构建产物继续输出到 `dist/`，可部署到任意支持 HTTPS 的静态服务器，不再提供 Electron 开发、构建或安装包能力。

## 保留范围

- 保留现有网页 UI、Web Audio 分析、Three.js 可视化、本地文件选择、IndexedDB 音乐句柄恢复、localStorage 设置与预设。
- 保留 `docs/superpowers/` 中已有的历史规格和实施计划，包括其中的 Electron 历史记录。
- 保留 `dist/` 静态构建路线，以及 `npm run dev`、`npm run build`、`npm run preview`、`npm run test` 和网页含义的 `npm run dist`。

## 删除范围

- 删除 `electron/` 下的主进程、预加载和本地媒体服务器代码。
- 删除 `tsconfig.electron.json` 与 `test/mediaServer.test.ts`。
- 从 `package.json` 和 lockfile 中删除 Electron 入口、脚本、打包配置以及 `electron`、`electron-builder`、`electron-store`、`music-metadata`、`concurrently`、`wait-on` 等仅桌面端使用的依赖。
- 删除 `window.musicShow`、`MusicShowApi` 和所有 Electron IPC 分支，使 `src/App.tsx` 只走浏览器存储、浏览器文件选择和 Blob URL 播放路径。
- 更新当前 README，只描述静态网站的开发、构建、部署和浏览器权限要求，不再宣传桌面入口。
- 将仍会读取 Electron 源文件的测试改为验证生产代码中不存在 Electron 入口或桥接。

## 运行架构

页面从静态服务器加载后，音乐文件始终由浏览器文件选择器读取。支持 File System Access API 的浏览器把文件句柄保存到 IndexedDB；不支持时退回 `<input type="file">`。设置与视觉预设只写入 localStorage。应用不请求项目自有后端，不启动本地 Node 服务，也不通过 IPC 读取文件。

## 迁移策略

采用一次性彻底移除方案，而不是保留禁用的桌面目录或拆分双包。这样 `package.json`、类型系统和应用分支都只剩一个运行环境，后续安装依赖、测试和部署不会再拉取 Electron 工具链。

## 验收标准

1. 排除保留的历史文档、依赖目录、生成物和 Git 元数据后，生产代码与配置中不存在 Electron、IPC、`window.musicShow`、`dist-electron` 或桌面打包引用。
2. 浏览器设置读取、设置保存、文件选择、播放列表恢复仍由现有自动化测试覆盖。
3. `npm test` 全部通过。
4. `npm run build` 成功，`dist/` 只包含静态 HTML、CSS 和 JavaScript 资源。
5. 用静态预览服务请求首页和主 JS 资源均返回 HTTP 200。

## 非目标

- 不删除或改写 `docs/superpowers/` 中的历史记录。
- 不增加后端、云端音乐库、账号系统或演示音乐。
- 不在本次迁移中重做 UI 或视觉效果。
