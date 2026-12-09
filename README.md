# CHIP-8 Emulator (TypeScript)

[![CI](https://github.com/gausszhou/game-emulator-chip8-js/actions/workflows/ci.yml/badge.svg)](https://github.com/gausszhou/game-emulator-chip8-js/actions/workflows/ci.yml)

用 TypeScript 实现的 CHIP-8 模拟器，Canvas 渲染，Vite 构建。

## CHIP-8 简介

CHIP-8 是一种诞生于 20 世纪 70 年代中后期（1977 年左右）的解释型编程语言与虚拟机，由 RCA 工程师 Joseph Weisbecker 为 COSMAC VIP 等早期 8 位微机（如 Telmac 1800）开发，主要用于更轻松地编写小游戏和程序。如今它常被当作学习编写模拟器（Emulator）的经典入门项目。

### 核心架构特点

- **内存**：共 4 KB（4096 字节），通常 `0x000–0x1FF` 预留给解释器及内置字体（如 `0x050` 附近存放 0–F 字符），程序一般从 `0x200` 开始加载。
- **寄存器与堆栈**：16 个 8 位通用寄存器（V0–VF，其中 VF 常作进位/碰撞等标志位）、16 位索引寄存器 I、16 位程序计数器（PC），以及用于子程序调用返回的调用栈。
- **指令集**：共 35 条双字节（2 字节）指令，涵盖算术逻辑、跳转、子程序、随机数、按键判断与绘图等基础操作。
- **画面与声音**：64×32 单色像素显示，通过 XOR 方式绘制精灵（Sprite）；配备延迟定时器（Delay Timer）和声音定时器（Sound Timer），均以 60 Hz 递减，声音定时器非零时发出单音蜂鸣。
- **输入**：16 键十六进制小键盘（0–9、A–F）。

本仓库实现标准 CHIP-8 指令集，未包含 SCHIP / XO-CHIP 等扩展；更详细的中文资料见 [WIKI.md](./WIKI.md)。

## 仓库结构

本项目是一个 pnpm workspace monorepo：

```
.
├── apps/
│   └── web/                    # 浏览器应用：Vite 入口、Canvas/键盘/音频设备、内置 ROM
├── packages/
│   └── chip8-core/             # 与 DOM 无关的 CHIP-8 核心：CPU、指令解释、显存、字体
├── scripts/                    # 构建产物的 zip 归档脚本（archive / snapshot）
├── shells/                     # 归档、快照、GitHub Pages 部署脚本
├── pnpm-workspace.yaml         # workspace 包列表 + 依赖版本 catalog
└── tsconfig.base.json          # 各包共享的 TypeScript 编译选项
```

### 包职责

| 包 | 说明 |
| --- | --- |
| [`@gaussemu/chip8-core`](./packages/chip8-core/README.md) | CHIP-8 CPU 核心。无 DOM 依赖，ROM 由宿主以 `Uint8Array` 传入，可在 Node 中直接测试 |
| [`@gaussemu/chip8-web`](./apps/web/README.md) | 浏览器宿主：`Emulator` 执行循环、Canvas 屏幕、物理/虚拟键盘、Web Audio 蜂鸣；内置 ROM 切换、FPS/寄存器/PC 调试面板，屏幕键盘支持鼠标与触摸按住输入 |

依赖方向：`chip8-web → chip8-core`，核心包不反向依赖应用。核心包以 TypeScript 源码形式导出（`exports` 直接指向 `src/index.ts`），由 Vite/Vitest 直接编译，无需先构建。

## 环境要求

- Node.js >= 20
- pnpm >= 10（通过 `corepack enable` 或独立安装）

## 开发

```bash
pnpm install

pnpm dev          # 启动 apps/web 开发服务器（默认端口 9828）
pnpm typecheck    # 对所有包做 tsc 类型检查
pnpm test         # 运行核心包单测（Vitest）
pnpm build        # 构建 apps/web，输出到仓库根目录 dist/
pnpm preview      # 预览构建产物
```

单独操作某个包：

```bash
pnpm --filter @gaussemu/chip8-web dev
pnpm --filter @gaussemu/chip8-core test
```

## 构建与部署

构建输出目录由 `VITE_BUILD_DIR` 控制，仍按旧约定相对**仓库根目录**解析（默认 `dist`）；`VITE_BASE_URL` 控制资源基础路径。`shells/*.sh` 会在仓库根目录写入 `.env` 后再构建，因此部署流程与改造前一致：

```bash
pnpm deploy:zip        # shells/zip-archive.sh：构建 + 打 zip 包
pnpm deploy:snapshot   # shells/zip-snapshot.sh：构建 + 带时间戳快照
pnpm deploy:gh-pages   # shells/gh-pages.sh：构建并推送 gh-pages 分支
```

归档脚本从根 `package.json` 读取 `name`/`version` 生成 `out/<name>_v<version>.zip`。

## 持续集成与部署

[`.github/workflows/ci.yml`](./.github/workflows/ci.yml)：

- push 到 `main`、提交 PR 或手动触发时执行：`pnpm install --frozen-lockfile` → `typecheck` → `test` → `build`，并上传 `dist` 构建产物。
- `main` 上验证通过后自动部署：以 base `/game-emulator-chip8-js/` 构建，生成 `404.html` 与 `.nojekyll`，强制推送到 `gh-pages` 分支。
- 仓库 Pages 已配置为从 `gh-pages` 分支发布，无需额外设置；站点：<https://gausszhou.github.io/game-emulator-chip8-js/>。
- 本地仍可用 `pnpm deploy:gh-pages` 手动部署，二者产出一致。

## 核心用法

```ts
import { Chip } from "@gaussemu/chip8-core";

const chip = new Chip();
chip.loadRom(new Uint8Array(await (await fetch("/programs/pong2.c8")).arrayBuffer()));

chip.run();                       // 执行一条指令
if (chip.isNeedRedraw()) {
  screen.render(chip.getFrameBuffer()); // 64x32 单色显存
  chip.removeDrawFlag();
}
```

声音通过实现 `AudioDevice` 接口注入：`chip.linkAudio({ playSound: (...) => ... })`。

## 内置 ROM

页面顶部提供 ROM 下拉框，可在 `apps/web/public/programs/` 中的三个 ROM 间切换；切换时会复位 CPU、清空显存并重新开始：

| ROM | 文件 |
| --- | --- |
| Pong 2 | `pong2.c8` |
| Space Invaders | `invaders.c8` |
| Tetris | `tetris.c8` |

按键使用 CHIP-8 标准键盘布局（`1 2 3 C` / `4 5 6 D` / `7 8 9 E` / `A 0 B F`）；物理键盘映射为 `1234`、`QWER`、`ASDF`、`ZXCV` 四行，也可以直接用鼠标/触摸按住屏幕键盘。

## 核心实现约定

- 核心包不依赖 DOM / 网络：ROM 由宿主读取后通过 `loadRom(Uint8Array)` 注入。
- `loadRom()` 会先调用 `reset()`：清空内存、寄存器、栈、定时器与显存并重新加载字体集，适合运行中切换 ROM。
- `0NNN`（SYS）按空操作跳过，PC 正常前进（避免执行到填充数据时死循环）。
- `2NNN` / `00EE` 使用 16 层栈，栈溢出、下溢都会抛错。
- `BNNN` 只做 `PC = NNN + V0` 跳转，不压栈。
- `8XY6` / `8XYE` 只操作 `VX`（原版 CHIP-8 语义，不把 `VY` 移入），`VF` 保存移出的位。
- `FX55` / `FX65` 读写内存后不修改 `I`。
- `FX18` 用 `VX` 设置声音计时器；计时期间只起振一次，归零时调用可选的 `stopSound()`。


## 参考资料

- [CHIP-8 — Wikipedia](https://en.wikipedia.org/wiki/CHIP-8)
- [Building a CHIP-8 Emulator — Austin Morlan](https://austinmorlan.com/posts/chip8_emulator/)
- [Writing a CHIP-8 emulator — Tobias V. Langhoff](https://tobiasvl.github.io/blog/write-a-chip-8-emulator/)
- [JamesGriffin/CHIP-8-Emulator — GitHub](https://github.com/JamesGriffin/CHIP-8-Emulator)
- [What is a CHIP-8 and what is a CHIP-8 emulator? — Quora](https://www.quora.com/What-is-a-Chip-8-and-what-is-a-chip-8-emulator)
- [CHIP-8: A Classic Computing Simplicity — Medium](https://cfiraguston.medium.com/chip-8-a-classic-computing-simplicity-c2e314bd9803)
- [CHIP-8 design — Columbia University (PDF)](https://www.cs.columbia.edu/~sedwards/classes/2016/4840-spring/designs/Chip8.pdf)
- [CHIP-8 CPU — Cornell ECE 5725](https://courses.ece.cornell.edu/ece5990/ECE5725_Fall2016_Projects/Lab_group_bcp39_rk534/cpu.html)
- [WIKI.md](./WIKI.md)
