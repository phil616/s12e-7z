# 安全说明与威胁模型

本文档说明 Web7z 的安全边界、密码学局限、随机数验证、供应链措施和已知未验证项。**不要把本项目描述为“企业级”“军事级”或“绝对安全”。**

## 1. 漏洞报告

请在项目仓库提交 issue，包含：复现步骤、浏览器/OS 版本、是否涉及生成的归档/EXE、以及是否可公开。不要在公开 issue 中粘贴真实密码或敏感文件内容。

## 2. 设计与部署假设

- 应用是纯静态前端；所有文件、密码（仅加密模式）、密钥和归档只在当前页面/Worker 内存中处理。
- 应用与 `wasm/`、`sfx/` 资源必须**同源**并由可信静态服务器提供；不要使用第三方 CDN 或远程代理。
- 必须通过 **HTTPS 或 localhost** 访问：`crypto.subtle.digest` 只在安全上下文可用。非安全上下文会返回 `WEB_CRYPTO_UNAVAILABLE`，不会降级到不安全的哈希。
- 生产部署应使用 [Caddyfile](Caddyfile) 或等价配置：`Content-Type: application/wasm`、CSP、`X-Content-Type-Options: nosniff`、缓存策略。不要添加会破坏 Worker/动态 import 的限制。
- 本项目不使用 WASM 多线程、SharedArrayBuffer，因此**不需要** COOP/COEP；Caddy 配置也没有启用它们。
- 浏览器扩展、恶意宿主页面、被入侵的静态服务器、已被攻陷的操作系统不在防护范围内。

## 3. 本地处理与数据流

```text
File/Blob (浏览器内存)
   └─ postMessage → 独立 Web Worker
        └─ WORKERFS 只读挂载（不复制输入）→ 7z-wasm (WASM 线性内存)
             └─ 7z 归档（加密或普通，MEMFS）→ Blob
                  ├─ 主线程下载 .7z
                  └─ Worker 内与 7z.sfx 拼接 → Blob → 下载 .exe
```

- 没有后端、数据库、WebSocket、云存储、远程加密 API。
- 没有遥测、分析、第三方统计代码或第三方 CDN。
- 不把密码或文件写入 `localStorage`、`sessionStorage`、IndexedDB、Cookie、URL 或日志。
- 仅保存界面语言偏好到 `localStorage`（键 `web7z.locale`），与文件/密码无关。
- 下载使用临时 `Blob` URL；新建任务或卸载页面时 `URL.revokeObjectURL()`。
- 任务完成/失败/取消后终止 Worker；WASM 实例与密码随 Worker 释放，但见 §8 的内存说明。

## 4. 密码学事实（加密模式）

当界面关闭“加密压缩”时，7-Zip 参数中**不会出现** `-p` 或 `-mhe`；生成的是普通 7z/EXE，不提供机密性，任何拿到文件的人都能解压查看。此时不涉及密码、KDF、salt 或 IV。以下事实仅适用于加密模式。

| 项目 | 值 / 说明 |
|---|---|
| 加密算法 | **AES-256-CBC**（7-Zip 原生 7zAES 编码器） |
| 密钥长度 | 32 字节 (256 bit) |
| IV | 16 字节，每个加密流由 7-Zip 随机数生成器生成 |
| Salt | **7-Zip 24.09 的 7zAES 编码器默认 SaltSize = 0**：`CKeyInfo::ClearProps()` 初始化为 0，编码器的 `ResetSalt()` 在源码中被注释；本项目未传入自定义 salt。7z 格式本身支持最多 16 字节 salt。 |
| KDF | 7-Zip 原生迭代 SHA-256（默认 `NumCyclesPower = 19`，即 2^19 轮），基于 UTF-16LE 密码；不是 Argon2/scrypt 等内存硬 KDF，GPU/ASIC 相对友好。 |
| 文件头加密 | 默认 `-mhe=on`：文件与目录名也加密；关闭后任何人都能看到名称。 |
| 认证 | **无 AEAD、无认证标签、无 Encrypt-then-MAC**。CBC 只提供机密性；完整性依赖归档结构/CRC 与解密后解析。 |
| 密码恢复 | 无。密码丢失后无法解密。 |
| 侧信道 | 未做专门的常量时间/缓存侧信道评估；依赖 7-Zip 原生实现与浏览器/WASM 运行时。 |

**Salt 局限的影响**：同一密码在不同归档中会派生出相同密钥（IV 不同，所以密文不同）。这不会直接泄露明文，但移除了 per-archive salt 对预计算/彩虹表的阻碍，使弱密码更容易被离线暴力破解。**请使用长且高熵的密码；随机密码生成器默认提供 128/256 bit。**

**没有认证加密的后果**：攻击者无法在不知道密钥的情况下生成可解压的伪造归档，但可以尝试对 CBC 密文做位翻转，造成解压失败或受控损坏；不要仅凭“能解压”推断内容未被篡改。对来源不可信的归档，应在隔离环境中用最新官方 7-Zip 校验/扫描。

本项目**没有**自行实现 AES、SHA-256、KDF、LZMA2 或 7z 格式；全部调用 7-Zip 现有实现。界面与文档明确说明这是 7z 原生 AES-256，而不是 AES-GCM。

## 5. 随机数生成（RNG）验证

7z-wasm 是 POSIX/Emscripten 构建，7-Zip `CPP/7zip/Crypto/RandGen.cpp` 的非 Windows 分支执行：

1. 读取 `/dev/urandom` 32 字节；
2. 与 `pid`、`ppid`、时间等混合，经 SHA-256 拉伸；
3. `Generate()` 用 SHA-256 状态 ratchet 产生 IV（7-Zip 编码器默认不生成 salt）。

Emscripten 生成的 `7zz.es6.js` 将 `/dev/urandom` 映射为：

```js
FS.createDevice('/dev', 'urandom', randomByte)
// initRandomFill(): browser -> crypto.getRandomValues(view)
//                     Node    -> require('crypto').randomFillSync(view)
```

**已验证：**

- 在 Node 中 patch `crypto.randomFillSync` 计数，单次归档创建触发 **1 次 / 1,024 字节**读取；同密码两次归档的 IV/密文不同；原生 7-Zip 26.06 识别 `LZMA2:12 7zAES:19`。
- WASM/JS 哈希与 npm 1.2.0 tarball 一致。
- 代码路径中没有 `Math.random` 参与密码或加密随机数；本项目的随机密码只使用 `crypto.getRandomValues()`。

**注意：**

- 浏览器分支（`crypto.getRandomValues`）已在 Playwright/Chrome 中实际生成加密归档；Node 分支的 1,024 字节计数验证只证明同一 Emscripten 映射逻辑。
- 如果 `/dev/urandom` 不可用，7-Zip 会**静默**退化为仅基于 pid/时间的种子（1000 轮 SHA-256）。在正常浏览器中 Emscripten 总是提供 `/dev/urandom`；但不要 polyfill/替换 `crypto`，也不要在异常运行时中假定 RNG 一定安全。
- 不要用 `Math.random`、时间戳或用户输入作为密码/IV/salt。

## 6. 7-Zip 引擎的已知漏洞与使用范围

7z-wasm 1.2.0 固定上游 **7-Zip 24.09**（2024-11-29）。截至 2026-11-30，24.09 到 26.06 窗口内有 **18 个公开 CVE**（NVD/ZDI/GHSL/VulnCheck/7-Zip history 交叉核对）。

**关键结论（详见 [DEPENDENCIES.md](DEPENDENCIES.md) §5）：**

- **归档创建路径（本项目唯一用途）：0 个可达 CVE。** 7z 写入器、7zAES 编码器、LZMA2 编码器在该窗口没有已分配 CVE。
- **官方 26.06 SFX 解压我们自己的 7z：0 个可达 CVE。** SFX 只注册 7z/Split 处理器，且为最新。
- **如果把该 WASM 构建用于解压不受信任的 ZIP/RAR/XZ/CAB/NTFS/SquashFS 等：14+ 个 CVE 可达，包含 RCE 级。** 本项目**没有**提供该功能，也不应添加，除非升级 WASM 或做严格隔离。

代表性 CVE：CVE-2025-11001/11002（ZIP 符号链接 → RCE）、CVE-2025-53816/53817（RAR5/Compound）、CVE-2025-55188（符号链接）、CVE-2026-48095（NTFS）、CVE-2026-14266（XZ）、CVE-2026-125742（CAB/LZX）。它们都在解码器/GUI 路径，不在 7z 编码器。

**范围约束（重要）：** 本应用的 Worker 只执行 `7zz a`（创建），不执行 `x`/`t`（解压/测试）用户提供的归档。测试代码在 Node/Playwright 中调用 WASM 解压，只针对本应用生成的测试归档，不进入生产 UI。

## 7. Windows SFX 的安全属性

- 使用官方 7-Zip 26.06 `7z.sfx`（SHA-256 `73af…12d7`，214,016 B），与官方安装包内模块逐字节一致。
- **32 位 x86 / PE32 / GUI**，在 64 位 Windows 上通过 WoW64 运行；没有发现官方原生 x64 GUI SFX。
- **未签名**（无 Authenticode）。SmartScreen/杀毒软件提示是预期行为。**不要**通过关闭 Defender/杀毒、绕过 SmartScreen 或隐藏行为来“修复”兼容性。
- 不请求管理员权限（manifest 无 `requestedExecutionLevel`）；以当前用户运行。输出目录不可写时会失败。
- 按源码/二进制检查：不写注册表、不使用临时目录、不创建进程/ShellExecute、不联网；只写用户选择的输出目录及归档内的文件/目录。
- SFX 构建关闭了符号链接、硬链接、NTFS ADS、ACL 恢复和 Mark-of-the-Web 传播；不会执行归档中的文件，不会自动删除自身，不会安装软件。
- 路径处理：输出使用归档内相对路径；SFX 自身会中和 `.`/`..` 并修正 Windows 保留名。本项目在写入归档前也会规范化路径（见 §9）。
- 支持 `-y`、`-o<dir>`、`-p<pw>` 用于自动化验证；`-p` 值必须紧贴开关。加密归档无 `-p` 且文件头加密时会弹出密码对话框；未加密归档不会提示密码（见 [MANUAL-GUI-TEST](docs/MANUAL-GUI-TEST.md)）。
- 局限：x86、无签名、无自动更新（SFX 引擎固定在 26.06，需随上游升级）、内部 260 字符路径限制、输出目录默认在 EXE 所在目录。

## 8. 浏览器内存与密码生命周期

- 每次任务创建独立 Worker；任务完成、失败或取消后调用 `worker.terminate()`，释放 WASM 线性内存与 Worker 持有的数据。
- 加密模式下，密码通过 `postMessage` 传给 Worker；在 Worker 中以 `-p<password>` argv 传给 7-Zip。argv 只在 WASM 进程参数数组中存在，不写入日志。未加密模式不传递密码。
- 错误详情会经过脱敏：删除控制字符、把密码原文替换为 `***`、把 `-p...` 参数替换为 `-p***`。
- 密码保留在 Vue 组件状态中，直到用户点击“新建任务”、完成新任务或关闭页面；这样用户可以在生成后复制随机密码交给收件人。**不会**写入持久化存储。关闭“加密压缩”时立即清空密码字段。
- **不要声称 JavaScript 能可靠地对所有敏感内存做物理清零。** JS 字符串不可变、GC 时机不确定；`ArrayBuffer` 可以被覆盖，但副本/引擎内部缓冲不受控。7-Zip C++ 层有 `CKeyInfo::Wipe()`，但无法保证浏览器/OS 的所有副本（swap、崩溃转储、扩展）被清除。
- 大文件会同时占用：`File`/`Blob`、WASM 线性内存中的输出归档、拼接后的 EXE Blob。默认 256 MiB 上限是内存保护，不是安全边界。

## 9. 路径与文件名安全

- 浏览器提供的相对路径会经过 `sanitizeArchivePath()`：
  - 统一 `/`，去掉盘符与绝对根；
  - 拒绝 `..` 路径段（不静默改写）；
  - 替换 Windows 非法字符 `<>:"/\|?*` 与控制字符；
  - 去除结尾点/空格，转义 `CON`、`PRN`、`AUX`、`NUL`、`COM1-9`、`LPT1-9`；
  - 单段 ≤120 字符、归档路径 ≤240 字符，超长报错而不是截断成冲突路径；
  - Unicode NFC 规范化；大小写不敏感去重，冲突追加 ` (2)`。
- 输出文件名同样规范化，自动追加 `.7z`/`.exe`，不允许路径分隔符。
- 不使用用户输入拼接 shell 命令；7-Zip 参数始终以 JavaScript 数组传给 `callMain()`，无 shell 注入面。
- 7z 归档内路径由 7-Zip 写入；SFX 解压端另有 7-Zip 自身的路径清理。两层防护互不替代。

## 10. 供应链安全

- 所有 npm 依赖使用精确版本；提交 `pnpm-lock.yaml`。`7z-wasm@1.2.0` 的 tarball、JS、WASM 哈希记录在 [assets.manifest.json](assets.manifest.json)。
- `scripts/sync-assets.mjs` 在构建前校验 7z-wasm 版本与 JS/WASM/SFX SHA-256；不匹配则失败。
- 应用运行时在 Worker 中重新计算 WASM 与 SFX 的 SHA-256；不匹配则拒绝创建（`WASM_HASH_MISMATCH` / `SFX_HASH_MISMATCH`）。这能发现部署/缓存/镜像错配，但**不能**防止能同时篡改 JS 与哈希常量的服务器攻击者；最终信任根是 HTTPS 源与构建产物。
- SFX 只从 `7-zip.org`/官方 GitHub Releases 获取；`fetch-sfx.mjs` 先校验官方安装包 SHA-256 再解析。测试用 `7za.exe` 同样校验。
- 没有第三方 CDN、远程字体、远程脚本或动态加载的不可信资源。CSP 进一步限制为 `'self'`。
- 构建工具（Vite/TypeScript/Vitest/Playwright）与 Caddy 只用于构建/运行静态服务；见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 11. 部署检查清单

- [ ] HTTPS（或 localhost 测试）；HSTS 可选。
- [ ] `.wasm` → `Content-Type: application/wasm`，`nosniff`。
- [ ] `wasm/`、`sfx/` 与应用同源；不要跨域 CDN。
- [ ] CSP 至少允许 `script-src 'self' 'wasm-unsafe-eval'`、`worker-src 'self'`、`connect-src 'self'`；参考 [Caddyfile](Caddyfile)。
- [ ] 不要添加 COOP/COEP（除非未来启用多线程 WASM 并完整测试）。
- [ ] 静态资源缓存策略：`assets/*` 长缓存（文件名带 hash）；`wasm/*`、`sfx/*` 短缓存并可在升级后重验证。
- [ ] 不在页面中注入第三方脚本/统计；保持“本地处理”声明为真。
- [ ] 若修改 `maxSizeMb`，重新评估浏览器内存与低端设备。

## 12. 已知未验证 / 局限

- **双击 EXE 的密码 GUI 点击流程**未由自动化完成；只验证了对话框存在（UI Automation）与命令行等价解压。见 [人工步骤](docs/MANUAL-GUI-TEST.md)。
- **Docker 镜像**未在本环境构建（未安装 Docker）；Caddy 配置已用官方 Caddy 2.8.4 实际验证。
- Firefox/Safari、macOS/Linux 桌面、32 位 Windows、ARM64 Windows 未实测。
- 256 MiB 在等级 9/低内存设备上的表现未验证；64/128 MiB 等级 5、256 MiB 等级 1 已在本机实测生成成功。
- SmartScreen/AV 的实际提示与信誉未验证。
- SFX 的某些 Windows 行为（只读输出目录、UAC installer detection 等）来自源码/常识，未全部实测。
- 7-Zip 24.09 的 CVE 评估基于 2026-11-30 的公开数据；后续披露可能改变结论。升级 7z-wasm 时应重新评估。

## 13. 安全声明边界

本项目提供的是**本地文件打包与加密工具**，不是密码管理器、端到端通信系统、恶意软件扫描器或数据防泄漏产品。它不能防止：

- 已被入侵的浏览器、扩展、操作系统或静态服务器；
- 弱密码被离线暴力破解（尤其在没有 per-archive salt 的情况下）；
- 收件人机器上的恶意软件读取解压后的明文；
- 通过截图、剪贴板、进程内存转储等方式泄露密码；
- 7-Zip 格式/实现中尚未公开的缺陷。

请根据数据敏感度、密码强度、分发渠道和终端环境自行评估风险。
