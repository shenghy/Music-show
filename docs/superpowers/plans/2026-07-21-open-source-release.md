# Music Show Open Source Release Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Prepare the current pure-static Music Show web app for a professional first GitHub open-source release without publishing the private demo song.

**Architecture:** Keep the browser-only React/Vite application as the sole public product. Gate the local demo track behind an ignored Vite environment variable, keep audio and generated artifacts out of Git, add standard community and GitHub automation files, and verify local-demo and public-default modes independently.

**Tech Stack:** React 19, TypeScript 5.9, Vite 7, Vitest 4, Three.js, GitHub Actions, GitHub Pages

---

## File map

- Modify .gitignore and create .env.example plus ignored .env.local for the private song boundary.
- Modify src/playback/defaultTrack.ts, src/App.tsx, src/vite-env.d.ts and their tests for the optional demo URL.
- Modify package.json and package-lock.json for public metadata.
- Rewrite README.md and create docs/images/music-show-preview.png.
- Create LICENSE, CONTRIBUTING.md, CODE_OF_CONDUCT.md, SECURITY.md and CHANGELOG.md.
- Create GitHub issue/PR templates, Dependabot, CI and Pages workflows.

### Task 1: Protect private and generated files

**Files:**
- Modify: .gitignore
- Create: .env.example
- Create locally but do not track: .env.local

- [ ] **Step 1: Record private artifact hashes and sizes**

Run:

~~~powershell
Get-FileHash public/test.mp3 -Algorithm SHA256
Get-Item 'Music Show Web 0.1.0.zip', sea-wave-preview.png | Select-Object FullName,Length
~~~

Expected: all three files exist before editing, so later checks can prove they were preserved.

- [ ] **Step 2: Expand .gitignore**

Preserve existing rules and add:

~~~gitignore
.env
.env.*
!.env.example

*.zip
*.7z
*.rar

public/**/*.mp3
public/**/*.flac
public/**/*.wav
public/**/*.ogg
public/**/*.m4a
public/**/*.aac
public/**/*.opus
public/**/*.webm
~~~

- [ ] **Step 3: Create public and private environment files**

Create tracked .env.example:

~~~dotenv
# Optional private/local demo track. Leave empty in public deployments.
VITE_DEMO_TRACK_URL=
~~~

Create ignored .env.local:

~~~dotenv
VITE_DEMO_TRACK_URL=/test.mp3
~~~

- [ ] **Step 4: Prove exclusions**

Run:

~~~powershell
git check-ignore -v public/test.mp3 '.env.local' 'Music Show Web 0.1.0.zip'
git check-ignore .env.example
~~~

Expected: the first command identifies ignore rules for all three private/generated files; .env.example remains trackable.

### Task 2: Gate the demo track with TDD

**Files:**
- Modify: test/defaultTrack.test.ts
- Modify: test/defaultTrackIntegration.test.ts
- Modify: src/playback/defaultTrack.ts
- Modify: src/App.tsx
- Modify: src/vite-env.d.ts

- [ ] **Step 1: Write failing unit tests**

Update configured calls to pass a demo URL and add:

~~~ts
it('does not insert a demo when no private demo URL is configured', () => {
  expect(mergeDefaultDemoTrack([], null, false, null, 'https://music.example.com/')).toEqual({
    tracks: [],
    selectedId: null
  });
});

it('resolves the configured private demo URL against the deployment base', () => {
  expect(createDefaultDemoTrack('./private-demo.mp3', 'https://music.example.com/show/').mediaUrl)
    .toBe('https://music.example.com/show/private-demo.mp3');
});
~~~

Add this integration test:

~~~ts
it('gates the bundled demo behind the Vite environment', () => {
  expect(appSource).toContain('import.meta.env.VITE_DEMO_TRACK_URL');
  expect(appSource).toContain('demoTrackUrl');
});
~~~

- [ ] **Step 2: Confirm the red state**

Run:

~~~powershell
npx vitest run test/defaultTrack.test.ts test/defaultTrackIntegration.test.ts
~~~

Expected: FAIL because the helpers always insert test.mp3 and App does not read the environment variable.

- [ ] **Step 3: Implement the optional URL**

Use these signatures and decision:

~~~ts
export function createDefaultDemoTrack(
  demoTrackUrl: string,
  baseUrl: string
): TrackWithMedia;

export function mergeDefaultDemoTrack(
  tracks: readonly TrackWithMedia[],
  selectedId: string | null,
  hidden: boolean,
  demoTrackUrl: string | null,
  baseUrl: string
): { tracks: TrackWithMedia[]; selectedId: string | null };
~~~

Inside merge:

~~~ts
const localTracks = tracks.filter((track) => track.id !== DEFAULT_DEMO_TRACK_ID);
const merged = hidden || !demoTrackUrl
  ? localTracks
  : [createDefaultDemoTrack(demoTrackUrl, baseUrl), ...localTracks];
~~~

At App module scope:

~~~ts
const demoTrackUrl = import.meta.env.VITE_DEMO_TRACK_URL?.trim() || null;
~~~

Pass demoTrackUrl to all three merge call sites. Type the setting in src/vite-env.d.ts:

~~~ts
interface ImportMetaEnv {
  readonly VITE_DEMO_TRACK_URL?: string;
}
~~~

- [ ] **Step 4: Confirm green state**

Run:

~~~powershell
npx vitest run test/defaultTrack.test.ts test/defaultTrackIntegration.test.ts test/playbackQueue.test.ts test/playlist.test.tsx
npm test
~~~

Expected: focused tests and the complete suite pass.

### Task 3: Add public package metadata

**Files:**
- Modify: package.json
- Modify: package-lock.json

- [ ] **Step 1: Add metadata while retaining private: true**

Add:

~~~json
"license": "MIT",
"keywords": ["music-visualizer", "threejs", "web-audio", "react", "vite"],
"engines": { "node": ">=22.12.0" }
~~~

Use the English description: Browser-based local music player with real-time FFT-driven 3D visualizations. Do not invent repository, homepage or profile URLs.

- [ ] **Step 2: Regenerate and verify the lockfile**

Run:

~~~powershell
npm install --package-lock-only
npm ci
~~~

Expected: both exit 0 and package-lock root metadata matches package.json.

### Task 4: Create the public README and screenshot

**Files:**
- Rewrite: README.md
- Create: docs/images/music-show-preview.png

- [ ] **Step 1: Build and preview current UI**

Run npm run build, then serve port 4175. Open the page, wait for the WebGL scene and confirm there are no browser errors.

- [ ] **Step 2: Capture the current interface**

Capture only the application viewport to docs/images/music-show-preview.png. No browser chrome, absolute path, account, local filename or other private data may appear. Do not reuse sea-wave-preview.png because it shows an older semantic-scene design.

- [ ] **Step 3: Rewrite README with these final sections**

~~~markdown
# Music Show

一款纯浏览器运行的本地音乐播放器：使用 Web Audio API 实时分析频谱，让 Three.js 声音地形随音乐生长、旋转与爆发。

![Music Show 预览](docs/images/music-show-preview.png)

## 特性
## 隐私说明
## 技术栈
## 快速开始
## 可选：配置私有体验音乐
## 常用命令
## 项目结构
## 浏览器兼容性
## 静态部署
## 常见问题
## 参与贡献
## 安全问题
## 许可证
~~~

State that music is local-only, stored permissions are origin-bound, public builds contain no song, production should use HTTPS, and a private .env.local may enable /test.mp3.

- [ ] **Step 4: Validate links and UTF-8**

Run:

~~~powershell
Get-Content -Raw -Encoding UTF8 README.md | Out-Null
Test-Path docs/images/music-show-preview.png
rg -n 'test\.mp3|VITE_DEMO_TRACK_URL|LICENSE|CONTRIBUTING|SECURITY' README.md
~~~

Expected: screenshot and every referenced document are present.

### Task 5: Add license and community documents

**Files:**
- Create: LICENSE
- Create: CONTRIBUTING.md
- Create: CODE_OF_CONDUCT.md
- Create: SECURITY.md
- Create: CHANGELOG.md

- [ ] **Step 1: Add standard MIT text**

Use Copyright (c) 2026 JSPang.

- [ ] **Step 2: Add contributor guidance**

Require Node 22.12+, npm ci, npm test, npm run build, focused changes and no committed music/private configuration.

- [ ] **Step 3: Add conduct, security and history**

Define respectful collaboration and maintainer enforcement. Tell vulnerability reporters to use GitHub private vulnerability reporting and never publish exploit details in an issue. Start CHANGELOG with version 0.1.0 dated 2026-07-21 and the static web feature set.

- [ ] **Step 4: Validate README links**

Run rg for CONTRIBUTING.md, SECURITY.md and LICENSE, then require every target file to exist.

### Task 6: Add GitHub collaboration templates

**Files:**
- Create: .github/ISSUE_TEMPLATE/bug_report.yml
- Create: .github/ISSUE_TEMPLATE/feature_request.yml
- Create: .github/ISSUE_TEMPLATE/config.yml
- Create: .github/pull_request_template.md

- [ ] **Step 1: Create issue forms**

Bug reports require reproduction, expected/actual behavior, browser/OS, console output and confirmation that no private music is attached. Feature requests require problem, proposal, alternatives and privacy/performance impact.

- [ ] **Step 2: Create PR checklist**

Require focused scope, tests, build, visual evidence for UI changes, no private audio/secrets, and documentation updates.

- [ ] **Step 3: Parse YAML and inspect content**

Use the bundled workspace Python YAML runtime to parse every yml file. Run rg for privacy and verification prompts.

### Task 7: Add CI, Pages and Dependabot

**Files:**
- Create: .github/workflows/ci.yml
- Create: .github/workflows/pages.yml
- Create: .github/dependabot.yml

- [ ] **Step 1: Add cross-platform CI**

Trigger pushes to master and pull requests. Matrix ubuntu-latest and windows-latest, Node 22, npm cache, npm ci, npm test and npm run build.

- [ ] **Step 2: Add tested Pages deployment**

Use checkout, setup-node, npm ci, npm test, actions/configure-pages, then:

~~~yaml
- name: Build for GitHub Pages
  run: npm run build -- --base "\${{ steps.pages.outputs.base_path }}"
- uses: actions/upload-pages-artifact@v3
  with:
    path: dist
- uses: actions/deploy-pages@v4
~~~

Grant pages: write and id-token: write, use the github-pages environment, and deploy only after tests/build succeed.

- [ ] **Step 3: Add Dependabot**

Configure version 2 weekly updates for npm and github-actions, maximum five open PRs per ecosystem.

- [ ] **Step 4: Parse all YAML**

Parse files with the bundled YAML runtime and confirm required actions and commands with rg.

### Task 8: Verify local and public modes

**Files:**
- No source changes expected.

- [ ] **Step 1: Verify local private-demo mode**

Run npm test and npm run build. Compare SHA256 for public/test.mp3 and dist/test.mp3. Expected: tests/build pass and hashes match.

- [ ] **Step 2: Verify public-default mode without deleting local state**

Temporarily move the verified .env.local to a safe explicit path within the repo, build to a separate output directory, run the preview, verify the empty-library 添加音乐 action and confirm there is no test.mp3 request, then restore .env.local. Resolve and verify every move target before acting.

- [ ] **Step 3: Verify production smoke behavior**

Require HTTP 200 for page, JS and CSS; one WebGL canvas; visible player/library controls; zero JavaScript or WebGL errors.

- [ ] **Step 4: Run final checks**

~~~powershell
npm test
npm run build
git diff --check
git status --short
git ls-files | rg -i '\.(mp3|flac|wav|ogg|m4a|aac|opus|webm|zip|7z|rar)$'
git grep -n -I -E '(API[_-]?KEY|SECRET|TOKEN|PASSWORD|PRIVATE KEY)' -- ':!package-lock.json'
~~~

Expected: tests/build pass, whitespace is clean, no tracked audio/archive is found, and secret review contains no credential.

### Task 9: Prepare the publishable snapshot

- [ ] **Step 1: Review every pending path**

Classify every git status entry as pure-web source, test, open-source document/configuration, ignored local artifact or unrelated work. Do not stage unclear paths.

- [ ] **Step 2: Audit the exact staged candidate**

Confirm public/test.mp3, .env.local, dist, ZIP, logs and local work directories are absent from git diff --cached --name-only.

- [ ] **Step 3: Commit coherent change groups**

Use exact path staging. Separate pure-static migration, optional demo configuration, open-source documentation and GitHub automation where current boundaries permit. Never use git add -A without reviewing the candidate.

- [ ] **Step 4: Hand off external publishing**

Report the commands to create an empty GitHub repository, set origin, push master, enable private vulnerability reporting and enable Pages. Do not create or push the remote until JSPang explicitly authorizes that public external change.
