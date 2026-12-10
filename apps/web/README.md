# @game-emulator/chip8-web

CHIP-8 模拟器的浏览器宿主：把核心的显存绘制到 Canvas，把物理键盘与屏幕键盘映射为 CHIP-8 小键盘，用 Web Audio 实现蜂鸣，并提供 ROM 切换与调试面板。

## 功能

- 64×32 单色 Canvas 渲染，每像素放大为 10×10
- 物理键盘 + 屏幕键盘，屏幕键盘支持鼠标/触摸按住
- 顶部 ROM 下拉框：Pong 2、Space Invaders、Tetris，切换时复位 CPU 并重新开始
- 顶部速度下拉框：300 / 600 / 1200 / 2400 条指令/秒
- 暂停 / 继续、单步、重置；单步不推进 60 Hz 定时器
- 本地 ROM 导入（按钮或拖拽），并记住上次使用的内置/本地 ROM
- 物理键盘映射配置：点击「键位」逐键修改，写入 `localStorage`
- ROM 深链接：`?rom=pong2|invaders|tetris`，切换内置 ROM 时同步地址栏
- 存档 / 读档：单槽位保存到 `localStorage`，恢复后继续执行
- 反汇编视图：显示 PC 起 6 条指令，可点击 `○` 设置断点；命中后自动暂停
- 音频控制：音量滑杆、静音、方波/正弦/三角/锯齿音色，设置持久化
- 全屏与响应式：全屏隐藏工具栏并保留「退出全屏」按钮；窄屏下屏幕与键盘纵向排列
- SCHIP / XO-CHIP：Canvas 自动跟随 64×32 / 128×64 切换；双平面使用黑、白、黄、橙四色渲染
- 延迟/声音定时器按 60 Hz 推进，与每秒指令数解耦
- 调试面板：FPS、`V0–VF`、PC，与画面左对齐
- 声音定时器通过 Web Audio 播放单音

## 运行

在仓库根目录：

```bash
pnpm dev        # 默认 http://127.0.0.1:9828
pnpm build
pnpm preview
```

只操作本包：

```bash
pnpm --filter @game-emulator/chip8-web dev
pnpm --filter @game-emulator/chip8-web typecheck
```

构建输出到仓库根 `dist/`（可用 `VITE_BUILD_DIR` 修改），资源基础路径由 `VITE_BASE_URL` 控制。Vite 会从仓库根加载 `.env`（`envDir` 也指向仓库根），与 `shells/*.sh` 的部署流程保持一致。

## 源码结构

```text
apps/web/
├── index.html
├── public/programs/        # pong2.c8 / invaders.c8 / tetris.c8
└── src/
    ├── main.ts             # 入口：创建 Emulator
    └── c8/
        ├── Emulator.ts     # 组装设备、执行循环、ROM 切换
        ├── roms.ts         # 内置 ROM 列表
        ├── device/
        │   ├── Screen.ts   # Canvas 渲染
        │   ├── Keyboard.ts # 物理键盘 + 屏幕键盘
        │   └── Audio.ts    # Web Audio 蜂鸣
        ├── ui/
        │   ├── Controls.ts    # 暂停 / 单步 / 重置 / 导入 / 键位
        │   ├── KeymapPanel.ts # 物理键盘映射配置
        │   ├── DisassemblyPanel.ts # 反汇编与断点
        │   ├── AudioControls.ts # 音量 / 静音 / 音色
        │   ├── DebugUI.ts     # FPS / REG / PC
        │   ├── RomPicker.ts   # ROM 下拉框
        │   └── SpeedPicker.ts # 速度下拉框
        └── style/index.css
```

## 执行循环

`Emulator.run()` 先装载当前 ROM，然后以约 60 Hz 的帧循环运行：

1. 若存在待切换的 ROM，在循环内加载（复位 CPU、清屏、清键盘状态、重置 FPS）；
2. 推进 60 Hz 定时器：按实际经过的时间调用 `chip.tickTimers()`，每帧最多补 5 次；
3. 同步键盘状态后执行本帧的 `cyclesPerFrame` 条指令（默认 10 条，即约 600 条指令/秒）；
4. 若有重绘标志，渲染显存并刷新调试面板；
5. 睡到下一帧（约 16.7 ms）。

定时器由时间驱动，与指令数解耦；速度下拉框调整 `cyclesPerFrame`，不会改变定时器频率。暂停时循环仍运行但跳过执行与定时器，继续时会重置定时器基准；重置使用缓存的 ROM 字节重新装载，不重新请求网络。ROM 切换放在循环内串行执行，避免并发加载。

本地 ROM 通过「导入」按钮或把 `.c8` 文件拖到页面导入，大小仍受 3584 字节限制；文件名与字节会写入 `localStorage`（键 `chip8:last-rom`），刷新后自动恢复。

## 按键映射

屏幕键盘与物理键盘的对应关系：

| CHIP-8 键 | 物理键 |
| --- | --- |
| `1 2 3 C` | `1 2 3 4` |
| `4 5 6 D` | `Q W E R` |
| `7 8 9 E` | `A S D F` |
| `A 0 B F` | `Z X C V` |

屏幕键盘在 `pointerdown` 时按住，`pointerup` / `pointercancel` 时释放，因此鼠标和触摸都可以操作。

## ROM

内置 ROM 定义在 `src/c8/roms.ts`，运行时通过 `${import.meta.env.BASE_URL}programs/<file>` 加载。切换 ROM 时核心执行 `reset()`：清空寄存器、显存、栈与定时器，再写入新程序。

## 部署

- GitHub Actions（仓库根 [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml)）在 `main` 上校验通过后，以 `VITE_BASE_URL=/game-emulator-chip8-js/` 构建并推送到 `gh-pages`。
- 线上地址：<https://gausszhou.github.io/game-emulator-chip8-js/>
- 本地也可运行 `pnpm deploy:gh-pages` 手动部署。

## 依赖

- `@game-emulator/chip8-core`（`workspace:*`）：CPU 与显存
- `loglevel`：日志
- 开发依赖：Vite、dotenv、TypeScript、`@types/node`
