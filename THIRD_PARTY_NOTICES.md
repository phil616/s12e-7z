# 第三方组件与许可证声明

本项目自身编写的前端代码采用 **MIT** 许可证（见 [LICENSE](LICENSE)）。
以下第三方组件保留其原始许可证；**不得**将第三方代码重新声明为 MIT。

许可证全文位于 [LICENSES/](LICENSES/)。

## 1. 7-Zip / 7z-wasm（WASM 压缩与加密引擎）

- 组件：`7z-wasm` npm 包 **1.2.0**，其分发的 `7zz.es6.js` 与 `7zz.wasm` 是 7-Zip **24.09** 的 Emscripten 构建。
- 上游：
  - <https://github.com/use-strict/7z-wasm>
  - <https://github.com/ip7z/7zip>
  - <https://www.7-zip.org/>
- 许可证：**GNU LGPL 2.1-or-later + unRAR license restriction**（针对 `7zz.*.js` / `7zz.wasm`）。
- 许可证文本：
  - [LICENSES/7z-wasm-LICENSE.txt](LICENSES/7z-wasm-LICENSE.txt)（npm 包内 7-Zip 许可证）
  - [LICENSES/7-Zip-License.txt](LICENSES/7-Zip-License.txt)（7-Zip 26.06 源码许可证）
  - [LICENSES/unRAR-License.txt](LICENSES/unRAR-License.txt)
  - [LICENSES/LGPL-2.1.txt](LICENSES/LGPL-2.1.txt)

### 1.1 unRAR 限制声明

`7zz.wasm` 包含由 unRAR 源码发展而来的 RAR/RAR5 解压代码。许可证要求：

> The decompression engine for RAR archives was developed using source code of unRAR program. All copyrights to original unRAR code are owned by Alexander Roshal.
>
> The unRAR sources cannot be used to re-create the RAR compression algorithm, which is proprietary. Distribution of modified unRAR sources in separate form or as a part of other software is permitted, provided that it is clearly stated in the documentation and source comments that the code may not be used to develop a RAR (WinRAR) compatible archiver.

本项目**不使用、不开发、不分发** RAR 压缩器；只使用 7z 写入/加密路径。若再分发本项目或修改后的 WASM，必须在文档和源码注释中保留上述声明。

### 1.2 LGPL 源码与修改获取方式

- 本项目对 7z-wasm 的**修改**：无。使用 npm 发布的 1.2.0 产物。
- 7z-wasm 对 7-Zip 的修改补丁：`7zz-emcc.patch`（Emscripten 构建适配）。
- 本项目附带该补丁与构建配方，便于接收者重建/替换库：
  - [third_party/7z-wasm/7zz-emcc.patch](third_party/7z-wasm/7zz-emcc.patch)
  - [third_party/7z-wasm/build-umd.env](third_party/7z-wasm/build-umd.env)
  - [third_party/7z-wasm/build-es6.env](third_party/7z-wasm/build-es6.env)
  - [third_party/7z-wasm/Dockerfile](third_party/7z-wasm/Dockerfile)
  - [third_party/7z-wasm/build](third_party/7z-wasm/build)
  - [third_party/7z-wasm/build_in_docker.sh](third_party/7z-wasm/build_in_docker.sh)
  - [docs/BUILDING-WASM.md](docs/BUILDING-WASM.md)
- 7-Zip 完整源码：<https://www.7-zip.org/download.html>（24.09 源码包）与 <https://github.com/ip7z/7zip>。
- 构建产物是可替换的独立 `.wasm`/`.js` 资源；应用通过 `locateFile`/动态 import 加载，接收者可自行重建并替换（需同步更新 [assets.manifest.json](assets.manifest.json) 中的哈希）。

## 2. 官方 7-Zip SFX 模块（`7z.sfx`）

- 来源：官方 7-Zip **26.06** 发布包 `7z2606-x64.exe` 内的 `7z.sfx`。
- 文件：`public/sfx/7z.sfx`，214,016 B，SHA-256 `73af2700392aa92bc9342ae63844dfeed157d8d68bd356326a9dbdb5e9e312d7`。
- 许可证：**7-Zip Extra 26.06 的 GNU LGPL**（`7z.sfx` 不含 unRAR 代码）。文本：
  - [LICENSES/7-Zip-Extra-License.txt](LICENSES/7-Zip-Extra-License.txt)
  - [LICENSES/7-Zip-Extra-README.txt](LICENSES/7-Zip-Extra-README.txt)
  - [LICENSES/LGPL-2.1.txt](LICENSES/LGPL-2.1.txt)
- 未修改二进制；没有 Authenticode 签名；官方明确允许第三方对 EXE/DLL 数字签名，但本项目不签名、不持有代码签名私钥。

根据 7-Zip Extra `readme.txt` 的 License FAQ，文档中声明：

1. **本软件使用了 7-Zip 程序的部分内容**（`7z.sfx` 自解压模块，以及 WASM 构建的 7z 格式/压缩/加密实现）。
2. **7-Zip 采用 GNU LGPL 许可证**。
3. **7-Zip 源码与更多信息见 <https://www.7-zip.org/>**。

7-Zip 源码：<https://www.7-zip.org/download.html>（26.06 源码包）与 <https://github.com/ip7z/7zip>。

## 3. 前端运行依赖

| 组件 | 版本 | 许可证 | 版权/链接 |
|---|---|---|---|
| Vue | 3.5.13 | MIT | <https://github.com/vuejs/core>；[LICENSES/Vue-LICENSE.txt](LICENSES/Vue-LICENSE.txt) |
| Element Plus | 2.14.9 | MIT | <https://github.com/element-plus/element-plus>；[LICENSES/ElementPlus-LICENSE.txt](LICENSES/ElementPlus-LICENSE.txt) |
| @element-plus/icons-vue | 2.3.2 | MIT | <https://github.com/element-plus/element-plus-icons>；[LICENSES/ElementPlusIcons-LICENSE.txt](LICENSES/ElementPlusIcons-LICENSE.txt) |
| 7z-wasm | 1.2.0 | 见 §1 | <https://github.com/use-strict/7z-wasm> |

Element Plus 的运行时组件会被按需打包进 `dist/assets/*.js` 与 `dist/assets/*.css`；保留其 MIT 版权与许可声明。Vue 的 MIT 文本已附；Vue 运行时同样被打包。

## 4. 构建/测试/部署工具（不进入浏览器运行时，除 Caddy 外）

| 组件 | 版本 | 许可证 | 用途 |
|---|---|---|---|
| Vite | 6.0.7 | MIT | 构建/开发服务器 |
| @vitejs/plugin-vue | 5.2.1 | MIT | Vue SFC 编译 |
| TypeScript | 5.7.2 | Apache-2.0 | 类型检查 |
| vue-tsc | 2.2.0 | MIT | Vue 类型检查 |
| Vitest | 2.1.8 | MIT | 测试 |
| Playwright | 1.49.1 | Apache-2.0 | 浏览器 E2E |
| unplugin-vue-components | 32.1.0 | MIT | Element Plus 按需引入（构建期） |
| Caddy | 2.8.4（Docker 运行镜像） | Apache-2.0 | 静态托管；见 [LICENSES/Apache-2.0.txt](LICENSES/Apache-2.0.txt) |
| Node.js / pnpm | 构建环境 | MIT / 各自许可证 | 仅构建，不随前端分发 |

这些开发工具不包含在 `dist/` 中（Caddy 仅在 Docker 运行镜像中）。它们的许可证全文可通过上述项目获取；Apache-2.0 全文已附于 [LICENSES/Apache-2.0.txt](LICENSES/Apache-2.0.txt)。

## 5. 来源与完整性

所有第三方二进制资产的版本、来源 URL、SHA-256、构建/提取方式记录在 [assets.manifest.json](assets.manifest.json) 与 [DEPENDENCIES.md](DEPENDENCIES.md)。构建脚本会在使用前校验；应用运行时再次校验 WASM/SFX 哈希。

## 6. 免责声明

第三方组件按各自许可证“按原样”提供，不附带任何明示或暗示担保。本项目不声称拥有第三方代码的版权，也不对第三方组件的安全性、适用性作超出其许可证的保证。
