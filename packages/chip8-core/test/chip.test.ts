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
        expect(chip.isNeedRedraw()).toBe(false);
    });

    it("拒绝超过内存上限的 ROM", () => {
        const chip = new Chip();
        expect(() => chip.loadRom(new Uint8Array(4096 - 0x200 + 1))).toThrow(RangeError);
    });
});

describe("Chip 指令执行", () => {
    it("6XNN / 7XNN 写入寄存器并做 8 位截断", () => {
        const chip = load(0x60, 0xfe, 0x70, 0x03); // V0 = 0xFE; V0 += 0x03
        step(chip, 2);
        expect(chip.getRegisters()[0]).toBe(0x01);
        expect(chip.getPC()).toBe(PROGRAM_START + 4);
    });

    it("DXYN 绘制 sprite 并置位重绘标记", () => {
        // I = 字符 '0' 的字体地址；V0 = V1 = 5；在 (5,5) 画 5 行
        const chip = load(
            0xa0, 0x50,
            0x60, 0x05,
            0x61, 0x05,
            0xd1, 0x15,
        );
        step(chip, 4);
        expect(chip.getI()).toBe(0x50);
        expect(chip.isNeedRedraw()).toBe(true);
        expect(chip.getFrameBuffer()[5 * 64 + 5]).toBe(1);
        chip.removeDrawFlag();
        expect(chip.isNeedRedraw()).toBe(false);
    });

    it("00E0 清空显示缓冲", () => {
        const chip = load(
            0xa0, 0x50,
            0x60, 0x05,
            0x61, 0x05,
            0xd1, 0x15,
            0x00, 0xe0,
        );
        step(chip, 5);
        expect(chip.getFrameBuffer().every((pixel) => pixel === 0)).toBe(true);
    });

    it("FX29 将 I 指向 VX 对应字符的字体数据", () => {
        const chip = load(0x60, 0x0a, 0xf0, 0x29);
        step(chip, 2);
        expect(chip.getI()).toBe(0x50 + 0x0a * 5);
    });
});
