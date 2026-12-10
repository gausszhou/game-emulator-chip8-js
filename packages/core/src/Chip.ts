import type { AudioDevice } from "./AudioDevice";
import { ChipData } from "./ChipData";
import { CHIP8_STATE_VERSION, type ChipState } from "./ChipState";
import { DEFAULT_QUIRKS, type Quirks } from "./Quirks";
import { getLogger } from "loglevel";

const logger = getLogger("Chip");
logger.setLevel("warn");

export class Chip {
    // 内存 4 KB 4096 2 的 12 次方
    private memory = new Uint8Array(65536);
    // 数据寄存器 16 个 8 bit
    private V = new Uint8Array(16);
    // 地址寄存器 12 位 用于指向内存地址（基址）
    private I = 0;
    // 程序指针寄存器
    private pc = 0x200;

    // 堆栈
    private stack = new Uint16Array(16);
    // 栈顶指针
    private stackPointer = 0;

    // 定时器
    private delay_timer = 0;
    private sound_timer = 0;

    // 键盘输入
    private keys = new Uint8Array(16);
    // 显示输出（默认 64×32；SCHIP 高分辨率时切换为 128×64）
    private display = new Uint8Array(64 * 32);
    private planes: [Uint8Array, Uint8Array] = [new Uint8Array(64 * 32), new Uint8Array(64 * 32)];
    private planeMask = 1;
    private width = 64;
    private height = 32;
    private highResolution = false;
    private halted = false;

    private needRedraw = false;

    private audio: AudioDevice | null = null;
    private soundActive = false;

    private quirks: Quirks;

    constructor(quirks: Partial<Quirks> = {}) {
        this.quirks = { ...DEFAULT_QUIRKS, ...quirks };
        this.reset();
    }

    /**
     * 复位全部 CPU 状态（内存、寄存器、栈、定时器、键盘、显存），并重新加载字体集。
     * 切换 ROM 或重启模拟器时使用。
     */
    public reset(): void {
        this.memory.fill(0);
        this.V.fill(0);
        this.I = 0;
        this.pc = 0x200;

        this.stack.fill(0);
        this.stackPointer = 0;

        this.delay_timer = 0;
        this.sound_timer = 0;

        this.keys.fill(0);
        this.highResolution = false;
        this.width = 64;
        this.height = 32;
        this.planeMask = 1;
        this.display = new Uint8Array(this.width * this.height);
        this.planes = [new Uint8Array(this.width * this.height), new Uint8Array(this.width * this.height)];
        this.halted = false;

        // 显存被清空，通知宿主重绘
        this.needRedraw = true;

        if (this.soundActive) {
            this.audio?.stopSound?.();
            this.soundActive = false;
        }

        this.loadFontset();
    }

    linkAudio(audio: AudioDevice) {
        this.audio = audio;
    }

    public run(): void {
        if (this.halted) {
            return;
        }

        // fetch opcode 16 bit
        const high = this.memory[this.pc];
        const low = this.memory[this.pc + 1];
        if (high === undefined || low === undefined) {
            throw new Error(`Memory read out of bounds at PC=${this.pc.toString(16).toUpperCase()}`);
        }
        const opcode = (high << 8) | low;
        // decode opcode
        logger.info(opcode.toString(16).toUpperCase() + ": ");

        switch (
            opcode & 0xf000 // get head 1 type
        ) {
            // 0NNN
            case 0x0000: {
                switch (opcode & 0x0fff) {
                    // 00E0 清除屏幕（XO-CHIP 只清除选中的平面）
                    case 0x00e0: {
                        for (let layer = 0; layer < 2; layer++) {
                            if ((this.planeMask & (1 << layer)) !== 0) {
                                this.planes[layer]!.fill(0);
                            }
                        }
                        this.refreshDisplay();
                        this.needRedraw = true;
                        this.pc += 2;
                        logger.info("00E0 Clears the screen");
                        break;
                    }
                    // 00FB 向右滚动 4 像素（SCHIP）
                    case 0x00fb: {
                        this.scrollRight();
                        this.pc += 2;
                        logger.info("00FB Scrolls display right by 4 pixels");
                        break;
                    }
                    // 00FC 向左滚动 4 像素（SCHIP）
                    case 0x00fc: {
                        this.scrollLeft();
                        this.pc += 2;
                        logger.info("00FC Scrolls display left by 4 pixels");
                        break;
                    }
                    // 00FD 退出解释器（SCHIP）
                    case 0x00fd: {
                        this.halted = true;
                        this.pc += 2;
                        logger.info("00FD Exits the interpreter");
                        break;
                    }
                    // 00FE 关闭高分辨率（SCHIP）
                    case 0x00fe: {
                        this.setHighResolution(false);
                        this.pc += 2;
                        logger.info("00FE Disables high resolution mode");
                        break;
                    }
                    // 00FF 开启高分辨率（SCHIP）
                    case 0x00ff: {
                        this.setHighResolution(true);
                        this.pc += 2;
                        logger.info("00FF Enables high resolution mode");
                        break;
                    }
                    // 00EE 从子例程返回
                    case 0x00ee: {
                        if (this.stackPointer === 0) {
                            throw new Error("Stack underflow: no return address");
                        }
                        this.stackPointer--;
                        const addr = this.stack[this.stackPointer];
                        if (addr === undefined) {
                            throw new Error("Stack underflow: no return address");
                        }
                        this.pc = addr;
                        logger.info("00EE Returning to " + this.pc.toString(16).toUpperCase());
                        break;
                    }
                    // 0NNN 在地址 NNN 处调用机器代码例程
                    default: {
                        // 00CN 向下滚动 N 像素（SCHIP）
                        if ((opcode & 0xfff0) === 0x00c0) {
                            this.scrollDown(opcode & 0x000f);
                            this.pc += 2;
                            logger.info("00CN Scrolls display down by N pixels");
                            break;
                        }
                        // 00DN 向上滚动 N 像素（XO-CHIP）
                        if ((opcode & 0xfff0) === 0x00d0) {
                            this.scrollUp(opcode & 0x000f);
                            this.pc += 2;
                            logger.info("00DN Scrolls display up by N pixels");
                            break;
                        }
                        // 现代解释器不执行机器码例程，按空操作跳过，避免 PC 不前进导致死循环
                        this.pc += 2;
                        logger.warn("0NNN SYS call ignored: 0x" + (opcode & 0x0fff).toString(16).toUpperCase());
                        break;
                    }
                }
                break;
            }
            // 1NNN 跳转到地址 NNN
            case 0x1000: {
                const nnn = opcode & 0x0fff;
                this.pc = nnn;
                logger.info("1NNN Jumps to address " + this.pc.toString(16).toUpperCase());
                break;
            }
            // 2NNN 在 NNN 处调用子例程。
            case 0x2000: {
                if (this.stackPointer >= this.stack.length) {
                    throw new Error("Stack overflow: subroutine nesting too deep");
                }
                this.stack[this.stackPointer] = this.pc + 2;
                this.stackPointer += 1;
                this.pc = opcode & 0x0fff;
                logger.info("2NNN Calls subroutine at " + this.pc.toString(16).toUpperCase());
                break;
            }
            // 3XNN 如果 VX 等于 NN，则跳过下一条指令
            case 0x3000: {
                const x = (opcode & 0x0f00) >> 8;
                const nn = opcode & 0x00ff;
                if (this.V[x] === nn) {
                    this.skipInstruction();
                    logger.info("3XNN Skipping next instruction if (V[" + x + "] == " + nn + ")");
                } else {
                    this.pc += 2;
                    logger.info("3XNN Not skipping next instruction if (V[" + x + "] != " + nn + ")");
                }
                break;
            }
            // 4XNN 如果 VX 不等于 NN，则跳过下一条指令
            case 0x4000: {
                const x = (opcode & 0x0f00) >> 8;
                const nn = opcode & 0x00ff;
                if (this.V[x] !== nn) {
                    this.skipInstruction();
                    logger.info("4XNN Skipping next instruction if (V[" + x + "] != " + nn + ")");
                } else {
                    this.pc += 2;
                    logger.info("4XNN Not Skipping next instruction if (V[" + x + "] == " + nn + ")");
                }
                break;
            }
            // 5XY0 / 5XY2 / 5XY3
            case 0x5000: {
                const x = (opcode & 0x0f00) >> 8;
                const y = (opcode & 0x00f0) >> 4;
                switch (opcode & 0x000f) {
                    // 5XY0 如果 VX 等于 VY，则跳过下一条指令
                    case 0x0000: {
                        if (this.V[x] === this.V[y]) {
                            this.skipInstruction();
                            logger.info("5XY0 Skipping next instruction (V[" + x + "] == V[" + y + "])");
                        } else {
                            this.pc += 2;
                        }
                        break;
                    }
                    // 5XY2 把 VX..VY 保存到 I 开始的内存（XO-CHIP）
                    case 0x0002: {
                        const step = x <= y ? 1 : -1;
                        const distance = Math.abs(x - y);
                        for (let i = 0; i <= distance; i++) {
                            this.memory[this.I + i] = this.V[x + i * step] ?? 0;
                        }
                        this.pc += 2;
                        logger.info("5XY2 Saves V" + x + "..V" + y + " to memory");
                        break;
                    }
                    // 5XY3 从 I 开始的内存恢复 VX..VY（XO-CHIP）
                    case 0x0003: {
                        const step = x <= y ? 1 : -1;
                        const distance = Math.abs(x - y);
                        for (let i = 0; i <= distance; i++) {
                            this.V[x + i * step] = this.memory[this.I + i] ?? 0;
                        }
                        this.pc += 2;
                        logger.info("5XY3 Loads V" + x + "..V" + y + " from memory");
                        break;
                    }
                    default: {
                        throw new Error("Unsupported Opcode! 0x5000");
                    }
                }
                break;
            }
            // 6XNN 将 VX 设置为 NN
            case 0x6000: {
                const x = (opcode & 0x0f00) >> 8;
                const nn = opcode & 0x00ff;
                this.V[x] = nn;
                this.pc += 2;
                logger.info("6XNN Sets V[" + x + "] to NN = " + nn);
                break;
            }
            // 7XNN 将 NN 添加到 VX
            case 0x7000: {
                const x = (opcode & 0x0f00) >> 8;
                const nn = opcode & 0x00ff;
                this.V[x] = ((this.V[x] ?? 0) + nn) & 0xff;
                this.pc += 2;
                logger.info("7XNN Adding " + nn + " to V[" + x + "] = " + this.V[x]);
                break;
            }
            // 8XYN
            case 0x8000: {
                switch (opcode & 0x000f) {
                    // 8XY0 将 VX 设置为 VY 的值
                    case 0x0000: {
                        const x = (opcode & 0x0f00) >> 8;
                        const y = (opcode & 0x00f0) >> 4;
                        if (this.V[y] === undefined) throw new Error("V[y] is undefined");
                        this.V[x] = this.V[y];
                        this.pc += 2;
                        logger.info("8XY0 Set V[" + x + "] to the value of V[" + y + "] = " + this.V[x]);
                        break;
                    }
                    // 8XY1 将 VX 设置为 VX 位或 VY
                    case 0x0001: {
                        const x = (opcode & 0x0f00) >> 8;
                        const y = (opcode & 0x00f0) >> 4;
                        if (this.V[y] === undefined) throw new Error("V[y] is undefined");
                        if (this.V[x] === undefined || this.V[y] === undefined)
                            throw new Error("V[x] or V[y] is undefined");
                        this.V[x] = this.V[x] | this.V[y];
                        if (this.quirks.vfReset) this.V[0xf] = 0;
                        this.pc += 2;
                        logger.info("8XY1 Set V[" + x + "] to V[" + x + "] | V[" + y + "]= " + this.V[x]);
                        break;
                    }
                    // 8XY2 将 VX 设置为 VX 位与 VY
                    case 0x0002: {
                        const x = (opcode & 0x0f00) >> 8;
                        const y = (opcode & 0x00f0) >> 4;
                        if (this.V[y] === undefined) throw new Error("V[y] is undefined");
                        if (this.V[x] === undefined || this.V[y] === undefined)
                            throw new Error("V[x] or V[y] is undefined");
                        this.V[x] = this.V[x] & this.V[y];
                        if (this.quirks.vfReset) this.V[0xf] = 0;
                        this.pc += 2;
                        logger.info("8XY2 Set V[" + x + "] to V[" + x + "] & V[" + y + "]= " + this.V[x]);
                        break;
                    }
                    // 8XY3 将 VX 设置为 VX 位异或 VY
                    case 0x0003: {
                        const x = (opcode & 0x0f00) >> 8;
                        const y = (opcode & 0x00f0) >> 4;
                        if (this.V[y] === undefined) throw new Error("V[y] is undefined");
                        if (this.V[x] === undefined || this.V[y] === undefined)
                            throw new Error("V[x] or V[y] is undefined");
                        this.V[x] = this.V[x] ^ this.V[y];
                        if (this.quirks.vfReset) this.V[0xf] = 0;
                        this.pc += 2;
                        logger.info("8XY3 Set V[" + x + "] to V[" + x + "] ^ V[" + y + "]= " + this.V[x]);
                        break;
                    }
                    // 8XY4 将 VY 添加到 VX 中
                    case 0x0004: {
                        const x = (opcode & 0x0f00) >> 8;
                        const y = (opcode & 0x00f0) >> 4;
                        if (this.V[y] === undefined) throw new Error("V[y] is undefined");
                        if (this.V[x] === undefined || this.V[y] === undefined)
                            throw new Error("V[x] or V[y] is undefined");
                        if (this.V[y] > 0xff - this.V[x]) {
                            this.V[0xf] = 1;
                            logger.info("8XY4 Carry!");
                        } else {
                            this.V[0xf] = 0;
                            logger.info("8XY4 No Carry");
                        }
                        this.V[x] = (this.V[x] + this.V[y]) & 0xff;
                        this.pc += 2;
                        logger.info("8XY4 Set V[" + x + "] to V[" + x + "] + V[" + y + "]= " + this.V[x]);
                        break;
                    }
                    // 8XY5 从 VX 中减去 VY
                    case 0x0005: {
                        const x = (opcode & 0x0f00) >> 8;
                        const y = (opcode & 0x00f0) >> 4;
                        if (this.V[y] === undefined) throw new Error("V[y] is undefined");
                        if (this.V[x] === undefined || this.V[y] === undefined)
                            throw new Error("V[x] or V[y] is undefined");
                        if (this.V[x] >= this.V[y]) {
                            this.V[0xf] = 1;
                            logger.info("8XY5 No Borrow");
                        } else {
                            this.V[0xf] = 0;
                            logger.info("8XY5 Borrow");
                        }
                        this.V[x] = (this.V[x] - this.V[y]) & 0xff;
                        this.pc += 2;
                        logger.info("8XY5 Set V[" + x + "] to V[" + x + "] - V[" + y + "]= " + this.V[x]);
                        break;
                    }
                    // 8XY6 将 VX 向右移动 1
                    case 0x0006: {
                        const x = (opcode & 0x0f00) >> 8;
                        const y = (opcode & 0x00f0) >> 4;
                        const source = this.quirks.shiftUsesVY ? this.V[y] : this.V[x];
                        if (source === undefined) throw new Error("shift source is undefined");
                        this.V[0xf] = source & 0x1;
                        this.V[x] = source >> 1;
                        this.pc += 2;
                        logger.info("8XY6 Shifts V[" + x + "] to the right by 1");
                        break;
                    }
                    // 8XY7 将 VX 设置为 VY 减去 VX
                    case 0x0007: {
                        const x = (opcode & 0x0f00) >> 8;
                        const y = (opcode & 0x00f0) >> 4;
                        if (this.V[y] === undefined) throw new Error("V[y] is undefined");
                        if (this.V[x] === undefined || this.V[y] === undefined)
                            throw new Error("V[x] or V[y] is undefined");
                        if (this.V[y] >= this.V[x]) {
                            this.V[0xf] = 1;
                        } else {
                            this.V[0xf] = 0;
                        }
                        this.V[x] = (this.V[y] - this.V[x]) & 0xff;
                        this.pc += 2;
                        logger.info("8XY7 Sets V[" + x + "] to V[" + y + "] - V[" + x + "] = " + this.V[x]);
                        break;
                    }
                    // 8XYE 将 VX 向左移动 1，VF 记录移位前的最高位
                    case 0x000e: {
                        const x = (opcode & 0x0f00) >> 8;
                        const y = (opcode & 0x00f0) >> 4;
                        const value = this.quirks.shiftUsesVY ? this.V[y] : this.V[x];
                        if (value === undefined) throw new Error("shift source is undefined");
                        this.V[0xf] = (value & 0x80) >> 7;
                        this.V[x] = (value << 1) & 0xff;
                        this.pc += 2;
                        logger.info("8XYE Shifts V[" + x + "] to the left by 1");
                        break;
                    }
                    default:
                        throw new Error("Unsupported Opcode! 0x8000");
                        break;
                }
                break;
            }
            // 9NNN
            case 0x9000: {
                switch (opcode & 0x000f) {
                    // 9XY0 如果 VX 不等于 VY，则跳过下一条指令
                    case 0x0000: {
                        const x = (opcode & 0x0f00) >> 8;
                        const y = (opcode & 0x00f0) >> 4;
                        if (this.V[x] !== this.V[y]) {
                            this.skipInstruction();
                        } else {
                            this.pc += 2;
                        }
                        logger.info("9XY0 Skips the next instruction if VX does not equal VY.");
                        break;
                    }
                    default: {
                        throw new Error("Unsupported Opcode! 0x9000");
                        break;
                    }
                }
                break;
            }
            // ANNN 将 I 设置为地址 NNN
            case 0xa000: {
                this.I = opcode & 0x0fff;
                this.pc += 2;
                logger.info("ANNN Set I to " + this.I.toString(16).toUpperCase());
                break;
            }
            // BNNN 跳转到地址 NNN 加 V0
            case 0xb000: {
                const x = (opcode & 0x0f00) >> 8;
                const nnn = opcode & 0x0fff;
                const base = this.quirks.jumpUsesVX ? this.V[x] : this.V[0];
                if (base === undefined) {
                    throw new Error("jump base is undefined");
                }
                this.pc = (base + nnn) & 0xfff;
                logger.info("BNNN Jumps to the address NNN plus V[0] = " + this.pc.toString(16).toUpperCase());
                break;
            }
            // CXNN 将 VX 设置为随机数和 NN 的按位运算的结果
            case 0xc000: {
                const x = (opcode & 0x0f00) >> 8;
                const nn = opcode & 0x00ff;
                const randomNumber = Math.floor(Math.random() * 256) & nn;
                this.V[x] = randomNumber;
                this.pc += 2;
                logger.info("CXNN Sets V[" + x + "] to the result of a bitwise and operation on a random number");
                break;
            }
            // DXYN 在坐标 (VX, VY) 处绘制一个 sprite；N=0 时绘制 16×16（SCHIP）
            // XO-CHIP：按 planeMask 同时绘制选中的 1–2 个平面，第二个平面数据紧随其后
            case 0xd000: {
                const xd = (opcode & 0x0f00) >> 8;
                const vxd = this.V[xd] ?? 0;
                const yd = (opcode & 0x00f0) >> 4;
                const vyd = this.V[yd] ?? 0;
                const rows = opcode & 0x000f;
                const is16 = rows === 0;
                const spriteHeight = is16 ? 16 : rows;
                const spriteWidth = is16 ? 16 : 8;
                const bytesPerRow = is16 ? 2 : 1;
                this.V[0xf] = 0;

                let dataOffset = 0;
                for (let layer = 0; layer < 2; layer++) {
                    if ((this.planeMask & (1 << layer)) === 0) continue;
                    const plane = this.planes[layer]!;
                    for (let spriteY = 0; spriteY < spriteHeight; spriteY++) {
                        for (let spriteX = 0; spriteX < spriteWidth; spriteX++) {
                            const byte = this.memory[this.I + dataOffset + spriteY * bytesPerRow + (spriteX >> 3)] ?? 0;
                            const bit = 0x80 >> (spriteX & 7);
                            if ((byte & bit) === 0) continue;

                            let totalX = vxd + spriteX;
                            let totalY = vyd + spriteY;
                            if (this.quirks.clipSprites) {
                                if (totalX >= this.width || totalY >= this.height) continue;
                            } else {
                                totalX %= this.width;
                                totalY %= this.height;
                            }

                            const index = totalY * this.width + totalX;
                            if (plane[index] === 1) {
                                plane[index] = 0;
                                this.V[0xf] = 1;
                            } else {
                                plane[index] = 1;
                            }
                        }
                    }
                    dataOffset += spriteHeight * bytesPerRow;
                }

                this.refreshDisplay();
                this.pc += 2;
                this.needRedraw = true;
                logger.info("DXYN Draws a sprite at coordinate (" + vxd + "," + vyd + ")");
                break;
            }
            // ENNN 处理键盘操作
            case 0xe000: {
                switch (opcode & 0x00ff) {
                    // EX9E 如果按下 VX 中存储的键，则跳过下一条指令
                    case 0x009e: {
                        const x = (opcode & 0x0f00) >> 8;
                        const key = this.V[x] ?? 0;
                        if (this.keys[key] === 1) {
                            this.skipInstruction();
                            logger.info("ENNN Skips the next instruction if the key stored in V[" + x + "] is pressed");
                        } else {
                            this.pc += 2;
                        }
                        break;
                    }
                    // EXA1 如果未按下存储在 VX 中的键，则跳过下一条指令
                    case 0x00a1: {
                        const x = (opcode & 0x0f00) >> 8;
                        const key = this.V[x] ?? 0;
                        if (this.keys[key] === 0) {
                            this.skipInstruction();
                            logger.info(
                                "EXA1 Skips the next instruction if the key stored in V[" + x + "] is not pressed",
                            );
                        } else {
                            this.pc += 2;
                        }
                        break;
                    }
                    default:
                        throw new Error("Unexisting Opcode!");
                        break;
                }
                break;
            }
            // FNNN
            case 0xf000: {
                switch (opcode & 0x00ff) {
                    // F000 NNNN 将 16 位立即数装入 I（XO-CHIP）
                    case 0x0000: {
                        const high = this.memory[this.pc + 2] ?? 0;
                        const low = this.memory[this.pc + 3] ?? 0;
                        this.I = (high << 8) | low;
                        this.pc += 4;
                        logger.info("F000 Sets I to 0x" + this.I.toString(16).toUpperCase());
                        break;
                    }
                    // F002 装载音频模式（XO-CHIP）；核心不建模音频，按空操作处理
                    case 0x0002: {
                        this.pc += 2;
                        logger.info("F002 Loads audio pattern (ignored)");
                        break;
                    }
                    // FN01 以位掩码选择绘制平面（XO-CHIP）
                    case 0x0001: {
                        this.planeMask = ((opcode & 0x0f00) >> 8) & 0x3;
                        this.pc += 2;
                        logger.info("FN01 Selects drawing plane mask " + this.planeMask);
                        break;
                    }
                    // FX07 将 VX 设置为延迟计时器的值
                    case 0x0007: {
                        const x = (opcode & 0x0f00) >> 8;
                        this.V[x] = this.delay_timer & 0xff;
                        this.pc += 2;
                        logger.info("FX07 Sets V[" + x + "] " + this.V[x] + " to the value of the delay timer.");
                        break;
                    }
                    // FX0A 等待按键，然后存储在 VX 中
                    case 0x000a: {
                        const x = (opcode & 0x0f00) >> 8;
                        for (let i = 0; i < this.keys.length; i++) {
                            if (this.keys[i] === 1) {
                                this.V[x] = i;
                                this.pc += 2;
                                break;
                            }
                        }
                        logger.info("FX0A Awaiting a key pressed store to V[" + x + "]");
                        break;
                    }
                    // FX15 将延迟计时器设置为 VX
                    case 0x0015: {
                        const x = (opcode & 0x0f00) >> 8;
                        this.delay_timer = (this.V[x] ?? 0) & 0xff;
                        this.pc += 2;
                        logger.info("FX15 Sets the delay timer to V[" + x + "] = " + this.V[x]);
                        break;
                    }
                    // FX18 将声音计时器设置为 VX
                    case 0x0018: {
                        const x = (opcode & 0x0f00) >> 8;
                        this.sound_timer = (this.V[x] ?? 0) & 0xff;
                        this.pc += 2;
                        logger.info("FX18 Sets the sound timer to V[" + x + "] = " + this.sound_timer);
                        break;
                    }
                    // FX30 将 I 设置为大字体字符位置（XO-CHIP）
                    case 0x0030: {
                        const x = (opcode & 0x0f00) >> 8;
                        this.I = 0x0a0 + ((this.V[x] ?? 0) & 0xf) * 10;
                        this.pc += 2;
                        logger.info("FX30 Sets I to large font character 0x" + this.I.toString(16).toUpperCase());
                        break;
                    }
                    // FX29 将 I 设置为字符在 VX 中的 sprite 位置
                    case 0x0029: {
                        const x = (opcode & 0x0f00) >> 8;
                        const character = this.V[x];
                        this.I = this.highResolution ? 0x0a0 + (character ?? 0) * 10 : 0x050 + (character ?? 0) * 5;
                        this.pc += 2;
                        logger.info(
                            "FX29 Setting I to Character V[" +
                                x +
                                "] = " +
                                this.V[x] +
                                " Offset to 0x" +
                                this.I.toString(16).toUpperCase(),
                        );
                        break;
                    }
                    // FX1E 将 VX 加到 I
                    case 0x001e: {
                        const x = (opcode & 0x0f00) >> 8;
                        this.I = (this.I + this.V[x]!) & 0xffff;
                        this.pc += 2;
                        break;
                    }
                    // FX33 存储 VX 的二进制编码十进制表示形式
                    case 0x0033: {
                        const x = (opcode & 0x0f00) >> 8;
                        const value = this.V[x];
                        const hundreds = Math.floor((value ?? 0) / 100);
                        const tens = Math.floor(((value ?? 0) % 100) / 10);
                        const ones = (value ?? 0) % 10;
                        this.memory[this.I] = hundreds;
                        this.memory[this.I + 1] = tens;
                        this.memory[this.I + 2] = ones;
                        this.pc += 2;
                        logger.info(
                            "FX33 Stores the binary-coded decimal representation of V[" +
                                x +
                                "]: " +
                                hundreds +
                                tens +
                                ones,
                        );
                        break;
                    }
                    // FX55 将 V0 到 VX 存储在内存中
                    case 0x0055: {
                        const x = (opcode & 0x0f00) >> 8;
                        for (let i = 0; i <= x; i++) {
                            this.memory[this.I + i] = this.V[i]!;
                        }
                        if (this.quirks.memoryIncrement) this.I = (this.I + x + 1) & 0xffff;
                        this.pc += 2;
                        logger.info("FX55 Stores from V0 to VX (including VX) in memory, starting at address I.");
                        break;
                    }
                    // FX65 使用内存中的值从 V0 填充到 VX（I 保持不变，与 FX55 对称）
                    case 0x0065: {
                        const x = (opcode & 0x0f00) >> 8;
                        for (let i = 0; i <= x; i++) {
                            this.V[i] = this.memory[this.I + i]!;
                        }
                        if (this.quirks.memoryIncrement) this.I = (this.I + x + 1) & 0xffff;
                        this.pc += 2;
                        logger.info(
                            "FX65 Fills from V[0] to V[" +
                                x +
                                "] with values from memory[0x" +
                                (this.I & 0xfff).toString(16).toUpperCase() +
                                "]",
                        );
                        break;
                    }
                    default: {
                        throw new Error("Unsupported Opcode!");
                        break;
                    }
                }
                break;
            }
            default: {
                throw new Error("Unsupported Opcode!");
                break;
            }
        }
    }

    /** 跳过下一条指令；XO-CHIP 的 F000 是 4 字节宽指令，需要整体跳过。 */
    private skipInstruction(): void {
        const high = this.memory[this.pc + 2] ?? 0;
        const low = this.memory[this.pc + 3] ?? 0;
        const next = (high << 8) | low;
        this.pc += next === 0xf000 ? 6 : 4;
    }

    private refreshDisplay(): void {
        for (let i = 0; i < this.display.length; i++) {
            this.display[i] = (this.planes[0]![i] ?? 0) | ((this.planes[1]![i] ?? 0) << 1);
        }
    }

    private scrollUp(amount: number): void {
        const n = Math.max(0, Math.min(amount, this.height));
        if (n === 0) return;
        for (let layer = 0; layer < 2; layer++) {
            if ((this.planeMask & (1 << layer)) === 0) continue;
            const plane = this.planes[layer]!;
            const shift = this.width * n;
            for (let i = 0; i < plane.length; i++) {
                plane[i] = i < plane.length - shift ? (plane[i + shift] ?? 0) : 0;
            }
        }
        this.refreshDisplay();
        this.needRedraw = true;
    }

    private scrollDown(amount: number): void {
        const n = Math.max(0, Math.min(amount, this.height));
        if (n === 0) return;
        for (let layer = 0; layer < 2; layer++) {
            if ((this.planeMask & (1 << layer)) === 0) continue;
            const plane = this.planes[layer]!;
            for (let y = this.height - 1; y >= n; y--) {
                for (let x = 0; x < this.width; x++) {
                    plane[y * this.width + x] = plane[(y - n) * this.width + x] ?? 0;
                }
            }
            for (let y = 0; y < n; y++) {
                for (let x = 0; x < this.width; x++) {
                    plane[y * this.width + x] = 0;
                }
            }
        }
        this.refreshDisplay();
        this.needRedraw = true;
    }

    private scrollRight(): void {
        for (let layer = 0; layer < 2; layer++) {
            if ((this.planeMask & (1 << layer)) === 0) continue;
            const plane = this.planes[layer]!;
            for (let y = 0; y < this.height; y++) {
                for (let x = this.width - 1; x >= 4; x--) {
                    plane[y * this.width + x] = plane[y * this.width + x - 4] ?? 0;
                }
                for (let x = 0; x < 4; x++) {
                    plane[y * this.width + x] = 0;
                }
            }
        }
        this.refreshDisplay();
        this.needRedraw = true;
    }

    private scrollLeft(): void {
        for (let layer = 0; layer < 2; layer++) {
            if ((this.planeMask & (1 << layer)) === 0) continue;
            const plane = this.planes[layer]!;
            for (let y = 0; y < this.height; y++) {
                for (let x = 0; x < this.width - 4; x++) {
                    plane[y * this.width + x] = plane[y * this.width + x + 4] ?? 0;
                }
                for (let x = this.width - 4; x < this.width; x++) {
                    plane[y * this.width + x] = 0;
                }
            }
        }
        this.refreshDisplay();
        this.needRedraw = true;
    }

    /** 导出完整状态；数组均为副本，调用方可安全序列化。 */
    public getState(): ChipState {
        return {
            version: CHIP8_STATE_VERSION,
            memory: Array.from(this.memory),
            v: Array.from(this.V),
            i: this.I,
            pc: this.pc,
            stack: Array.from(this.stack),
            sp: this.stackPointer,
            delayTimer: this.delay_timer,
            soundTimer: this.sound_timer,
            display: Array.from(this.display),
            highResolution: this.highResolution,
            halted: this.halted,
            planeMask: this.planeMask,
            needRedraw: this.needRedraw,
        };
    }

    /**
     * 从存档恢复状态。会校验数组长度与数值范围；恢复后强制重绘。
     */
    public loadState(state: ChipState): void {
        if (!state || !Number.isInteger(state.version) || state.version < 1 || state.version > CHIP8_STATE_VERSION) {
            throw new RangeError(`Unsupported state version: ${String(state?.version)}`);
        }
        const memoryLength = state.version >= 3 ? 65536 : 4096;
        const highResolution = state.version >= 2 && state.highResolution === true;
        const displayLength = highResolution ? 128 * 64 : 64 * 32;
        assertBytes(state.memory, memoryLength, "memory");
        assertBytes(state.v, this.V.length, "v");
        assertBytes(state.display, displayLength, "display");
        assertInt(state.i, 0, 0xffff, "i");
        assertInt(state.pc, 0, 0xffff, "pc");
        assertInt(state.sp, 0, this.stack.length, "sp");
        assertInt(state.delayTimer, 0, 0xff, "delayTimer");
        assertInt(state.soundTimer, 0, 0xff, "soundTimer");
        if (!Array.isArray(state.stack) || state.stack.length !== this.stack.length) {
            throw new RangeError("Invalid stack length");
        }
        for (const value of state.stack) {
            assertInt(value, 0, 0xffff, "stack");
        }

        if (this.soundActive) {
            this.audio?.stopSound?.();
            this.soundActive = false;
        }

        this.memory.fill(0);
        this.memory.set(state.memory);
        this.V.set(state.v);
        this.I = state.i;
        this.pc = state.pc;
        this.stack.set(state.stack);
        this.stackPointer = state.sp;
        this.delay_timer = state.delayTimer;
        this.sound_timer = state.soundTimer;
        this.setHighResolution(highResolution);
        this.display.set(state.display);
        this.planes[0]!.fill(0);
        this.planes[1]!.fill(0);
        for (let i = 0; i < this.display.length; i++) {
            this.planes[0]![i] = (this.display[i] ?? 0) & 1;
            this.planes[1]![i] = ((this.display[i] ?? 0) >> 1) & 1;
        }
        this.halted = state.version >= 2 && state.halted === true;
        this.planeMask = state.version >= 3 && Number.isInteger(state.planeMask) ? state.planeMask & 0x3 : 1;
        // 无论存档里的标记如何，恢复后都必须让宿主重绘
        this.needRedraw = true;
    }

    /**
     * 以 60 Hz 为节拍推进延迟定时器与声音定时器。
     * 由宿主按固定频率调用，与 `run()` 执行多少条指令无关。
     */
    public tickTimers(): void {
        if (this.sound_timer === 0) {
            if (this.soundActive) {
                this.audio?.stopSound?.();
                this.soundActive = false;
            }
        } else {
            if (!this.soundActive) {
                this.audio?.playSound();
                this.soundActive = true;
            }
            this.sound_timer--;
            if (this.sound_timer === 0) {
                this.audio?.stopSound?.();
                this.soundActive = false;
            }
        }

        if (this.delay_timer > 0) {
            this.delay_timer--;
        }
    }

    /** 合并更新 quirk 配置（只覆盖传入的字段）。 */
    public setQuirks(quirks: Partial<Quirks>): void {
        this.quirks = { ...this.quirks, ...quirks };
    }

    /** 读取当前 quirk 配置的副本。 */
    public getQuirks(): Readonly<Quirks> {
        return { ...this.quirks };
    }

    /** 切换 64×32 / 128×64 显示模式；切换时清空显存并请求重绘。 */
    public setHighResolution(high: boolean): void {
        if (this.highResolution === high) return;
        this.highResolution = high;
        this.width = high ? 128 : 64;
        this.height = high ? 64 : 32;
        const size = this.width * this.height;
        this.display = new Uint8Array(size);
        this.planes = [new Uint8Array(size), new Uint8Array(size)];
        this.needRedraw = true;
    }

    public isHighResolution(): boolean {
        return this.highResolution;
    }

    /** 当前 XO-CHIP 绘制平面位掩码（bit0/bit1）。 */
    public getPlaneMask(): number {
        return this.planeMask;
    }

    public getWidth(): number {
        return this.width;
    }

    public getHeight(): number {
        return this.height;
    }

    /** 00FD 后为 true，宿主可据此暂停。 */
    public isHalted(): boolean {
        return this.halted;
    }

    public getFrameBuffer(): Uint8Array {
        return this.display;
    }

    /** 返回内存副本，供调试/反汇编使用。 */
    public getMemory(): Uint8Array {
        return this.memory.slice();
    }

    public isNeedRedraw(): boolean {
        return this.needRedraw;
    }

    public removeDrawFlag(): void {
        this.needRedraw = false;
    }

    /**
     * 复位模拟器后，把一段 ROM 数据装载到 0x200（CHIP-8 程序起始地址）。
     * 核心不负责 IO，ROM 的获取（fetch / fs）由宿主完成。
     */
    public loadRom(rom: Uint8Array): void {
        const maxSize = this.memory.length - 0x200;
        if (rom.length > maxSize) {
            throw new RangeError(`ROM is too large: ${rom.length} bytes (max ${maxSize})`);
        }
        this.reset();
        this.memory.set(rom, 0x200);
    }

    public loadFontset(): void {
        for (let i = 0; i < ChipData.fontset.length; i++) {
            this.memory[0x50 + i] = ChipData.fontset[i]!;
        }
        for (let i = 0; i < ChipData.highFontset.length; i++) {
            this.memory[0xa0 + i] = ChipData.highFontset[i]!;
        }
    }

    public setKeyBuffer(keyBuffer: number[]): void {
        for (let i = 0; i < this.keys.length; i++) {
            this.keys[i] = keyBuffer[i]!;
        }
    }

    // 添加一个方法来设置单个按键状态
    public setKey(key: number, pressed: boolean): void {
        if (key >= 0 && key < 16) {
            this.keys[key] = pressed ? 1 : 0;
        }
    }

    // 添加一个方法来获取当前 PC 值（用于调试）
    public getPC(): number {
        return this.pc;
    }

    // 添加一个方法来获取寄存器值（用于调试）
    public getRegisters(): Uint8Array {
        return this.V;
    }

    // 添加一个方法来获取 I 寄存器值（用于调试）
    public getI(): number {
        return this.I;
    }
}

function assertInt(value: unknown, min: number, max: number, name: string): asserts value is number {
    if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
        throw new RangeError(`Invalid ${name}: ${String(value)}`);
    }
}

function assertBytes(value: unknown, length: number, name: string): asserts value is number[] {
    if (!Array.isArray(value) || value.length !== length) {
        throw new RangeError(`Invalid ${name} length`);
    }
    for (const item of value) {
        assertInt(item, 0, 0xff, name);
    }
}
