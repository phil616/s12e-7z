# 依赖版本安全整改（待验证）
 
## JS 工具链
- Vue 3.5.13 → 3.5.42：修复 CI 报告的 [GHSA-g2v6-rqmx-r4w6](https://github.com/advisories/GHSA-g2v6-rqmx-r4w6)。
- Vite 6.0.7 → 6.4.6：GHSA-p4f5-76q4-ffq7、GHSA-8g5g-mxqh-grgj 等；保留 Vite 6 主版本以减少迁移风险。
- Vitest 2.1.8 → 5.1.2：GHSA-9crc-q9x8-hgqq、GHSA-5xrq-8626-4rwp、GHSA-82fw-gwwq-j7x9；Vitest 5 支持 Vite >=6.4，Node.js 最低版本相应提高。
- Playwright 1.49.1 → 1.65.1：GHSA-7mvr-c777-76hp / CVE-2025-59288。
- 所有目标版本均精确固定。不要手工伪造 pnpm-lock.yaml 的完整性哈希。
 
## WASM
npm 7z-wasm@1.2.0 仍是已发布的最新版本，包含 7-Zip 24.09。当前生产代码仍使用这一版本。新增 Dockerfile.candidate 仅用于构建 26.06 候选产物，不表示漏洞已修复，不修改现有 manifest 或测试中的版本。
 
官方源码包： https://github.com/ip7z/7zip/releases/tag/26.06
候选构建使用针对 26.06 的 adapt-26.06.py（严格检查替换片段），不再直接套用 24.09 补丁。工具链镜像已按首次 CI 解析出的 digest 固定。编译与运行验证仍待完成。
 
## 合并门槛
1. 锁文件已使用 CI Run 46413266178 真实生成并校验 SHA-256 后提交；后续 CI 直接执行 frozen-lockfile 安装。
2. 使用 frozen-lockfile 安装，运行 `pnpm audit`、`pnpm audit --prod`、`pnpm verify:assets`、`pnpm test`、`pnpm build`、`pnpm test:e2e`，处理兼容性问题与传递依赖漏洞。
3. 构建并审计候选 WASM，检查实际 CLI 版本、随机数来源、独立原生 7-Zip 解密及错误密码拒绝，验证浏览器 WORKERFS、SFX 和大文件行为。
4. 将经验证的候选 JS/WASM 打包为受控依赖或本地资产，更新实际加载路径、manifest、测试与许可信息，再运行完整测试。禁止仅修改声明版本。
5. 评估 Caddy 镜像、Vue 等剩余依赖，更新 SBOM 并扫描最终镜像。
 
本 PR 仍处于草稿状态：CI Run 46413266178 已通过单元测试、构建、浏览器 E2E（8 通过、1 跳过）、high 级依赖审计及 26.06 WASM 候选构建。锁文件已提交（SHA-256 d3fbcb5ee4b9f52df4d5e1be936a90ebb68110ddbafffd1875cb040f645b8488）。剩余 2 个 moderate 告警和候选 WASM 的实际接入、交叉验证仍待完成。
