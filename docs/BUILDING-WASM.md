# 7-Zip WASM 构建与升级说明

本项目默认**不构建 WASM**：使用 npm `7z-wasm@1.2.0` 的预编译产物，并按 SHA-256 固定。该产物是 7-Zip **24.09** 的 Emscripten 构建（`-s MODULARIZE=1`，导出 `FS`、`WORKERFS`、`NODEFS`、`callMain`）。完整源码/补丁见 [third_party/7z-wasm](../third_party/7z-wasm)。

## 1. 为什么用预编译

- 上游 1.2.0 已提供可用的浏览器构建，避免从零移植 7-Zip。
- 构建需要 Docker、Emscripten 4.0.10、7-Zip 24.09 源码，以及上游补丁；在 MVP 中重复构建不会改变运行行为。
- `pnpm-lock.yaml` + `assets.manifest.json` + `scripts/sync-assets.mjs` 提供了可重复获取与完整性校验。

## 2. 复现 7z-wasm 1.2.0（精确版本）

```bash
git clone --depth 1 --branch v1.2.0 https://github.com/use-strict/7z-wasm.git
cd 7z-wasm
./build            # 需要 Docker；Windows 可用 build.cmd
```

上游 `build` 会：

1. 用 `Dockerfile` 构建 Ubuntu 20.04 + emsdk 4.0.10 + p7zip；
2. 下载 `https://www.7-zip.org/a/7z2409-src.7z` 并解压到 `/7z-src`；
3. 应用 `7zz-emcc.patch`（跳过 `-Werror`、适配 `System.cpp`/`SystemInfo.cpp`、加入 `Alone2/makefile.emcc`、`pre.js`、`post.js`）；
4. 在 `CPP/7zip/Bundles/Alone2` 中 `emmake make -f makefile.emcc`；
5. 以 `build-umd.env` / `build-es6.env` 分别产出 UMD 与 ES6 模块。

本项目使用 ES6 产物（`7zz.es6.js`），在 Worker 中动态 import。

重建后校验：

```bash
sha256sum 7zz.es6.js 7zz.wasm
```

应匹配（同一工具链通常可重复）：

```text
7zz.es6.js  f2010cb8d734cac7290a2b27278b30f2bbcd0d354f900173b4cad6b7d46a767a
7zz.wasm    e16c6997e2eaa89575c0dd1f305074be629c3f4d87246244d37fd19debc8a285
```

若不同，先确认 tag、emsdk 版本、补丁与源码包一致；确认有意升级后，更新 [assets.manifest.json](../assets.manifest.json) 的 `sevenZipWasm.js/wasm` 哈希，重新 `pnpm verify:assets`、`pnpm test`、`pnpm test:e2e`。

## 3. 升级到更新 7-Zip（例如 26.06）

这是**后续工作**，当前未完成。建议路径：

1. 参考 7z-wasm 的补丁与 un7z-opfs 的 CMake 配方（其 26.02 构建已在 emsdk 6.0.5 下验证；26.06 未验证）。
2. 仍然需要导出 `FS`、`WORKERFS`、`callMain`，保持 `noInitialRun`；`-sALLOW_MEMORY_GROWTH=1`、`-sMODULARIZE=1`、`-sEXPORT_ES6=1`。
3. 确认 `WORKERFS` 的 `blobs` 路径仍可用（本项目依赖 `{ blobs: [{ name, data }] }` 保留相对路径）。
4. 重新评估安全公告：24.09 的解码器 CVE 在创建路径不可达；升级后仍应保持“只用 `a`，不暴露解压不受信任归档”。
5. 更新 `assets.manifest.json`、`assets.test.ts`、哈希与 `DEPENDENCIES.md`；跑完整测试和 256 MiB 基准。
6. 注意 32 位 wasm 的约 2 GiB 堆上限；大文件方案需要 OPFS/Asyncify，而不是简单提高上限。

## 4. 更新 SFX 模块

```bash
# 修改 assets.manifest.json 中 sfx.sourceInstaller / installerSha256 / sha256 / size
pnpm fetch:sfx       # 从官方安装包重新提取并校验
pnpm verify:assets
pnpm test
pnpm test:e2e
```

`src/workers/archive.worker.ts` 的 `validateSfx()` 目前接受 i386 或 amd64 的 Windows GUI PE。若上游改为其他架构/子系统，需要同步更新校验与文档。

## 5. 许可证

7-Zip/7z-wasm 采用 LGPL-2.1+ + unRAR 限制。重新分发时：

- 保留 [LICENSES/](../LICENSES/) 中的许可证；
- 提供 7-Zip 源码、`7zz-emcc.patch` 与本构建配方；
- 允许接收者替换重建后的 JS/WASM；
- 保留 unRAR 限制声明。

详见 [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md)。
