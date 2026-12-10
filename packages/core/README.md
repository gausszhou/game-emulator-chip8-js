# @game-emulator/chip8-core

与 DOM 无关的 CHIP-8 / SCHIP / XO-CHIP CPU 核心：64 KB 内存、16 个通用寄存器、16 层调用栈、64×32 / 128×64 显存、双绘制平面、延迟/声音定时器。ROM 由宿主以 `Uint8Array` 注入，核心不发起网络或文件请求。

## 在 workspace 中的位置

- 由浏览器宿主 [`@game-emulator/chip8-web`](../../apps/web/README.md) 使用，依赖方向为 `chip8-web → chip8-core`。
- 包直接导出 TypeScript 源码（`exports` 指向 `src/index.ts`），由 Vite / Vitest 直接编译，**没有构建步骤**。
- 运行时依赖只有 `loglevel`。

## 使用

在 workspace 内声明依赖：

```json
{
  "dependencies": {
    "@game-emulator/chip8-core": "workspace:*"
  }
}
```

最小示例：

```ts
import { Chip } from "@game-emulator/chip8-core";

const chip = new Chip();
chip.loadRom(new Uint8Array(await (await fetch("/programs/pong2.c8")).arrayBuffer()));

chip.run(); // 执行一条指令

// 宿主每 1/60 秒调用一次，推进延迟/声音定时器
chip.tickTimers();

if (chip.isNeedRedraw()) {
  screen.render(chip.getFrameBuffer()); // 当前分辨率，像素值 0–3
  chip.removeDrawFlag();
}
```

## API

| 成员 | 说明 |
| --- | --- |
| `new Chip(quirks?)` | 初始化 64 KB 内存，在 `0x50` / `0xA0` 写入字体集，`PC = 0x200`；可传入 `Partial<Quirks>` |
| `reset()` | 清空内存、寄存器、栈、定时器、键盘与显存，重载字体集并复位 PC；若正在发声会调用 `stopSound()` |
| `loadRom(rom: Uint8Array)` | 校验大小（最大 65024 字节）后执行 `reset()`，把 ROM 写入 `0x200`；超长抛 `RangeError` |
| `run()` | 取指、解码并执行 **一条** 指令；PC 越界时抛 `Error` |
| `tickTimers()` | 以 60 Hz 为节拍推进延迟/声音定时器；由宿主按固定频率调用，与 `run()` 次数无关 |
| `getFrameBuffer()` | 返回当前分辨率显存（64×32 或 128×64，行优先） |
| `getWidth()` / `getHeight()` | 当前显示宽高 |
| `isHighResolution()` / `setHighResolution(high)` | 查询/切换 SCHIP 128×64 模式（切换会清屏） |
| `isHalted()` | `00FD` 后为 true，宿主可据此暂停 |
| `getPlaneMask()` | 当前 XO-CHIP 绘制平面位掩码（bit0/bit1） |
| `getMemory()` | 返回 65536 字节内存副本，供反汇编/调试读取 |
| `isNeedRedraw()` / `removeDrawFlag()` | 查询/清除重绘标志 |
| `setQuirks(quirks)` / `getQuirks()` | 增量更新 / 读取 quirk 配置 |
| `getState()` / `loadState(state)` | 导出 / 恢复完整虚拟机状态（见下文） |
| `linkAudio(audio: AudioDevice)` | 注入声音设备 |
| `setKeyBuffer(keys: number[])` / `setKey(key, pressed)` | 设置 16 键状态（0/1） |
| `getPC()` / `getRegisters()` / `getI()` | 调试读取 PC、`V0–VF`、`I` |
| `disassemble(opcode, operand?)` | 把 16 位指令格式化为可读文本；`F000` 可传下一个字 |

## SCHIP

- `00FE` / `00FF`：切换 64×32 与 128×64，切换时清空显存；
- `00CN`：向下滚动 N 像素；`00FB` / `00FC`：向右/向左滚动 4 像素；
- `00FD`：退出解释器，`isHalted()` 变为 true，`run()` 变成空操作，`reset()` 清除；
- `DXY0`：绘制 16×16 sprite（读取 32 字节）；
- `FX29`：低分辨率指向 `0x50` 的 5 字节字体，高分辨率指向 `0xA0` 的 10 字节字体。

## XO-CHIP

- 64 KB 内存，`I` 与 `PC` 均为 16 位，可加载最长 65024 字节的 ROM；
- `F000 NNNN` 把 16 位立即数装入 `I`（4 字节宽指令，条件跳过会整体跳过）；
- `FN01` 以位掩码选择绘制平面（bit0/bit1），默认 `1`；
- `00DN` 向上滚动、`F002` 音频模式（核心按空操作处理）、`FX30` 大字体地址；
- `5XY2` / `5XY3` 在内存与寄存器区间之间保存/恢复，`X > Y` 时按降序处理；
- 绘制、清屏和滚动只作用于选中的平面；同时选中两个平面时，第二平面数据紧随第一平面。

## 反汇编

`disassemble(opcode, operand?)` 覆盖标准 CHIP-8、SCHIP 与 XO-CHIP 指令，未知操作码输出为 `DW 0xXXXX`，可直接用于调试面板。`F000` 可把下一个 16 位字作为 `operand` 传入以显示完整地址：

```ts
const memory = chip.getMemory();
const pc = chip.getPC();
const opcode = (memory[pc]! << 8) | memory[pc + 1]!;
console.log(disassemble(opcode)); // 例如 "JP 0x200"
```

## 状态存档

`getState()` 返回可 JSON 序列化的 `ChipState`（含内存、寄存器、`I`、`PC`、栈、定时器与显存），`loadState()` 会校验长度与取值范围，并在恢复后强制重绘。格式版本由 `CHIP8_STATE_VERSION` 标识（当前为 3，含 `highResolution` / `halted` / `planeMask`；版本 1/2 存档会迁移到 64 KB 内存与低分辨率）。

```ts
const saved = chip.getState();
otherChip.loadState(saved);
```

## Quirk 配置

不同 CHIP-8 解释器在边界行为上存在差异。默认全部关闭，保持原版语义：

| 选项 | 开启后的行为 |
| --- | --- |
| `vfReset` | `8XY1/2/3` 执行后把 `VF` 置 0（CHIP-48） |
| `shiftUsesVY` | `8XY6/8XYE` 从 `VY` 取值并写回 `VX` |
| `memoryIncrement` | `FX55/FX65` 结束后 `I += X + 1` |
| `jumpUsesVX` | `BNNN` 使用 `BXNN` 中的 `VX` 作为基址 |
| `clipSprites` | `DXYN` 越界时裁剪而不是环绕 |

```ts
const chip = new Chip({ shiftUsesVY: true });
chip.setQuirks({ clipSprites: true });
```

## 声音设备

核心不依赖 Web Audio，由宿主注入实现：

```ts
interface AudioDevice {
  playSound(frequency?: number, duration?: number): void;
  stopSound?(): void;
}
```

`FX15` / `FX18` 分别用 `VX` 设置延迟/声音定时器。宿主调用 `tickTimers()` 时，声音定时器从 0 变为非 0 会调用一次 `playSound()`，归零时调用可选的 `stopSound()`；频率与音色由宿主实现决定（Web 端默认 800 Hz / 200 ms）。

## 指令语义

- 实现标准 CHIP-8 的 35 条双字节指令，以及 SCHIP 与 XO-CHIP 扩展。
- `0NNN`（SYS）按空操作处理，PC 正常前进。
- `2NNN` / `00EE` 使用 16 层栈，栈溢出与下溢都会抛错。
- `BNNN` 只做 `PC = NNN + V0` 跳转，不压栈。
- `8XY6` / `8XYE` 只操作 `VX`（不把 `VY` 移入），`VF` 保存移出的位。
- `FX55` / `FX65` 读写内存后不修改 `I`。
- `DXYN` 以 XOR 方式绘制并写 `VF` 碰撞标志；`00E0` 清屏。
- 延迟/声音定时器只在 `tickTimers()` 中递减，由宿主以 60 Hz 驱动，与每秒执行多少条指令无关。

## 目录

```text
src/
├── Chip.ts         # CPU、指令解释、显存、定时器
├── ChipData.ts     # 0x50 处的 0–F 字体集
├── ChipState.ts    # 可序列化状态与版本号
├── Disassembler.ts # 16 位指令的反汇编格式化
├── AudioDevice.ts  # 声音设备接口
└── index.ts        # 公开导出
```

## 开发

```bash
pnpm --filter @game-emulator/chip8-core typecheck
pnpm --filter @game-emulator/chip8-core test        # Vitest，单次
pnpm --filter @game-emulator/chip8-core test:watch
```

单测位于 `test/`：

- [chip.test.ts](./test/chip.test.ts)：装载/复位、算术/移位、绘图与碰撞、栈异常、定时器等行为；
- [opcodes.test.ts](./test/opcodes.test.ts)：35 条标准指令逐条覆盖；
- [roms.test.ts](./test/roms.test.ts)：三个内置 ROM 运行 5000 条指令后的显存快照；
- [state.test.ts](./test/state.test.ts)：状态导出/恢复与非法存档校验；
- [disassembler.test.ts](./test/disassembler.test.ts)：反汇编格式与未知操作码回退；
- [compat.test.ts](./test/compat.test.ts)：两个公共测试 ROM 的兼容性与画面快照；
- [schip.test.ts](./test/schip.test.ts)：高分辨率切换、滚动、16×16 sprite、hires 字体与 `00FD`；
- [xo.test.ts](./test/xo.test.ts)：64 KB 内存、长地址、平面掩码、双平面绘制、`5XY2/5XY3` 与长指令跳过；
- [extensions.test.ts](./test/extensions.test.ts)：Octo 的 XO-CHIP / SCHIP 公共 ROM 兼容性快照。

当前共 91 个用例。
