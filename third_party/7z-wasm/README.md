# third_party/7z-wasm

这些文件来自上游 **use-strict/7z-wasm v1.2.0**（2025-06-23），用于满足 LGPL 的源码/修改可获取性要求；本项目**未修改**它们。

| 文件 | 说明 |
|---|---|
| `7zz-emcc.patch` | 使 7-Zip 24.09 源码可用 Emscripten 编译的补丁 |
| `build-umd.env` | UMD 构建的 `LDFLAGS_EMCC` 等参数 |
| `build-es6.env` | ES6 模块构建参数（本项目使用） |
| `Dockerfile` | Ubuntu 20.04 + emsdk 4.0.10 + 7-Zip 24.09 源码的构建环境 |
| `build_in_docker.sh` | 应用补丁并编译 `Alone2` → `7zz.js` |
| `build` | 依次构建 UMD/ES6 的入口脚本 |

上游没有在 GitHub 提供 7-Zip 源码，构建脚本从 <https://www.7-zip.org/a/7z2409-src.7z> 下载。

## 构建

```bash
git clone --depth 1 --branch v1.2.0 https://github.com/use-strict/7z-wasm.git
cp third_party/7z-wasm/* 7z-wasm/   # 或直接使用上游自带文件
cd 7z-wasm
./build
```

产物 `7zz.es6.js` / `7zz.wasm` 应匹配 [assets.manifest.json](../../assets.manifest.json) 中的哈希。详细说明见 [docs/BUILDING-WASM.md](../../docs/BUILDING-WASM.md)。

## 许可证

7-Zip / 7z-wasm：**LGPL-2.1-or-later + unRAR restriction**。文本见 [LICENSES/](../../LICENSES/)：

- `7z-wasm-LICENSE.txt`
- `7-Zip-License.txt`
- `unRAR-License.txt`
- `LGPL-2.1.txt`

再分发时请保留这些文件与上述源码获取方式。
