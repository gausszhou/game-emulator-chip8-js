# CHIP-8 Emulator (TypeScript)

用 TypeScript 实现的 CHIP-8 模拟器，Canvas 渲染，Vite 构建。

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
| `@gaussemu/chip8-core` | CHIP-8 CPU 核心。无 DOM 依赖，ROM 由宿主以 `Uint8Array` 传入，可在 Node 中直接测试 |
| `@gaussemu/chip8-web` | 浏览器宿主：`Emulator` 执行循环、Canvas 屏幕、物理/虚拟键盘、Web Audio 蜂鸣 |

依赖方向：`chip8-web → chip8-core`，核心包不反向依赖应用。核心包以 TypeScript 源码形式导出（`exports` 直接指向 `src/index.ts`），由 Vite/Vitest 直接编译，无需先构建。

## 环境要求

- Node.js >= 20
- pnpm >= 10（通过 `corepack enable` 或独立安装）

## 开发

```bash
pnpm install

pnpm dev          # 启动 apps/web 开发服务器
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

## Intro

A CHIP-8 emulator.

## Reference

- https://en.wikipedia.org/wiki/CHIP-8
- [WIKI.md](./WIKI.md)
