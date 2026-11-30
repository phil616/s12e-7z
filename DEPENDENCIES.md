# 依赖与选型说明

研究/验证日期：2026-11-30（Asia/Shanghai）。所有版本均固定；`pnpm-lock.yaml` 已提交。

## 1. 最终选型

| 组件 | 固定版本 | 用途 | 许可证 | 分发方式 |
|---|---|---|---|---|
| **7z-wasm**（npm） | **1.2.0**（上游 7-Zip **24.09**） | 浏览器内创建 7z / LZMA2 / AES-256 | LGPL-2.1+ **含 unRAR 限制** | `dependencies`；构建时由脚本复制到 `public/wasm/` |
| **官方 7-Zip SFX** | **26.06**（`7z.sfx`） | Windows GUI 自解压模块 | 7-Zip Extra：**LGPL-2.1+**（无 unRAR 条款） | `public/sfx/7z.sfx`（二进制提交） |
| Vue | 3.5.13 | UI | MIT | `dependencies` |
| Element Plus | 2.14.9 | 企业级组件库 | MIT | `dependencies` |
| @element-plus/icons-vue | 2.3.2 | 图标 | MIT | `dependencies` |
| unplugin-vue-components | 32.1.0 | Element Plus 按需引入 | MIT | devDependency |
| Vite | 6.0.7 | 构建/开发/预览 | MIT | devDependency |
| TypeScript | 5.7.2 | 类型检查 | Apache-2.0 | devDependency |
| Vitest | 2.1.8 | 单元/集成测试 | MIT | devDependency |
| Playwright | 1.49.1 | 浏览器 E2E | Apache-2.0 | devDependency |
| Caddy | 2.8.4（Docker 运行阶段） | 静态托管 | Apache-2.0 | 运行镜像 |

没有后端、数据库、远程加密 API、第三方 CDN 或遥测 SDK。

## 2. 7z-wasm 1.2.0

- 仓库：<https://github.com/use-strict/7z-wasm>
- npm：<https://www.npmjs.com/package/7z-wasm>
- 版本/时间：1.2.0，发布于 2025-06-23；上游 7-Zip **24.09**（2024-11-29）。
- npm tarball：<https://registry.npmjs.org/7z-wasm/-/7z-wasm-1.2.0.tgz>
  - SHA-256 `add07182a789aec966837acb4d75bf97ca8d322f046016d4abc1f4153746e997`
- 产物：
  - `7zz.es6.js` SHA-256 `f2010cb8d734cac7290a2b27278b30f2bbcd0d354f900173b4cad6b7d46a767a`
  - `7zz.wasm` SHA-256 `e16c6997e2eaa89575c0dd1f305074be629c3f4d87246244d37fd19debc8a285`
- 运行时 API：`FS`（MEMFS）、`WORKERFS`、`NODEFS`、`callMain()`；Emscripten 模块化构建，`noInitialRun`。
- 32 位 wasm32/ILP32 构建，堆上限约 **2 GiB**（构建产物中 `getHeapMax() => 2147483648`）。
- 压缩/加密能力：完整 `7zz` 格式集；`-m0=lzma2`、`-mx=0/1/5/9`、`-mhe=on`、`-p...` 均可用。`7zz.wasm` 内包含 Rar5 等解压代码，故 unRAR 限制真实适用。
- 已知限制/上游 issue：
  - issue #10：>2 GiB 不可行；维护者明确不期望浏览器端大归档。
  - issue #34：`callMain`/`stackAlloc` 泄漏，标记 won't fix。**因此每次任务必须新建 Worker 并终止**（本项目已这样做）。
  - issue #2（已关闭）：无 TTY 时不能用交互式 `-p`；必须传 `-p<password> -y`。
- 浏览器/Worker：ESM/UMD 均可用；`WORKERFS` 只在 Worker 中可用，且只读。本项目在 Worker 内以 `WORKERFS({ blobs: [{name, data: File}] })` 挂载，保留相对路径，避免把输入复制进 MEMFS。
- 维护状态：164★、7 个 open issue；1.2.0 仍是 npm 最新（截至 2026-11-30）。没有 GHSA/安全公告直接针对 7z-wasm 包本身。

### 为什么固定 24.09 而不直接升级 26.06

7z-wasm 1.2.0 是现成、可重复安装、经过本项目实测的浏览器构建。自建 26.06 WASM 需要 Emscripten 工具链与额外验证（见 [docs/BUILDING-WASM.md](docs/BUILDING-WASM.md)），且 7z-wasm 的补丁只针对其 `Alone2` 构建。24.09 在**归档创建路径**没有已知 CVE（见 §5）；SFX 解压端使用最新 26.06。升级仍是推荐的后续工作。

## 3. Element Plus 前端生态

- **Element Plus 2.14.9**（MIT）：Card、Form、Input、Select、Radio、Switch、Table、Steps、Progress、Result、Descriptions、Dialog、Alert、Tag、Tooltip、Collapse 等企业级组件。
- **@element-plus/icons-vue 2.3.2**（MIT）：仅导入使用的图标，Vite tree-shaking。
- **unplugin-vue-components 32.1.0**（MIT）：`ElementPlusResolver({ importStyle: 'css' })` 按需引入组件与 CSS；生成的 `src/components.d.ts` 已提交，保证干净 checkout 的 `vue-tsc` 可类型检查。
- 主题：Element Plus 官方 dark CSS variables + Web7z 自定义品牌色/卡片/布局覆盖；不引入远程字体或 CDN。
- 构建体积（本机 `pnpm build`，gzip）：JS 约 **171 KiB**，CSS 约 **23 KiB**；未全局注册整库。
- 除 Element Plus 外未引入 Pinia/VueUse/额外 UI 模板库：单页面状态简单，避免与核心需求无关的依赖；现代组合式 API + Element Plus 已覆盖。

## 4. 官方 7-Zip 26.06 SFX

- 官方发布：<https://github.com/ip7z/7zip/releases/tag/26.06>（2026-11-06）
- 安装包：`7z2606-x64.exe`
  - URL：<https://github.com/ip7z/7zip/releases/download/26.06/7z2606-x64.exe>
  - SHA-256 `9b697f65ecc2d9b0152f5ee96d72dde522a7827690349d9307935dacf40f42ec`（GitHub Release API 公布，已本地复核）
- 提取出的 `7z.sfx`：
  - 214,016 B，SHA-256 `73af2700392aa92bc9342ae63844dfeed157d8d68bd356326a9dbdb5e9e312d7`
  - 与官方安装包内 `7z.sfx` 成员逐字节一致（另用官方 7-Zip 26.06 `7za.exe` 交叉确认）。
  - PE32 / Machine `0x014C`（i386）/ Subsystem 2（Windows GUI）；**不是**安装器专用的 `7zS.sfx`，未使用 `-DZ7_NO_CRYPTO`，可提示密码并解密 7zAES。
  - 未签名（无 Authenticode）；无注册表/临时目录/进程创建/ShellExecute 逻辑；SFX 构建关闭了链接、ADS、MOTW 传播；只注册 7z + Split 处理器。
  - 支持 `-y`、`-o<dir>`、`-p<pw>`；`-p` 值必须紧跟开关，不能有空格。
- 来源/复现：`pnpm fetch:sfx` 会下载官方安装包、校验 SHA-256、用固定 7z-wasm 提取并再次校验输出；`assets.manifest.json` 记录全部字段。
- 许可证：7-Zip Extra 26.06 的 `License.txt` 为 **GNU LGPL**（`7z.sfx` 不含 unRAR 代码）。二进制再分发需保留相关许可信息；`readme.txt` 的 License FAQ 要求文档声明 (1) 使用了 7-Zip 的部分、(2) 7-Zip 采用 GNU LGPL、(3) 给出 <https://www.7-zip.org/> 源码链接。见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

**架构说明**：官方 26.06 x64 安装包里提供的 GUI SFX 仍是 x86；它通过 WoW64 在 64 位 Windows 上运行。没有发现官方发布的原生 x64 GUI `7z.sfx`。本项目按任务要求优先“可获取且经过验证的官方模块”，不自行编译/重设计 SFX。

## 5. 评估后未采用的项目

### un7z-opfs 1.0.2

- 仓库：<https://github.com/caiiiycuk/un7z-opfs>；HEAD `56666d0`（2026-08-04），3★，issues disabled。
- 上游 7-Zip **26.02**，Emscripten 6.0.5，OPFS + Asyncify（无 pthreads/COOP/COEP）。
- **只支持解压**：唯一 API 是 `extractToOpfs()`；worker 只运行 `l -slt` 与 `x`，没有 `a`/`u`。其 OPFS FS 后端的 `lookup()` 永远抛 `ENOENT`、`readdir()` 返回 `[]`，无法看到既有文件，也就无法把输入喂给压缩命令。
- 结论：不能作为 MVP 的压缩/加密引擎；作为未来 OPFS 大文件方案参考保留。其 CMake 26.02 构建配方可作为升级 7-Zip WASM 的起点（26.06 未验证）。

### 7zip.js

- 仓库：<https://github.com/sonictruth/7zip.js>
- 最后推送 2016-01-19，p7zip 15.09 beta（2015-10-16），**没有 LICENSE**，无 package.json；构建使用 `-s NO_BROWSER=1` + NODEFS/`process.argv`，是 Node CLI 而非浏览器应用。
- 结论：不采用。虽然历史上有 AES-256 能力，但没有再分发许可且完全过时。

### 其他

- `7z-wasm` 的 UMD/ESM 均评估过；选择 ESM 产物 + `WORKERFS` + Worker-per-task。
- 没有引入 `vue-i18n`、UI 组件库、状态管理库或前端加密库：界面与 i18n 需求简单，避免无关依赖。

## 6. 安全漏洞评估（7-Zip 24.09 → 26.06）

在 24.09 到 26.06 的窗口内，公开数据库中共有 **18 个 CVE** 与本产品相关（NVD keyword/CPE、GitHub advisories、7-Zip history 交叉核对）。完整表见内部研究记录；关键项：

| CVE | 组件 | 影响路径 | 对本项目 |
|---|---|---|---|
| CVE-2025-11001 / 11002 | ZIP 符号链接处理 | 解压恶意 ZIP → 目录穿越/RCE | **创建路径不可达**；SFX 不含 ZIP |
| CVE-2025-53816 / 53817 | RAR5 / Compound 解压 | 解压恶意归档 | 同上；SFX 不含这些处理器 |
| CVE-2025-55188 | 符号链接处理 | 解压含链接归档 | SFX 编译时禁用链接；本项目不归档链接 |
| CVE-2026-48095 | NTFS 解压 | 堆溢出 | 不在创建路径 |
| CVE-2026-14266 | XZ 解压 | 堆溢出 RCE | 不在创建路径 |
| CVE-2026-125742 | CAB/LZX 解压 | 堆越界写 RCE | 不在创建路径；SFX 不含 CAB |
| CVE-2026-58052 | RAR5 MOTW | Windows 解压特性 | WASM 无 NTFS 流；SFX 关闭 MOTW |

结论：

- **（a）用 24.09 创建 AES-256 7z（受信任本地输入）**：0 个可达 CVE。所有条目都位于解码器或 GUI 路径；7z 写入器、7zAES 编码器、LZMA2 编码器在该窗口没有 CVE。
- **（b）官方 26.06 SFX 解压我们自己的归档**：0 个可达 CVE；SFX 只含 7z/Split 处理器，且为最新版本。
- **（c）如果把这个 WASM 构建用于解压不受信任归档**：14+ 个解码器 CVE 可达（含 RCE 级）。**本项目不提供该功能**；任何后续“解压”功能必须升级 WASM 或严格隔离。

7z-wasm 上游 24.09 已包含 CVE-2024-11477、CVE-2024-11612、CVE-2025-0411 的修复。

参考：<https://www.7-zip.org/history.txt>、<https://nvd.nist.gov/>、ZDI/GHSL/VulnCheck 公告（逐 CVE 链接见研究记录与 [SECURITY.md](SECURITY.md)）。

## 7. 供应链与可复现性

- `package.json` 所有依赖使用**精确版本**（无 `^`/`~`）；`pnpm-lock.yaml` 与 `pnpm-workspace.yaml` 已提交。
- `scripts/sync-assets.mjs` 在每次 `dev`/`build` 前：
  - 检查 `node_modules/7z-wasm` 版本等于 1.2.0；
  - 校验 `7zz.es6.js` / `7zz.wasm` 的 SHA-256；
  - 校验 `public/sfx/7z.sfx` 的 SHA-256 与大小；
  - 只有全部通过才复制到 `public/wasm/`。
- 应用运行时在 Worker 中重新计算 WASM 与 SFX 的 SHA-256，不匹配则拒绝生成（防止 CDN/缓存/部署错配）。7z-wasm JS 的完整性由构建期校验与 lockfile 保证。
- `scripts/fetch-sfx.mjs`：从官方 URL 获取安装包，校验官方 SHA-256 后才解析；输出再校验。
- `scripts/fetch-test-cli.mjs`：获取官方 26.06 Extra 包，校验 SHA-256，提取 `x64/7za.exe`，再校验其哈希；用于交叉验证，不进入 `dist/`。
- 没有从未经验证的第三方站点下载 EXE/SFX；只使用 `7-zip.org` / 官方 GitHub Releases / npm registry。
- 所有资源本地托管；`dist/` 中 `public/wasm` 与 `public/sfx` 均为同源文件。

固定 hash 汇总见 [assets.manifest.json](assets.manifest.json)。

## 8. 浏览器兼容性

- 已在 Windows 11 + Chrome/Edge 158（Chromium）实测。
- 依赖：ES2022、模块 Worker、`File`/`Blob`、`FileReaderSync`（WORKERFS 内部）、Web Crypto（`getRandomValues` + `subtle.digest`）、动态 `import()`。
- 需要 **HTTPS 或 localhost**：`crypto.subtle` 在非安全上下文不可用；应用会给出 `WEB_CRYPTO_UNAVAILABLE` 错误。
- Firefox/Safari 未实测。Safari 对 `FileReaderSync`/模块 Worker/`?url` 静态资源的支持可能不同；在声明支持前应补 E2E。
- 不使用 SharedArrayBuffer/多线程 WASM，因此不需要 COOP/COEP 响应头。

## 9. 许可证义务摘要

- **7z-wasm JS/WASM**：LGPL-2.1-or-later + unRAR 限制。分发时必须：
  - 附带 LGPL 与 unRAR 文本；
  - 提供对应源码与修改（本项目附带 7z-wasm 的 `7zz-emcc.patch`、构建配方和上游链接）；
  - 允许用户替换/重链接修改后的库；
  - 明确说明含 unRAR 代码，且该代码不得用于开发 RAR 兼容压缩器。
- **7z.sfx**：7-Zip Extra 的 LGPL。附带 Extra `License.txt`；文档中声明使用了 7-Zip、采用 GNU LGPL，并链接 <https://www.7-zip.org/>。允许第三方签名，但本项目不签名。
- **本项目代码**：MIT（[LICENSE](LICENSE)）。不得把第三方组件重新声明为 MIT。
- 完整声明与许可证全文见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) 与 [LICENSES/](LICENSES/)。
