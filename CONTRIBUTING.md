# 参与贡献

感谢你愿意改进 Music Show。

## 开始开发

需要 Node.js 22.12 或更高版本。

~~~powershell
npm ci
npm run dev
~~~

提交前请运行：

~~~powershell
npm test
npm run build
~~~

## 提交原则

- 一个 Pull Request 只解决一个清晰问题。
- 行为变化应先补充或修改测试。
- 界面变化请附截图或录屏。
- 保持现有 TypeScript、React 和 Three.js 代码风格。
- 不要提交歌曲、私人音频、.env.local、构建产物、压缩包、日志、令牌或个人路径。
- 新增依赖前说明用途和对包体积的影响。
- 用户可见行为变化应同步更新 README.md 或 CHANGELOG.md。

## 报告问题

Bug 报告请提供复现步骤、预期结果、实际结果、浏览器与操作系统版本。可以粘贴脱敏后的控制台日志，但不要上传私人音乐或敏感信息。

安全漏洞请遵循 [SECURITY.md](SECURITY.md)，不要在公开 Issue 中披露利用细节。
