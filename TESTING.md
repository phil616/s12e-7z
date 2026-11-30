# 测试与验证报告

测试日期：2026-11-30（Asia/Shanghai）。本文件记录**实际执行**的测试、结果和未验证项；未执行的项目不会写成“通过”。

## 1. 环境

| 项目 | 值 |
|---|---|
| OS | Windows 11（x64） |
| CPU / RAM | 16 GB RAM，x64 |
| Node.js | 24.19.0 |
| pnpm | 12.4.2 |
| 浏览器（E2E） | Google Chrome 158.0.8127.37（headless），系统 Edge 158.0.4370.45 可用 |
| UI | Vue 3.5.13 + Element Plus 2.14.9（按需引入） |
| 原生 7-Zip CLI | 官方 26.06 `x64/7za.exe`（SHA-256 `dd3757…4ffa`） |
| Caddy | 官方 2.8.4 Windows amd64 |
| 7z-wasm | 1.2.0（7-Zip 24.09） |
| SFX | 官方 26.06 `7z.sfx`（SHA-256 `73af…12d7`） |

## 2. 命令与结果

```bash
pnpm install --frozen-lockfile   # 通过（esbuild 构建脚本经 pnpm allowBuilds 批准）
pnpm verify:assets               # 通过：7z-wasm JS/WASM + 7z.sfx 哈希
pnpm typecheck                   # 通过（vue-tsc）
pnpm build                       # 通过，dist/ 生成
pnpm test                        # 通过：9 个测试文件 / 55 个测试
pnpm test:e2e                    # 通过：9 个 Playwright 测试
pnpm dev                         # 通过：开发服务器 + 7z/EXE E2E
pnpm cross-verify                # 通过：原生 7-Zip 26.06 交叉验证
```

Vitest 输出（摘要）：

```text
Test Files  9 passed (9)
Tests       55 passed (55)
```

Playwright 输出（摘要）：

```text
Running 9 tests using 1 worker
9 passed
```

## 3. 自动化测试矩阵

### 3.1 单元测试（`tests/unit/`）

| 文件 | 覆盖 |
|---|---|
| `archive.test.ts` | 7z 参数（LZMA2、等级 0/1/5/9、`-mhe`、密码单参数、无加密省略 `-p`/`-mhe`）、文件名规范化、7z magic |
| `files.test.ts` | 路径穿越拒绝、Windows 非法字符/保留名、Unicode NFC、长路径、大小写不敏感去重、目录结构、单/多/目录模式来源校验 |
| `password.test.ts` | 128/256 位长度与 Base64URL 字符集、随机性、拒绝非法位数、源码无 `Math.random` |
| `config.test.ts` | 默认 256 MiB、构建时/查询参数覆盖、1–1024 钳制 |
| `sfx.test.ts` | 官方 SFX 的 PE32/i386/GUI 头、拼接偏移、非 PE 拒绝 |
| `assets.test.ts` | manifest 与 node_modules/public 文件哈希一致、子路径 URL 解析 |
| `i18n.test.ts` | 中英 key 完全一致、错误码覆盖、不宣称 AEAD/绝对安全 |
| `format.test.ts` | 字节/时长格式化 |

### 3.2 集成测试（`tests/integration/sevenzip.test.ts`）

| 测试 | 结果 |
|---|---|
| 真实 7z-wasm 创建 LZMA2 + AES-256 + `-mhe=on` 归档（多文件、目录、中文、空文件、2 MiB 随机数据） | 通过 |
| 用 7z-wasm 解压并逐文件 SHA-256 对比 | 通过 |
| 错误密码测试模式被拒绝 | 通过 |
| 无密码普通归档：创建、列表（无 `7zAES`）、解压、逐文件哈希 | 通过 |
| `l -slt` 显示 `Type = 7z`、`LZMA2`、`7zAES`、`Encrypted = +` | 通过 |
| 等级 0 使用 `Method = Copy` | 通过 |
| 等级 1 与 9：创建、解压、逐文件哈希 | 通过 |
| `-mhe=off` 可正常解压 | 通过 |
| **官方 7-Zip 26.06 CLI 交叉验证**：列表/解压/哈希/错误密码/无密码列表失败 | 通过 |
| `-mhe=off` 时无密码列出文件名 | 通过 |
| **Windows SFX**：`7z.sfx + 归档` → `bundle.exe`，PE/偏移检查；真实进程 `-y -p -o` 解压、逐文件哈希 | 通过 |
| **Windows SFX 错误密码**：`-y` 下非零退出、输出目录为空 | 通过（本机） |
| **未加密 SFX**：无 `-p` 运行、逐文件哈希 | 通过（本机） |

`pnpm test` 在缺少原生 CLI 时自动跳过交叉验证组；非 Windows 平台跳过真实 EXE 执行组。运行 `pnpm fetch:test-cli` 可获取官方 26.06 `7za.exe`。

### 3.3 浏览器 E2E（`tests/e2e/`）

| 测试 | 结果 |
|---|---|
| 页面加载、中英切换、安全说明 Dialog、无 console/page error | 通过 |
| **四种工作流**：单文件/目录 × 密码留空（不加密）/输入密码（加密），生成、下载、用 WASM 解压、逐文件 SHA-256 | 通过 |
| 不输入密码时“开始生成”可直接使用，生成普通归档 | 通过 |
| 多文件加密 7z 生成 + 浏览器下载 + 解密 | 通过 |
| 文件选择（含中文名、空格、空文件、随机数据） | 通过 |
| 连续两次任务（每次新 Worker） | 通过 |
| 网络断言：仅同源 GET/HEAD，无 POST/PUT，请求体不含密码 | 通过 |
| Windows EXE 生成 + 下载 + PE/7z 偏移验证 + 真实 Windows 解压 + 哈希 | 通过 |
| SFX 错误密码被拒绝 | 通过 |
| 目录选择：多级目录、中文目录/文件、相对路径、空文件 | 通过 |
| 单/多/目录模式切换清空列表、拖放、删除、清空 | 通过 |
| 两次密码不一致：提示 + 禁用开始 | 通过 |
| 大小限制（`?maxSizeMb=1` + 2 MiB 文件）：警告 + 禁用开始 | 通过 |
| 128/256 位随机密码 UI、显示/隐藏 | 通过 |
| 运行中取消：状态“已取消”、无结果/下载、Worker 终止（UI 侧） | 通过 |
| 通过 Caddy 2.8.4 + CSP + `application/wasm` 跑通完整 9 项 E2E | 通过 |
| 通过 Vite dev server 跑通 smoke、四种模式、EXE E2E | 通过 |

### 3.4 原生交叉验证输出（节选）

```text
Cross-verification passed with: .tools\7za.exe
Archive: 318 bytes
Type = 7z
Method = LZMA2:12 7zAES
Encrypted = +
```

原生 CLI 解压后每个文件的 SHA-256 与原始文件一致；错误密码退出非零；`-mhe=on` 时无密码列表失败。

## 4. 大文件实测

使用 Playwright 在 Chrome 中生成不可压缩随机数据，记录“点击开始 → 生成完成”的墙钟时间：

| 输入 | 等级 | 耗时 | 结果 | 备注 |
|---|---|---|---|---|
| 64 MiB | 5 | 23.8 s | 成功，归档 64.0 MiB | 随机数据 |
| 128 MiB | 5 | 55.3 s | 成功，归档 128 MiB | 随机数据 |
| 256 MiB | 1 | 26.8 s | 成功，归档 256 MiB | JS heap 约 272 MB；WORKERFS 不复制输入 |

结论：默认 256 MiB 上限在本机桌面 Chrome 上可生成成功（等级 1）；等级 5 的 256 MiB 随机数据预计约 2 分钟，未做完整端到端。低内存/移动设备可能更低。该上限是保护值，不是性能承诺。

## 5. 人工 GUI 验收（尚未由自动化完成）

自动化**没有**点击 Windows 密码对话框。已验证：

- Windows UI Automation 在运行生成的 EXE 后枚举到窗口 `Enter password`、密码输入框（`IsPassword=True`）、`Show password`、`OK`、`Cancel`，以及 `% Extracting` 进度窗口。
- 加密 EXE 通过 `-y -p<password> -o<dir>` 真实解压成功；错误密码 `-y` 下非零退出且不写文件。
- 未加密 EXE 通过 `-y -o<dir>`（不带 `-p`）真实解压成功。

请按 [docs/MANUAL-GUI-TEST.md](docs/MANUAL-GUI-TEST.md) 在真实 Windows 上完成双击、输入密码、选择目录的点击流程，并记录结果。该项在验收表中标记为 **待人工验证**，不是“通过”。

## 6. 未验证 / 已知缺口

- GUI 密码对话框点击流程（见上）。
- Docker 镜像构建/运行：开发机未安装 Docker；Dockerfile 与 Caddyfile 已提供，Caddyfile 已用官方 Caddy 2.8.4 验证并跑通 E2E。
- Firefox/Safari、macOS/Linux 浏览器。
- 32 位 Windows 实机、ARM64 Windows、Windows 7/8。
- 256 MiB 等级 9、低内存设备、移动端。
- SmartScreen/杀毒软件实际提示与信誉。
- 可选的原生 x64/x86/ARM64 SFX 模块（官方 26.06 只有 x86 GUI 模块）。
- 7z-wasm 升级到 26.06（见 [BUILDING-WASM](docs/BUILDING-WASM.md)）。

## 7. 复现实验

```bash
pnpm install --frozen-lockfile
pnpm fetch:test-cli        # 可选：官方 7za.exe 交叉验证
pnpm test
pnpm exec playwright install chromium   # 若不用系统 Chrome
pnpm test:e2e
```

在 CI/无系统 Chrome 的环境：

```bash
pnpm exec playwright install chromium
PW_CHANNEL=bundled pnpm test:e2e
```

Caddy 验证（可选）：

```bash
caddy validate --config Caddyfile --adapter caddyfile
# Docker 可用时：
docker build -t web7z .
docker run --rm -p 8080:80 web7z
```

## 8. 安全测试说明

- E2E 网络断言只覆盖浏览器发出的请求；生产部署仍应通过 CSP/网络策略阻止外联。
- “无上传”由代码审查 + 请求断言共同支持，不是对浏览器扩展/宿主页面的保证。
- 资产哈希校验只防部署/缓存错配；能同时篡改 JS 与哈希常量的服务器不受此保护。
- 没有做模糊测试、侧信道测试或第三方渗透测试。
