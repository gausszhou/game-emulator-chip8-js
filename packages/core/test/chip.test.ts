import { describe, expect, it } from "vitest";
import { Chip } from "../src/index";

const PROGRAM_START = 0x200;

function load(...bytes: number[]): Chip {
    const chip = new Chip();
    chip.loadRom(new Uint8Array(bytes));
    return chip;
}

function step(chip: Chip, times: number): void {
    for (let i = 0; i < times; i++) {
        chip.run();
    }
}

describe("Chip.loadRom", () => {
    it("装载程序到 0x200 并复位 PC", () => {
        const chip = load(0x60, 0x05);
        expect(chip.getPC()).toBe(PROGRAM_START);
        // loadRom 会复位并清空显存，需要宿主重绘
        expect(chip.isNeedRedraw()).toBe(true);
    });

    it("reset 清空寄存器、显存与栈", () => {
        const chip = load(0xa0, 0x50, 0x60, 0x05, 0x61, 0x05, 0xd1, 0x15);
        step(chip, 4);
        expect(chip.getFrameBuffer().some((pixel) => pixel === 1)).toBe(true);

        chip.reset();
        expect(chip.getPC()).toBe(PROGRAM_START);
        expect(chip.getI()).toBe(0);
        expect(chip.getRegisters().every((value) => value === 0)).toBe(true);
        expect(chip.getFrameBuffer().every((pixel) => pixel === 0)).toBe(true);
        expect(chip.isNeedRedraw()).toBe(true);
    });

    it("loadRom 会清空上一个程序的状态", () => {
        const chip = load(0x60, 0xaa);
        step(chip, 1);
        expect(chip.getRegisters()[0]).toBe(0xaa);

        chip.loadRom(new Uint8Array([0x61, 0xbb]));
        expect(chip.getRegisters().every((value) => value === 0)).toBe(true);
        step(chip, 1);
        expect(chip.getRegisters()[1]).toBe(0xbb);
    });

    it("拒绝超过内存上限的 ROM", () => {
        const chip = new Chip();
        expect(() => chip.loadRom(new Uint8Array(65536 - 0x200 + 1))).toThrow(RangeError);
    });
});

describe("Chip 指令执行", () => {
    it("6XNN / 7XNN 写入寄存器并做 8 位截断", () => {
        const chip = load(0x60, 0xfe, 0x70, 0x03); // V0 = 0xFE; V0 += 0x03
        step(chip, 2);
        expect(chip.getRegisters()[0]).toBe(0x01);
        expect(chip.getPC()).toBe(PROGRAM_START + 4);
    });

    it("8XY5 / 8XY7 在 VX == VY 时视为无借位", () => {
        const sub = load(0x60, 0x05, 0x61, 0x05, 0x80, 0x15); // V0 -= V1
        step(sub, 3);
        expect(sub.getRegisters()[0]).toBe(0x00);
        expect(sub.getRegisters()[0x0f]).toBe(1);

        const rsub = load(0x60, 0x05, 0x61, 0x05, 0x80, 0x17); // V0 = V1 - V0
        step(rsub, 3);
        expect(rsub.getRegisters()[0]).toBe(0x00);
        expect(rsub.getRegisters()[0x0f]).toBe(1);
    });

    it("8XY6 / 8XYE 移位并把移出的位写入 VF", () => {
        const shr = load(0x60, 0x03, 0x80, 0x06);
        step(shr, 2);
        expect(shr.getRegisters()[0]).toBe(0x01);
        expect(shr.getRegisters()[0x0f]).toBe(1);

        const shl = load(0x60, 0x81, 0x80, 0x0e);
        step(shl, 2);
        expect(shl.getRegisters()[0]).toBe(0x02);
        expect(shl.getRegisters()[0x0f]).toBe(1);

        const noCarry = load(0x60, 0x40, 0x80, 0x0e);
        step(noCarry, 2);
        expect(noCarry.getRegisters()[0]).toBe(0x80);
        expect(noCarry.getRegisters()[0x0f]).toBe(0);
    });

    it("DXYN 绘制 sprite 并置位重绘标记", () => {
        // I = 字符 '0' 的字体地址；在 (5,5) 画 5 行
        const chip = load(0xa0, 0x50, 0x60, 0x05, 0x61, 0x05, 0xd1, 0x15);
        step(chip, 4);
        expect(chip.getI()).toBe(0x50);
        expect(chip.isNeedRedraw()).toBe(true);
        expect(chip.getFrameBuffer()[5 * 64 + 5]).toBe(1);
        chip.removeDrawFlag();
        expect(chip.isNeedRedraw()).toBe(false);
    });

    it("00E0 清空显示缓冲", () => {
        const chip = load(0xa0, 0x50, 0x60, 0x05, 0x61, 0x05, 0xd1, 0x15, 0x00, 0xe0);
        step(chip, 5);
        expect(chip.getFrameBuffer().every((pixel) => pixel === 0)).toBe(true);
    });

    it("FX29 将 I 指向 VX 对应字符的字体数据", () => {
        const chip = load(0x60, 0x0a, 0xf0, 0x29);
        step(chip, 2);
        expect(chip.getI()).toBe(0x50 + 0x0a * 5);
    });

    it("2NNN / 00EE 正确压栈并返回 CALL 之后", () => {
        const chip = load(
            0x22,
            0x06, // 0x200: CALL 0x206
            0x60,
            0x01, // 0x202: V0 = 1（返回后执行）
            0x00,
            0x00, // 0x204: 空操作
            0x00,
            0xee, // 0x206: RET
        );
        step(chip, 1);
        expect(chip.getPC()).toBe(0x206);

        step(chip, 2);
        expect(chip.getRegisters()[0]).toBe(0x01);
        expect(chip.getPC()).toBe(0x204);
    });

    it("00EE 在空栈上抛出错误", () => {
        const chip = load(0x00, 0xee);
        expect(() => chip.run()).toThrow(/Stack underflow/);
    });

    it("BNNN 只跳转，不压栈", () => {
        const chip = load(
            0xb2,
            0x06, // 0x200: JP V0 + 0x206，V0 = 0
            0x00,
            0x00,
            0x00,
            0x00,
            0x00,
            0xee, // 0x206: RET（若 BNNN 误压栈则不会报错）
        );
        step(chip, 1);
        expect(chip.getPC()).toBe(0x206);
        expect(() => chip.run()).toThrow(/Stack underflow/);
    });

    it("0NNN 作为空操作跳过，PC 正常前进", () => {
        const chip = load(0x01, 0x23); // SYS 0x123
        step(chip, 1);
        expect(chip.getPC()).toBe(PROGRAM_START + 2);
    });

    it("FX55 / FX65 读写内存且不修改 I", () => {
        const chip = load(
            0x60,
            0xaa,
            0x61,
            0xbb,
            0xa3,
            0x00, // I = 0x300
            0xf1,
            0x55, // 存 V0、V1
            0xa3,
            0x00, // 重置 I
            0x60,
            0x00,
            0x61,
            0x00,
            0xf1,
            0x65, // 读回 V0、V1
        );
        step(chip, 8);
        expect(chip.getRegisters()[0]).toBe(0xaa);
        expect(chip.getRegisters()[1]).toBe(0xbb);
        expect(chip.getI()).toBe(0x300);
    });

    it("FX18 只设置声音计时器，由 tickTimers 按 60 Hz 驱动", () => {
        const events: string[] = [];
        const chip = load(0x60, 0x02, 0xf0, 0x18);
        chip.linkAudio({
            playSound: () => events.push("play"),
            stopSound: () => events.push("stop"),
        });

        step(chip, 2);
        expect(events).toEqual([]);

        chip.tickTimers(); // ST 2 -> 1，开始发声
        chip.tickTimers(); // ST 1 -> 0，停止发声
        expect(events).toEqual(["play", "stop"]);
    });

    it("FX15 / FX07 读写延迟定时器，且只在 tickTimers 时递减", () => {
        const chip = load(
            0x60,
            0x03, // V0 = 3
            0xf0,
            0x15, // DT = 3
            0xf0,
            0x07, // V0 = DT
            0xf0,
            0x07, // V0 = DT
            0xf0,
            0x07, // V0 = DT
        );

        step(chip, 3);
        expect(chip.getRegisters()[0]).toBe(3);

        chip.tickTimers();
        step(chip, 1);
        expect(chip.getRegisters()[0]).toBe(2);

        chip.tickTimers();
        chip.tickTimers();
        step(chip, 1);
        expect(chip.getRegisters()[0]).toBe(0);
    });

    it("FX18 设为 0 时在下一个 tick 停止发声", () => {
        const events: string[] = [];
        const chip = load(
            0x60,
            0x02,
            0xf0,
            0x18, // ST = 2
            0x60,
            0x00,
            0xf0,
            0x18, // ST = 0
        );
        chip.linkAudio({
            playSound: () => events.push("play"),
            stopSound: () => events.push("stop"),
        });

        step(chip, 2);
        chip.tickTimers();
        expect(events).toEqual(["play"]);

        step(chip, 2);
        chip.tickTimers();
        expect(events).toEqual(["play", "stop"]);
    });
});
