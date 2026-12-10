# CHIP-8 Emulator (TypeScript)

[![CI](https://github.com/gausszhou/game-emulator-chip8-js/actions/workflows/ci.yml/badge.svg)](https://github.com/gausszhou/game-emulator-chip8-js/actions/workflows/ci.yml)

用 TypeScript 实现的 CHIP-8 模拟器：Canvas 渲染、物理/屏幕键盘、Web Audio 声音、内置 ROM 切换、速度选择、暂停/单步/重置、键位配置、存档/读档、反汇编/断点、音频控制、全屏、SCHIP 高分辨率、XO-CHIP 双平面与调试面板，并用公共测试 ROM 做兼容性回归。仓库为 pnpm workspace，核心与浏览器宿主分离。

线上体验：<https://gausszhou.github.io/game-emulator-chip8-js/>

![CHIP-8 模拟器演示](./docs/demo.gif)

## 结构

`apps/web` 是浏览器宿主，`packages/core` 是与 DOM 无关的 CPU 核心，另有归档与部署脚本（`scripts/`、`shells/`）。

| 包 | 说明 |
| --- | --- |
| [`@game-emulator/chip8-core`](./packages/core/README.md) | CPU、指令解释、显存、字体；无 DOM 依赖，ROM 由宿主注入 |
| [`@game-emulator/chip8-web`](./apps/web/README.md) | 执行循环、Canvas、键盘、音频、ROM 选择与调试面板 |

依赖方向 `chip8-web → chip8-core`；核心包直接导出 TypeScript 源码，无构建步骤。

## 快速开始

需要 Node.js >= 20、pnpm >= 10。

```bash
pnpm install
pnpm dev           # http://127.0.0.1:9828
pnpm test          # 核心包单测（Vitest）
pnpm test:coverage # 单测 + 覆盖率阈值（90/80/95/92）
pnpm test:e2e      # Playwright 端到端测试
pnpm lint          # ESLint
pnpm lint:md       # Markdownlint
pnpm format:check  # Prettier 格式检查
pnpm typecheck
pnpm build         # 输出到仓库根 dist/
```

## 内置 ROM

页面顶部下拉框可在 `apps/web/public/programs/` 的三个 ROM 间切换（切换时复位并清屏）：`pong2.c8`（Pong 2）、`invaders.c8`（Space Invaders）、`tetris.c8`（Tetris）。

按键布局与映射见 [apps/web/README.md](./apps/web/README.md#按键映射)。

## 部署

push 到 `main` 后，GitHub Actions 执行类型检查、测试与构建，通过后以 `/game-emulator-chip8-js/` 为 base 发布到 `gh-pages`，流程见 [`.github/workflows/ci.yml`](./.github/workflows/ci.yml)。

本地可用 `pnpm deploy:gh-pages` 手动部署，或用 `pnpm deploy:zip` / `pnpm deploy:snapshot` 归档；`VITE_BASE_URL`、`VITE_BUILD_DIR` 控制资源路径与输出目录。

## 发布

发布前确认工作区干净、当前在 `main`：

```bash
pnpm release:patch   # 或 release:minor / release:major / release 1.2.3
```

脚本会同步三个包的版本、把 `CHANGELOG.md` 的 `Unreleased` 改为发布日期、运行检查、提交并推送 `vX.Y.Z` tag。tag 推送后，`.github/workflows/release.yml` 会重新校验、构建带子路径的静态站点、生成 zip 与 SHA-256，并创建 GitHub Release、上传产物。

先预览而不写文件：`node scripts/release.mjs patch --dry-run`。

## CHIP-8 简介

CHIP-8 是一种诞生于 20 世纪 70 年代中后期（1977 年左右）的解释型编程语言与虚拟机，由 RCA 工程师 Joseph Weisbecker 为 COSMAC VIP 等早期 8 位微机（如 Telmac 1800）开发，主要用于更轻松地编写小游戏和程序。它拥有 4 KB 内存、16 个 8 位通用寄存器、64×32 单色显示、16 键小键盘和 35 条双字节指令，如今常被当作学习编写模拟器的经典入门项目。

核心 API 与指令语义见 [core/README.md](./packages/core/README.md)，更完整的资料见 [WIKI.md](./WIKI.md)。

## 路线图与变更

- [ROADMAP.md](./ROADMAP.md)：已完成能力与后续计划
- [CHANGELOG.md](./CHANGELOG.md)：版本变更记录
- [CONTEXT.md](./CONTEXT.md)：领域术语表
- [docs/adr/](./docs/adr/)：架构决策记录
- [CONTRIBUTING.md](./CONTRIBUTING.md)：开发、测试与提交流程

## 参考资料

- [CHIP-8 — Wikipedia](https://en.wikipedia.org/wiki/CHIP-8)
- [Building a CHIP-8 Emulator — Austin Morlan](https://austinmorlan.com/posts/chip8_emulator/)
- [Writing a CHIP-8 emulator — Tobias V. Langhoff](https://tobiasvl.github.io/blog/write-a-chip-8-emulator/)
- [JamesGriffin/CHIP-8-Emulator — GitHub](https://github.com/JamesGriffin/CHIP-8-Emulator)
- [WIKI.md](./WIKI.md)
