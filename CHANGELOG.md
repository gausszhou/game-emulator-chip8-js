# Changelog

本项目的所有重要变更都记录在这里。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

## [Unreleased]

### Added

- 物理键盘映射配置面板：逐键修改、冲突自动清除、`localStorage` 持久化。
- ROM 深链接：支持 `?rom=pong2|invaders|tetris`，切换内置 ROM 时同步地址栏；本地 ROM 会移除参数。
- 核心包新增 `getState()` / `loadState()` 与 `ChipState`；Web 端新增单槽位存档/读档。
- 核心包新增 `disassemble()` 与 `getMemory()`；Web 端新增反汇编视图和断点，命中后自动暂停。
- Web 端新增音量、静音与波形选择，声音持续到 sound timer 归零，设置写入 `localStorage`。
- Web 端新增全屏模式（隐藏工具栏、保留退出按钮）与 900px 以下的纵向响应式布局。
- 核心包新增公共测试 ROM fixtures（corax89 MIT、metteo Apache-2.0）与兼容性画面快照回归。
- 核心包实现 SCHIP：128×64 高分辨率、`00CN`/`00FB`/`00FC`/`00FD`/`00FE`/`00FF`、`DXY0` 16×16 sprite 与 hires 字体；Web Canvas 自动跟随分辨率。
- 核心包实现 XO-CHIP：64 KB 内存与长 ROM、`F000` 长地址、双绘制平面与 `FN01` 掩码、`5XY2`/`5XY3` 区间存取；Web 端增加四色渲染。
- 增加 XO-CHIP `00DN`/`F002`/`FX30` 支持，并引入 Octo MIT 公共 ROM 做扩展兼容性回归。
- 引入 ESLint flat config 与 Prettier，统一代码格式并纳入 CI。
- 引入 Playwright：覆盖内置 ROM 切换、物理按键与 XO-CHIP Canvas 像素断言，并纳入 CI。
- 引入 Vitest V8 覆盖率报告与阈值，CI 上传覆盖率产物。
- 引入 actionlint 与 markdownlint-cli2，CI 校验工作流与 Markdown。
- 增加本地发布脚本与 tag 触发的 Release 工作流，自动构建 zip、SHA-256 并上传 GitHub Release。
- 增加 `CONTRIBUTING.md` 与 Pong 2 操作演示 GIF。

## [0.0.3] - 2026-12-10

### Added

- 迁移为 pnpm workspace：`apps/web` 与 `packages/core`，公共依赖版本集中在 pnpm catalog 管理。
- 核心包新增 `Chip.reset()`；`loadRom()` 会先复位再装载，切换 ROM 时不再残留寄存器、显存与定时器状态。
- 核心包新增 `Chip.tickTimers()`，由宿主按 60 Hz 推进延迟/声音定时器。
- 核心包新增 `Quirks` 配置（VF reset、移位参数、内存自增、BNNN 基址、精灵裁剪），默认保持原版语义。
- Web 端新增速度下拉框（300 / 600 / 1200 / 2400 条指令/秒）。
- Web 端新增暂停/继续、单步与重置；重置使用缓存的 ROM 字节，不重新请求网络。
- Web 端支持本地 ROM 导入（按钮/拖拽），并用 `localStorage` 记住上次使用的内置或本地 ROM。
- Web 端新增 ROM 下拉选择器，内置 Pong 2、Space Invaders、Tetris 三个 ROM，支持运行中切换。
- 移植调试面板（FPS / V0–VF / PC）与屏幕键盘鼠标、触摸按住输入。
- 新增 C8 像素 favicon（SVG + 32px PNG 回退）。
- 配置 GitHub Actions：push / PR 时执行类型检查、测试与构建；`main` 通过后自动发布到 `gh-pages`。
- 核心包 56 个 Vitest 用例：35 条标准指令逐条单测、三个内置 ROM 的显存快照，以及装载/复位/算术/移位/绘图/栈/定时器边界。
- 新增 `apps/web`、`packages/core` 两个子 README。

### Changed

- 核心包改为直接导出 TypeScript 源码（`exports` → `src/index.ts`），由 Vite/Vitest 直接编译，无需构建步骤。
- 构建输出与 `.env` 加载沿用仓库根目录约定，继续支持 `VITE_BASE_URL`、`VITE_BUILD_DIR`。
- 延迟/声音定时器不再随 `run()` 递减，改为宿主 60 Hz 时间驱动；Web 循环改为 60 Hz 帧循环，默认每帧 10 条指令。
- 开发服务器默认端口改为 `9828`。
- 包作用域由 `@gaussemu/*` 重命名为 `@game-emulator/*`。
- 核心包目录由 `packages/chip8-core` 改为 `packages/core`，包名保持不变。
- `8XY6` / `8XYE` 保持原版 CHIP-8 语义：只操作 `VX`，不把 `VY` 移入。
- 根 README 精简，架构与 API 细节下沉到子包 README 与 [WIKI.md](./WIKI.md)。

### Removed

- 移除失效的虚拟键盘解绑逻辑，以及未接入的 `VirtualKeyboard`、`vue.svg` 与 Vite 默认图标。

### Fixed

- 补上缺失的 `8XYE` 指令。
- 修正 `8XY5` / `8XY7` 的借位比较、`2NNN` / `00EE` 的栈行为与溢出检查。
- `0NNN` 改为空操作并正常前进 PC；`BNNN` 不再压栈；`FX65` 不再修改 `I`；`FX18` 改为使用 `VX`，且声音计时器归零时停止发声。

## [0.0.2] - 2025-12-12

### Added

- 新增屏幕虚拟键盘与样式支持。

### Changed

- 重构 `Emulator` 类，调整入口与版本号。

### Fixed

- 修正 Git 远程仓库地址。

## [0.0.1] - 2025-12-11

### Added

- 初始化 Vue 3 + Vite 项目结构。
- 实现 CHIP-8 CPU、Canvas 屏幕、物理/虚拟键盘与日志。
- 添加 CHIP-8 资料文档与项目 README。
- 支持 `VITE_BASE_URL`、`VITE_BUILD_DIR` 环境变量。
- 添加 zip 归档与带时间戳快照脚本。

### Changed

- 重构 `Emulator` / `Screen`，移除未使用的 App 组件。

[Unreleased]: https://github.com/gausszhou/game-emulator-chip8-js/compare/v0.0.3...HEAD
[0.0.3]: https://github.com/gausszhou/game-emulator-chip8-js/compare/v0.0.2...v0.0.3
[0.0.2]: https://github.com/gausszhou/game-emulator-chip8-js/compare/v0.0.1...v0.0.2
[0.0.1]: https://github.com/gausszhou/game-emulator-chip8-js/releases/tag/v0.0.1
