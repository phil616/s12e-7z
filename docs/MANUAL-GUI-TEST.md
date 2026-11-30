# Windows 自解压 EXE 人工 GUI 验收步骤

本项**必须由人工在真实 Windows 上完成**。自动化代理无法可靠点击操作系统弹窗，因此没有把“双击 → 密码对话框 → 解压”的点击流程标记为通过。自动化已完成的部分：

- 生成加密与未加密 EXE，校验 PE 头（x86/PE32/GUI）、`7z.sfx` 偏移、内嵌 7z 签名；
- 在真实 Windows 上以 `bundle.exe -y -o<dir> -p<password>` 运行加密 EXE：正确密码完整解压、逐文件 SHA-256 一致；错误密码非零退出、输出目录为空；
- 在真实 Windows 上以 `bundle.exe -y -o<dir>` 运行未加密 EXE：无需密码完整解压；
- 用 Windows UI Automation 观察到 `Enter password` 窗口、密码输入框（`IsPassword=True`）、`Show password`、`OK`、`Cancel`，以及提取进度窗口；
- 没有点击这些按钮。

## 1. 准备

在开发机/测试机上：

```powershell
pnpm install --frozen-lockfile
pnpm build
pnpm preview --host 127.0.0.1
```

打开 <http://127.0.0.1:4173>。使用 Chrome/Edge。

准备一个测试 PDF（例如 `manual-test.pdf`），记录其 SHA-256：

```powershell
Get-FileHash .\manual-test.pdf -Algorithm SHA256
```

## 2. 生成 EXE

1. 选择“选择文件”，选中 `manual-test.pdf`；列表显示 1 个文件。
2. 输出格式选择 **Windows EXE**。
3. 输出文件名填 `manual-test`（最终为 `manual-test.exe`）。
4. 压缩等级保持 **5 · 标准**。
5. 加密模式输入密码 `Manual-Test-2026`，确认密码相同，保持“加密文件名（-mhe=on）”勾选；不加密模式将密码与确认密码**都留空**，无需任何额外开关。
6. 点击“开始生成”，等待结果卡片出现。
7. 点击“下载文件”，把 `manual-test.exe` 保存到一个**空文件夹**，例如 `C:\Temp\web7z-manual\`。

建议分别生成 **加密 EXE** 与 **未加密 EXE** 两个文件（文件名可分别用 `manual-encrypted.exe`、`manual-plain.exe`）。

建议同时生成一次 `.7z`，用 7-Zip/本工具解压作为对照。

## 3. 双击运行（核心验收）

> EXE 未签名。Windows SmartScreen/杀毒软件可能提示。请在受控测试环境中按组织安全策略处理；**不要**为了测试而关闭系统防护或全局绕过安全机制。若无法允许未签名测试程序运行，请把该项标记为“环境受限、未验证”。

### 3.1 加密 EXE

1. 打开 `C:\Temp\web7z-manual\`，**双击** `manual-encrypted.exe`（不要用命令行）。
2. 预期出现标题为 **“7-Zip self-extracting archive”** 的提取对话框：
   - “Extract to:” 路径，默认是 EXE 所在目录；
   - “Extract” / “Cancel” 按钮。
3. 点击 **Extract**（或确认默认路径）。
4. 预期出现 **“Enter password”** 密码对话框：
   - “Enter password:” 标签；
   - 密码输入框（输入内容以圆点/星号隐藏）；
   - “Show password” 复选框/按钮；
   - “OK” / “Cancel”。
5. 勾选 “Show password” 确认显示的是你输入的明文；取消勾选。
6. 输入正确密码 `Manual-Test-2026`，点击 **OK**。
7. 预期进度窗口完成后，目录下出现 `manual-test.pdf`。
8. 不应出现：管理员权限/UAC 提权、浏览器联网、安装向导、注册表修改、临时安装目录、执行 PDF、自动删除 EXE。

### 3.2 未加密 EXE

1. 双击 `manual-plain.exe`。
2. 出现提取对话框，点击 **Extract**。
3. **不应出现密码对话框**，直接完成解压。
4. 检查 `manual-test.pdf` 已生成且 SHA-256 正确。

## 4. 内容一致性校验

```powershell
Get-FileHash .\manual-test.pdf -Algorithm SHA256
# 与生成前记录的 SHA-256 比较，必须完全一致
```

也可以与源 PDF 做二进制比较：

```powershell
fc.exe /b .\manual-test.pdf <原始PDF路径>
```

预期：SHA-256 相同 / `FC: no differences encountered`。

## 5. 错误密码（负向验收，仅加密 EXE）

1. 删除解压出的 `manual-test.pdf`（或换一个空目录重新复制 `manual-encrypted.exe`）。
2. 双击 EXE → Extract。
3. 在密码对话框输入错误密码，点击 **OK**。
4. 预期：出现错误提示或直接失败；**不产生** `manual-test.pdf`；不出现“部分解压的明文文件”。
5. 未加密 EXE 没有密码步骤，跳过本节。
6. 如果出现错误提示，记录提示文字与窗口标题。

## 6. 观察与记录

请记录：

- Windows 版本（`winver`）、EXE 文件大小与 SHA-256；
- 是否出现 SmartScreen/杀毒提示，提示类型；
- 提取对话框与密码对话框的截图（可选，注意不要包含真实敏感文件）；
- 正确密码解压后的文件 SHA-256；
- 错误密码的行为与退出结果；
- 是否观察到 UAC、联网、注册表/临时目录/安装行为；
- 任何崩溃、乱码、路径问题。

## 7. 验收判定

| 检查项 | 通过标准 | 结果 |
|---|---|---|
| EXE 可双击启动 | 出现 7-Zip SFX 提取窗口 | ☐ |
| 密码 GUI（加密） | 出现 Enter password 对话框，可显示/隐藏 | ☐ |
| 无密码（未加密） | 双击后直接解压，不出现密码框 | ☐ |
| 正确密码 | 完整解压 PDF | ☐ |
| 内容一致 | SHA-256 与源文件一致 | ☐ |
| 错误密码 | 拒绝解压，不产生文件 | ☐ |
| 无依赖 | 未安装 7-Zip 的机器也能运行 | ☐ |
| 权限 | 不需要管理员权限 | ☐ |
| 安全行为 | 不联网、不装软件、不改系统、不执行归档文件 | ☐ |

全部通过后，请把结果补充到 [TESTING.md](../TESTING.md) 的“人工 GUI 验收”一节，并把状态从未验证改为已验证（附环境与日期）。在此之前，项目文档不会声称该项通过。
