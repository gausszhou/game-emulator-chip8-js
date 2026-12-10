# CHIP-8

> 历史与社区部分整理自维基百科；运行模型、指令表与实现语义结合本仓库代码整理。
> 术语以 [CONTEXT.md](./CONTEXT.md) 为准，核心 API 见 [core/README.md](./packages/core/README.md)。

CHIP-8 是一种解释型编程语言与虚拟机，由 RCA 工程师 Joseph Weisbecker 在 1802 微处理器上开发，最初用于 COSMAC VIP 和 Telmac 1800 等 20 世纪 70 年代中后期的 8 位微型计算机。它的设计目标是易于编程，并且比 BASIC 等语言占用更少内存；今天它常被当作学习编写模拟器的经典入门项目。

## 历史与社区

CHIP-8 的早期用户通过通讯分享程序与解释器扩展，例如 ARESCO 为 COSMAC VIP 用户编写的 *VIPER*，以及为 DREAM 6800 用户编写的 *DREAMER*。VIPER 前三期详细介绍了 VIP 的 CHIP-8 解释器机器码。社区作品包括原创游戏、演示程序和其他平台热门游戏的复刻，部分程序以 CC0 等许可进入公共领域。

20 世纪 70—80 年代出现了多种解释器扩展：CHIP-10 与 Hi-Res CHIP-8 提供高于 64×32 的分辨率，CHIP-8C、CHIP-8X 增加有限的颜色能力。这些扩展大多向下兼容，但也有变体把很少使用的操作码重新用于新指令。后来的 SCHIP 与 XO-CHIP 进一步加入高分辨率、多显存平面与更长 ROM 等能力。

## 运行模型

### 内存布局

标准 CHIP-8 有 4 KB（4096 字节）内存；XO-CHIP 扩展到 64 KB。本项目的布局：

| 地址范围 | 用途 |
| --- | --- |
| `0x000–0x04F` | 解释器保留区；本项目未使用 |
| `0x050–0x09F` | 低分辨率字体：16 个字符 × 5 字节 |
| `0x0A0–0x13F` | 高分辨率字体：16 个字符 × 10 字节 |
| `0x140–0x1FF` | 保留区 |
| `0x200–0xFFFF` | ROM 与运行时数据，程序从 `0x200` 开始装载 |

标准程序仍按 4 KB 地址空间运行；XO-CHIP 的 `I` 与 `PC` 为 16 位，ROM 最大 65024 字节（`65536 − 0x200`）。调用栈不占用内存，而是核心中独立的 16 项数组。

### 寄存器与栈

| 名称 | 宽度 | 作用 |
| --- | --- | --- |
| `V0–VF` | 8 位 × 16 | 通用寄存器；`VF` 用于进位、借位、碰撞等标志 |
| `I` | 16 位（实际使用 12 位地址） | 索引寄存器，指向内存读写与精灵绘制基址 |
| `PC` | 16 位 | 程序计数器，指向下一条指令 |
| 调用栈 | 16 项 | 保存 `CALL` 的返回地址，后进先出 |
| `DT` / `ST` | 8 位 | 延迟定时器与声音定时器 |

`CALL` 压入 `PC + 2`，`RET` 弹出并跳回；本项目对栈溢出与下溢都会抛错。

### 显示

- 分辨率固定为 **64×32**，单色 1 bpp，帧缓冲共 2048 字节（行优先）。
- `DXYN` 从 `I` 指向的内存读取 `N` 行、每行 8 位，最高位对应最左像素。
- 绘制使用 **XOR**：亮像素被再次绘制会擦除，并置 `VF = 1` 表示碰撞；否则 `VF = 0`。
- 本项目在绘制时对坐标做 `X % 64`、`Y % 32` 环绕；`00E0` 清空帧缓冲。

### 输入

CHIP-8 使用 16 键十六进制小键盘，布局如下：

```text
1 2 3 C
4 5 6 D
7 8 9 E
A 0 B F
```

本项目的物理键盘映射：

| 小键盘 | 物理键 | 小键盘 | 物理键 |
| --- | --- | --- | --- |
| `1 2 3 C` | `1 2 3 4` | `4 5 6 D` | `Q W E R` |
| `7 8 9 E` | `A S D F` | `A 0 B F` | `Z X C V` |

屏幕键盘支持鼠标与触摸按住；`EX9E` / `EXA1` 读取按键状态，`FX0A` 等待按键。

### 定时器

按规范，延迟定时器与声音定时器都以 **60 Hz** 递减：`DT` 用于游戏节奏，`ST` 非零时发声。`FX15` / `FX18` 分别写入这两个定时器，`FX07` 读取 `DT`。

> **本项目**：核心不在 `run()` 中递减定时器，而由宿主以 60 Hz 调用 `tickTimers()` 推进。这样定时器频率与每秒执行多少条指令解耦；Web 宿主按约 16.7 ms 一帧调用一次，帧率波动时按实际经过时间补 tick（每帧最多 5 次）。

## 指令集

标准 CHIP-8 共 35 条双字节指令。`NNN` 表示 12 位地址，`NN` 表示 8 位立即数，`X` / `Y` 表示寄存器编号。

| 操作码 | 助记符 | 行为 | 本项目备注 |
| --- | --- | --- | --- |
| `0NNN` | `SYS addr` | 调用机器码例程 | 忽略，`PC += 2` |
| `00E0` | `CLS` | 清空显示 | 置重绘标志 |
| `00EE` | `RET` | 从子程序返回 | 栈空时报错 |
| `1NNN` | `JP addr` | `PC = NNN` | |
| `2NNN` | `CALL addr` | 压栈 `PC + 2`，`PC = NNN` | 16 层，溢出报错 |
| `3XNN` | `SE Vx, byte` | `Vx == NN` 时跳过下一条 | |
| `4XNN` | `SNE Vx, byte` | `Vx != NN` 时跳过下一条 | |
| `5XY0` | `SE Vx, Vy` | `Vx == Vy` 时跳过下一条 | |
| `6XNN` | `LD Vx, byte` | `Vx = NN` | |
| `7XNN` | `ADD Vx, byte` | `Vx += NN` | 不设置 `VF` |
| `8XY0` | `LD Vx, Vy` | `Vx = Vy` | |
| `8XY1` | `OR Vx, Vy` | `Vx = Vx OR Vy` | 不重置 `VF` |
| `8XY2` | `AND Vx, Vy` | `Vx &= Vy` | 不重置 `VF` |
| `8XY3` | `XOR Vx, Vy` | `Vx ^= Vy` | 不重置 `VF` |
| `8XY4` | `ADD Vx, Vy` | `Vx += Vy`，进位写入 `VF` | |
| `8XY5` | `SUB Vx, Vy` | `Vx -= Vy`，无借位时 `VF = 1` | |
| `8XY6` | `SHR Vx` | `VF = Vx & 1`，`Vx >>= 1` | 只移位 `VX`，不读 `VY` |
| `8XY7` | `SUBN Vx, Vy` | `Vx = Vy - Vx`，无借位时 `VF = 1` | |
| `8XYE` | `SHL Vx` | `VF = Vx >> 7`，`Vx <<= 1` | 只移位 `VX`，不读 `VY` |
| `9XY0` | `SNE Vx, Vy` | `Vx != Vy` 时跳过下一条 | |
| `ANNN` | `LD I, addr` | `I = NNN` | |
| `BNNN` | `JP V0, addr` | `PC = NNN + V0` | 不压栈 |
| `CXNN` | `RND Vx, byte` | `Vx = random & NN` | |
| `DXYN` | `DRW Vx, Vy, nibble` | 绘制 8×N 精灵，碰撞写入 `VF` | 坐标环绕 |
| `EX9E` | `SKP Vx` | 按下 `Vx` 对应键时跳过下一条 | |
| `EXA1` | `SKNP Vx` | 未按下 `Vx` 对应键时跳过下一条 | |
| `FX07` | `LD Vx, DT` | `Vx = DT` | |
| `FX0A` | `LD Vx, K` | 等待按键并写入 `Vx` | 无按键时 `PC` 不前进 |
| `FX15` | `LD DT, Vx` | `DT = Vx` | 由 `tickTimers()` 递减 |
| `FX18` | `LD ST, Vx` | `ST = Vx` | 由 `tickTimers()` 开始发声/递减 |
| `FX1E` | `ADD I, Vx` | `I += Vx` | 不设置 `VF` |
| `FX29` | `LD F, Vx` | `I = 字体地址(Vx)` | `0x50 + Vx × 5` |
| `FX33` | `LD B, Vx` | `Vx` 的十进制百/十/个位写入 `I..I+2` | |
| `FX55` | `LD [I], Vx` | `V0..Vx` 写入 `I` 起的内存 | 不修改 `I` |
| `FX65` | `LD Vx, [I]` | 从 `I` 起读入 `V0..Vx` | 不修改 `I` |

遇到未实现或非法操作码时，核心会抛出错误而不是静默跳过。

## 本项目的实现语义

完整规范与常见解释器在边界行为上存在差异（quirk）。本项目采用下列默认语义：

| 行为 | 选择 |
| --- | --- |
| `0NNN` | 空操作，`PC` 正常前进 |
| `8XY1/2/3` 对 `VF` | 不重置 |
| `8XY6/8XYE` 的移位源 | 只操作 `VX`，不读取 `VY` |
| `FX55/FX65` 后的 `I` | 保持不变 |
| `BNNN` | 使用 `V0`，不压栈 |
| `DXYN` 越界坐标 | 环绕到屏幕另一侧 |
| `7XNN` / `FX1E` 的 `VF` | 不修改 |
| 定时器 | 由宿主以 60 Hz 调用 `tickTimers()` 递减 |
| `FX0A` | 无按键时停在本条指令；有按键时取第一个按下的键 |
| SCHIP `DXY0` | 绘制 16×16 sprite |
| SCHIP `00FD` | 停机，`isHalted()` 为 true |
| XO-CHIP `FN01` | 位掩码选择绘制平面，默认 1（仅平面 0） |
| XO-CHIP `5XY2/5XY3` | 按 X→Y 方向存取，X > Y 时降序 |
| XO-CHIP `F000` | 读取后续 16 位字作为 I；条件跳过会整体跳过 4 字节 |
| XO-CHIP `00DN` / `F002` / `FX30` | 向上滚动；音频模式按空操作；大字体地址 |
| 栈溢出 / 下溢 | 抛出错误 |
| 非法操作码 | 抛出错误 |

这些选择记录在 [ADR 0002](./docs/adr/0002-standard-chip8-semantics.md)。表中行为可通过 `new Chip({...})` 或 `setQuirks()` 显式覆盖（`vfReset`、`shiftUsesVY`、`memoryIncrement`、`jumpUsesVX`、`clipSprites`），默认值保持上表。

## 扩展与变体

- **SCHIP**：128×64 高分辨率、hires 字体、`00CN` 滚动、`00FB/00FC` 等。
- **XO-CHIP**：多显存平面、平面选择、`5XY2/5XY3`、长 ROM。
- **CHIP-10 / Hi-Res / CHIP-8C / CHIP-8X**：早期社区扩展，主要是分辨率与有限颜色。

本项目已实现标准 CHIP-8、SCHIP 与 XO-CHIP 的分辨率、滚动、16×16 sprite、hires 字体、64 KB 内存、双绘制平面和区间存取；并用 Octo 的 MIT 公共 ROM 对 SCHIP / XO-CHIP 做回归。

## 本项目结构

- [核心 `@game-emulator/chip8-core`](./packages/core/README.md)：纯状态机，不依赖 DOM / 网络，ROM 以 `Uint8Array` 注入。
- [浏览器宿主 `@game-emulator/chip8-web`](./apps/web/README.md)：执行循环、Canvas、键盘、Web Audio、ROM 选择与调试面板。
- 边界决策见 [ADR 0001](./docs/adr/0001-core-host-boundary.md)。

一次典型执行：

```text
宿主 fetch ROM
  → chip.loadRom(bytes)     // 校验大小、复位、写入 0x200
  → loop（约 60 Hz）
       ├─ 按经过时间调用 chip.tickTimers()
       ├─ 执行 cyclesPerFrame 条 chip.run()（默认 10 条）
       ├─ 键缓冲 → chip.setKeyBuffer()
       ├─ needRedraw? → screen.render(frameBuffer)
       └─ sleep 到下一帧
```

## 测试与调试

```bash
pnpm test                              # 核心单测（Vitest）
pnpm test:coverage                     # 单测 + 覆盖率阈值
pnpm --filter @game-emulator/chip8-core test
pnpm lint                              # ESLint
pnpm lint:md                           # Markdownlint
pnpm format:check                      # Prettier
pnpm test:e2e                          # Playwright（需先安装 Chromium）
pnpm release:patch                    # 发布：改版本、打 tag、触发 Release
pnpm typecheck
```

覆盖率由 `pnpm test:coverage` 生成（V8 provider），阈值为 statements 90%、branches 80%、functions 95%、lines 92%，报告输出到 `packages/core/coverage`。当前共 91 个用例：`chip.test.ts` 覆盖装载/复位、算术/移位、绘图与碰撞、栈异常与定时器；`opcodes.test.ts` 逐条覆盖 35 条标准指令；`roms.test.ts` 对三个内置 ROM 运行 5000 条指令并比对显存哈希快照；`quirks.test.ts` 与 `state.test.ts` 覆盖 quirk 语义和状态存档，`disassembler.test.ts` 覆盖反汇编格式，`compat.test.ts` 对两个公共测试 ROM 做兼容性回归，`schip.test.ts` 覆盖高分辨率与滚动，`xo.test.ts` 覆盖 64 KB 内存、平面掩码与区间指令，`extensions.test.ts` 用 Octo 公共 ROM 做 XO-CHIP / SCHIP 兼容性快照。Web 端调试面板显示 FPS、`V0–VF` 与 `PC`，可用于观察 ROM 行为。

## 常见问题

**画面空白**：检查 `programs/*.c8` 是否随构建输出、`VITE_BASE_URL` 是否与部署子路径一致；网络面板中 ROM 请求应为 200。

**速度偏快或偏慢**：用顶部速度下拉框在 300 / 600 / 1200 / 2400 条指令/秒之间切换；它只改变每帧执行的指令数，不影响 60 Hz 定时器。

**按键无反应**：确认页面已获得焦点，物理键盘只映射 `1234/QWER/ASDF/ZXCV` 四行；也可以直接按住屏幕键盘。`FX0A` 会一直等待，直到有键按下。

**没有声音**：浏览器通常要求先有一次用户交互；声音由 `AudioDevice` 注入，Web Audio 默认 800 Hz 方波并持续到 sound timer 归零，可在界面调整音量、静音与音色。

**支持 SCHIP / XO-CHIP 吗**：支持。SCHIP 提供 128×64、滚动与 16×16 sprite；XO-CHIP 提供 64 KB 内存、双绘制平面与 `5XY2/5XY3`，见「扩展与变体」。

## 延伸阅读

- [CHIP-8 — Wikipedia](https://en.wikipedia.org/wiki/CHIP-8)
- [Building a CHIP-8 Emulator — Austin Morlan](https://austinmorlan.com/posts/chip8_emulator/)
- [Writing a CHIP-8 emulator — Tobias V. Langhoff](https://tobiasvl.github.io/blog/write-a-chip-8-emulator/)
- [JamesGriffin/CHIP-8-Emulator](https://github.com/JamesGriffin/CHIP-8-Emulator)
- [CHIP-8 design — Columbia University (PDF)](https://www.cs.columbia.edu/~sedwards/classes/2016/4840-spring/designs/Chip8.pdf)
- [CHIP-8 CPU — Cornell ECE 5725](https://courses.ece.cornell.edu/ece5990/ECE5725_Fall2016_Projects/Lab_group_bcp39_rk534/cpu.html)
