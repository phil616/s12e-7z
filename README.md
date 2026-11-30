# Web7z

**纯浏览器 7-Zip 压缩/加密归档与 Windows 自解压 EXE 生成器。**
文件选择、压缩、可选 AES-256 加密和 EXE 拼接全部在当前浏览器（Web Worker + WebAssembly）中完成；没有后端、上传、遥测、统计代码或第三方 CDN。界面基于 Vue 3 + Element Plus 企业级组件生态。

![Web7z 界面](docs/screenshot.png)

## 功能

- **四种核心工作流**：单文件压缩、目录压缩、单文件加密压缩、目录加密压缩；额外保留多文件压缩。
- 选择文件、选择文件夹、拖放文件/文件夹；保留目录相对路径。
- 支持中文文件名、空格、空文件、多级目录；路径会规范化为 Windows 安全形式。
- 7z 原生格式，LZMA2 压缩，等级 `0`（仅存储）/ `1`（快速）/ `5`（标准，默认）/ `9`（最大）。
- **密码可选**：
  - 不输入密码：只压缩、不加密，生成普通 7z/EXE，可直接开始；
  - 输入密码：使用 7z 原生 **AES-256**，默认开启文件头加密（`-mhe=on`），文件与目录名一并隐藏。
- 密码输入/确认、显示/隐藏、复制，以及基于 `crypto.getRandomValues()` 的 128 位 / 256 位随机密码。
- 输出标准 `.7z`，或 Windows 自解压 `.exe`：
  - 官方 7-Zip 26.06 `7z.sfx` 图形界面 SFX 模块；
  - 加密或未加密的 `.7z` 载荷；
  - 浏览器内 `Blob` 二进制拼接，不编译 EXE、不经过后端。
- 每次任务独立的 Web Worker；任务结束或取消立即终止，释放 WASM 实例。
- 真实阶段状态（初始化 / 准备 / 压缩加密 / 拼接），不伪造百分比；使用不确定进度条。
- 中文 / English 单页界面，Element Plus 深色企业风格，响应式布局。
- 静态构建产物，可部署到任意静态 HTTP 服务器。

## 工作原理

```text
用户文件 / 目录
      │  File API + WORKERFS（只读挂载，不复制到 MEMFS）
      ▼
独立 Web Worker ── 7z-wasm 1.2.0（7-Zip 24.09, WASM32）
      │  7zz a -t7z -m0=lzma2 -mx=5 [-mhe=on -p<password>]
      ▼
archive.7z（加密或普通，MEMFS）
      │
      ├── 直接以 Blob 下载 .7z
      │
      └── 官方 7z.sfx（214,016 B）+ archive.7z（Blob 拼接）
                ▼
          self-extracting archive.exe
```

SFX 文件的本质是 `[Windows PE / SFX 模块][7z 归档]`，等价于官方的 `copy /b 7z.sfx + archive.7z app.exe`。

官方 26.06 安装包提供的 `7z.sfx` 是 **32 位 x86 / PE32 / Windows GUI** 模块，在 64 位 Windows 上通过 WoW64 运行。官方 26.06 安装包中没有原生 x64 SFX 模块，因此本项目按“可获取且经过验证的官方模块”交付 x86 模块，而非自行编译或重新设计 SFX。该模块不依赖已安装的 7-Zip，运行在普通用户权限下，不写注册表、不落临时目录、不联网、不安装额外软件。

## 快速开始

要求：Node.js ≥ 20.19（开发时使用 24.19），pnpm 12.4.2。

```bash
pnpm install --frozen-lockfile
pnpm verify:assets          # 校验 7z-wasm 与 7z.sfx 的 SHA-256
pnpm dev                    # 开发服务器
pnpm build                  # 类型检查 + 生产构建，输出 dist/
pnpm preview --host 127.0.0.1
```

打开终端提示的地址。`dist/` 可以部署到任意静态站点根目录或子目录（Vite `base: './'`）。

`file://` 直接打开 `dist/index.html` 不可用：Web Worker、模块脚本和 `fetch` 需要 HTTP(S) 环境。请使用静态服务器、`pnpm preview`、Caddy 或 Nginx。

## 使用

1. 选择任务模式：
   - **单文件**：一个文件（可拖放）；
   - **多文件**：多个文件（额外能力）；
   - **目录**：一个文件夹，保留相对路径。
2. 密码是可选功能：留空则直接生成不加密归档；输入密码并确认后启用 7z 原生 AES-256，或使用 128/256 位随机密码。默认勾选“加密文件名”。
3. 选择输出格式：标准 7z 或 Windows EXE。
4. 输入输出文件名；扩展名自动追加。
5. 选择压缩等级。
6. 点击“开始生成”。处理期间可取消，取消会终止 Worker 并丢弃未完成归档。
7. 完成后下载；结果卡片显示文件名、大小、加密状态和 7z 载荷 SHA-256。

**Windows 收件人**：加密 EXE 双击后选择解压目录并输入密码；未加密 EXE 双击即可解压。错误密码不会解压出文件。EXE 未签名，可能触发 SmartScreen 或杀毒软件提示；不要通过关闭安全机制来绕过。详见 [人工 GUI 验收步骤](docs/MANUAL-GUI-TEST.md)。

## 输入大小限制与性能

默认单次任务总输入上限 **256 MiB**。在读取全部内容前先检查 `File.size` 总和；超过上限时禁用生成。

- 构建时配置：`VITE_MAX_TOTAL_SIZE_MB=128 pnpm build`
- 运行时覆盖（部署调优/测试）：`?maxSizeMb=128`
- 允许范围 1–1024 MiB。

本机实测（Windows 11，16 GB RAM，Chrome 158，随机不可压缩数据）：

| 输入 | 等级 | 生成耗时 | 结果 |
|---|---|---|---|
| 64 MiB | 5 | 约 24 s | 成功，归档 64.0 MiB |
| 128 MiB | 5 | 约 55 s | 成功，归档 128 MiB |
| 256 MiB | 1 | 约 27 s | 成功，归档 256 MiB |

限制来自 7z-wasm 的 32 位 WASM 构建（约 2 GiB 堆上限）以及浏览器内存。超过 256 MiB 的输入目前不受支持；大文件/OPFS 方案属于后续扩展，不在 MVP 内。低内存设备、移动设备和大归档请先实测。

## 安全摘要

- 文件、密码、密钥和归档只在本地浏览器内存中处理；没有 `fetch`/XHR 上传路径。E2E 测试断言所有网络请求均为同源 GET/HEAD。
- 加密模式使用 7-Zip 原生 **AES-256-CBC** 加密和 7-Zip 内置密钥派生，**不是 AES-GCM 等认证加密**。密码强度决定实际安全性，密码丢失无法恢复。
- 未输入密码时（`encrypt=false`）不提供机密性；生成器不会传入 `-p` 或 `-mhe`，界面会明确提示。
- WASM 内的随机数路径已核实：7-Zip `RandGen.cpp` → `/dev/urandom` → Emscripten `crypto.getRandomValues()`（浏览器）/`crypto.randomFillSync()`（Node）。同一密码两次归档的 IV/密文不同（7-Zip 编码器默认不生成 salt，见 SECURITY）。
- 运行时校验 WASM 与 SFX 资产的 SHA-256；构建时校验所有固定版本资源。
- 7z-wasm 基于 7-Zip **24.09**，仅用于**创建**归档。该版本在 ZIP/RAR/XZ/CAB 等**解压**路径存在已知 CVE；本项目没有暴露“解压任意用户提供归档”的功能。不要把本 WASM 构建改造成不受信任归档的解压器。详见 [SECURITY.md](SECURITY.md)。
- EXE 未签名；Windows SmartScreen/AV 提示是预期行为。

完整威胁模型、CVE 评估和密码学局限见 [SECURITY.md](SECURITY.md)。

## 已验证 / 未验证

**已在当前开发环境实际验证：**

- 7z-wasm 1.2.0 实际创建 LZMA2 + AES-256 + `-mhe=on` 归档，以及无密码普通归档；中文名、空文件、多级目录、单文件/多文件/目录。
- 官方 7-Zip 26.06 `7za.exe` 交叉验证：识别 `Type = 7z`、`7zAES`，正确密码解压后 SHA-256 与原始文件一致；错误密码拒绝；未加密归档无需密码。
- 生成 EXE 的 PE 头（x86/PE32/GUI）、`7z.sfx` 偏移、内嵌归档签名；加密与未加密 EXE 均在真实 Windows 上解压成功。
- Playwright（Chrome 158）E2E：四种工作流（单文件/目录 × 加密/不加密）、多文件、文件选择、拖放、删除/清空、WASM/Worker、7z 与 EXE 下载、连续任务、取消、大小限制、中文/空文件、网络无上传。
- Element Plus 2.14.9 企业组件生态：Card/Form/Table/Steps/Progress/Result/Descriptions/Dialog/Switch/Tag 等，按需引入。
- Caddy 2.8.4 静态服务：`application/wasm` MIME、CSP、缓存头；通过 Caddy 跑通 7z/EXE E2E。
- `pnpm install --frozen-lockfile`、`pnpm build`、`pnpm test`（55 个）、`pnpm test:e2e`（9 个）、`pnpm dev`。

**尚未验证（不要视为通过）：**

- **双击 EXE 后人工点击密码对话框的完整 GUI 流程**。自动化只能：用 `-p -y -o` 验证同一 SFX 的解密/解压；用 Windows UI Automation 确认存在 `Enter password` 窗口、密码输入框、Show password、OK/Cancel。请按 [人工步骤](docs/MANUAL-GUI-TEST.md) 在你的 Windows 机器上完成加密与未加密两种 EXE 的点击流程。
- Docker 镜像构建与运行（开发机未安装 Docker；Dockerfile/Caddyfile 已提供，Caddy 配置已用官方 Caddy 2.8.4 实际验证）。
- Firefox、Safari、macOS、Linux 桌面浏览器。
- 32 位 Windows 实机、ARM64 Windows、Windows 7/8。
- 256 MiB 在等级 9、低内存设备上的表现；256 MiB 等级 5 的端到端耗时。
- SmartScreen/杀毒软件的实际信誉提示行为。
- 可选的 x86/ARM64 原生 SFX 模块（官方 26.06 只提供 x86 GUI 模块）。

## 测试

```bash
pnpm test          # Vitest：55 个单元/集成测试（真实 7z-wasm、原生 7za 交叉验证、Windows SFX）
pnpm test:e2e      # Playwright：9 个浏览器端到端（四种模式、EXE、取消、限制等）
```

首次进行原生交叉验证可运行：

```bash
pnpm fetch:test-cli   # 下载官方 7-Zip 26.06 Extra，校验后提取 x64/7za.exe 到 .tools/
```

`pnpm test` 在没有原生 CLI 的环境会自动跳过交叉验证；Windows 之外会跳过真实 EXE 执行。

详细测试矩阵、实测数据和人工 GUI 步骤见 [TESTING.md](TESTING.md) 与 [docs/MANUAL-GUI-TEST.md](docs/MANUAL-GUI-TEST.md)。

## 部署

### 静态文件

```bash
pnpm build
# 将 dist/ 交给任意静态服务器
```

必须保证：

- `.wasm` 返回 `Content-Type: application/wasm`；
- 应用与 WASM/SFX 同源；
- 使用 HTTPS 或 localhost（Web Crypto `crypto.subtle` 需要安全上下文）；
- 不要把 `public/wasm/` 或 `public/sfx/` 改名为跨域 CDN；本项目的设计禁止第三方 CDN。

### Caddy

仓库提供 [Caddyfile](Caddyfile)：静态根 `/srv`、WASM MIME、CSP、安全响应头、缓存策略、SPA 回退。没有启用 COOP/COEP，因为本项目不使用 WASM 多线程。

```bash
caddy run --config Caddyfile --adapter caddyfile
```

### Docker

```bash
docker build -t web7z .
docker run --rm -p 8080:80 web7z
# http://127.0.0.1:8080
```

多阶段构建：Node 24 + pnpm 构建 `dist/`，运行阶段仅包含 Caddy 与静态资源。当前环境未安装 Docker，**镜像构建本身未实测**；Caddyfile 已用 Caddy 2.8.4 验证并可正常跑通 E2E。

## 目录结构

```text
.
├── src/
│   ├── components/          FilePicker / SettingsForm / TaskStatus（Element Plus）
│   ├── components.d.ts      按需组件类型声明（unplugin-vue-components 生成）
│   ├── workers/archive.worker.ts
│   ├── lib/                 archive, files, password, sfx, i18n, worker client, hashes
│   ├── App.vue
│   ├── main.ts
│   └── styles.css
├── public/
│   ├── sfx/7z.sfx           官方 26.06 GUI SFX（已提交，SHA-256 固定）
│   ├── wasm/                pnpm 安装后由 scripts/sync-assets.mjs 生成（gitignore）
│   └── favicon.svg
├── scripts/
│   ├── sync-assets.mjs      校验并复制 7z-wasm 资源
│   ├── verify-assets.mjs    只校验
│   ├── fetch-sfx.mjs        从官方安装包复现 7z.sfx
│   ├── fetch-test-cli.mjs   获取官方 7za.exe 用于交叉验证
│   └── cross-verify.mjs     独立交叉验证
├── tests/unit, tests/integration, tests/e2e, tests/shared
├── third_party/7z-wasm/     上游补丁与构建配方（LGPL 源码可获取性）
├── LICENSES/                第三方许可证全文
├── docs/                    截图、人工 GUI 验收、WASM 构建说明
├── assets.manifest.json     所有二进制资产的版本/hash/来源
├── DEPENDENCIES.md
├── SECURITY.md
├── THIRD_PARTY_NOTICES.md
├── TESTING.md
├── Dockerfile
├── Caddyfile
└── dist/                    构建输出（gitignore）
```

## 依赖与许可证

本项目自身前端代码采用 [MIT](LICENSE)。

它包含/分发 LGPL 许可的 7-Zip 组件（7z-wasm 的 JS/WASM 与官方 `7z.sfx`），并包含 7z-wasm 补丁与构建配方。界面使用 MIT 许可的 [Element Plus](https://element-plus.org/) 与 `@element-plus/icons-vue`，通过 `unplugin-vue-components` 按需引入。第三方声明、源码获取方式、修改说明和完整许可证见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)、[DEPENDENCIES.md](DEPENDENCIES.md) 与 [LICENSES/](LICENSES/)。

**不要把第三方组件重新声明为 MIT。**

## 常见问题

**Windows 提示“Windows 已保护你的电脑”/杀毒软件报警？**
EXE 未做 Authenticode 签名，这是预期行为。不要关闭系统防护来“解决”提示；在受控测试环境中按组织安全策略处理。产品不会尝试隐藏行为或绕过 SmartScreen。

**忘记密码怎么办？**
无法恢复。加密模式使用 7z AES-256，没有后门或恢复机制。

**不加密和加密有什么区别？**
不输入密码时，生成器不传 `-p`/`-mhe`，生成的 7z/EXE 可直接解压，任何人拿到文件都能查看内容；输入密码后使用 7z 原生 AES-256，需要密码，且默认隐藏文件名。密码输入框会明确提示“留空则不加密”。

**为什么不用 AES-GCM？**
需求要求复用 7z 原生加密格式与实现，不自行修改加密协议。7z 原生是 AES-256-CBC + 7-Zip KDF，缺少 AEAD 的完整性保证；这是格式限制，已在界面和 SECURITY.md 明确说明。

**空目录会归档吗？**
不会。浏览器目录选择 API 不返回空目录条目；MVP 明确不支持空目录。空文件会正常归档。

**同名文件？**
归档路径按 Windows 大小写不敏感规则去重，冲突时自动追加 ` (2)`、` (3)`。

**超过 256 MiB？**
MVP 不支持；可用 `VITE_MAX_TOTAL_SIZE_MB` 或 `?maxSizeMb=` 调整上限并自行承担内存风险。OPFS 大文件方案属于后续版本。

**为什么 EXE 是 32 位 SFX？**
官方 26.06 安装包只提供 x86 GUI `7z.sfx`；它能通过 WoW64 在 64 位 Windows 上运行。项目没有自行编译或设计 SFX 模块。

## English summary

Web7z is a static, browser-only tool that creates standard or AES-256 encrypted `.7z` archives and Windows self-extracting `.exe` files. It supports four explicit workflows — single file, folder, single file encrypted, folder encrypted — plus multi-file compression, with a Vue 3 + Element Plus enterprise UI. It uses the pinned `7z-wasm` 1.2.0 build (7-Zip 24.09) inside a dedicated Web Worker and concatenates the official 7-Zip 26.06 `7z.sfx` GUI stub with the archive using `Blob` — no backend, no uploads, no telemetry, no third-party CDN.

```bash
pnpm install --frozen-lockfile
pnpm dev        # development
pnpm build      # dist/
pnpm test       # unit + real WASM integration + native 7-Zip cross-check + Windows SFX
pnpm test:e2e   # Playwright browser tests
```

Security notes: 7z uses native AES-256-CBC (not AEAD); passwords cannot be recovered; the generated EXE is unsigned and may trigger SmartScreen. The WASM engine is used for archive **creation only** — it is not exposed as an extractor for untrusted archives. The SFX stub is 32-bit x86 and runs on both 32-bit and 64-bit Windows via WoW64. See [SECURITY.md](SECURITY.md), [DEPENDENCIES.md](DEPENDENCIES.md), and [TESTING.md](TESTING.md) for limitations and verified results.
