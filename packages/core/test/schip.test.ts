import { describe, expect, it } from "vitest";
import { Chip } from "../src/index";

function load(bytes: number[]): Chip {
    const chip = new Chip();
    chip.loadRom(new Uint8Array(bytes));
    return chip;
}

function step(chip: Chip, count: number): void {
    for (let i = 0; i < count; i++) chip.run();
}

function pixel(chip: Chip, x: number, y: number): number {
    return chip.getFrameBuffer()[y * chip.getWidth() + x] ?? -1;
}

describe("SCHIP", () => {
    it("switches between 64×32 and 128×64 display modes", () => {
        const chip = load([0x00, 0xff, 0x00, 0xfe]);
        expect(chip.getWidth()).toBe(64);
        expect(chip.getHeight()).toBe(32);

        chip.run();
        expect(chip.isHighResolution()).toBe(true);
        expect(chip.getWidth()).toBe(128);
        expect(chip.getHeight()).toBe(64);
        expect(chip.getFrameBuffer().length).toBe(128 * 64);
        expect(chip.isNeedRedraw()).toBe(true);

        chip.run();
        expect(chip.isHighResolution()).toBe(false);
        expect(chip.getWidth()).toBe(64);
        expect(chip.getHeight()).toBe(32);
        expect(chip.getFrameBuffer().length).toBe(64 * 32);
    });

    it("scrolls down, right and left", () => {
        // 0x00FF, V0=0, V1=0, I=0x210, draw 1 row, scroll down 1, right 4, left 4
        const program = [
            0x00, 0xff,
            0x60, 0x00,
            0x61, 0x00,
            0xa2, 0x10,
            0xd0, 0x11,
            0x00, 0xc1,
            0x00, 0xfb,
            0x00, 0xfc,
        ];
        const bytes = [...program, 0x80];
        const chip = load(bytes);

        // 画在 (0,0)，向下滚动 1 像素后到 (0,1)
        step(chip, 6);
        expect(pixel(chip, 0, 0)).toBe(0);
        expect(pixel(chip, 0, 1)).toBe(1);

        // 向右滚动 4 像素
        chip.run();
        expect(pixel(chip, 0, 1)).toBe(0);
        expect(pixel(chip, 4, 1)).toBe(1);

        // 向左滚动 4 像素回到原处
        chip.run();
        expect(pixel(chip, 0, 1)).toBe(1);
        expect(pixel(chip, 4, 1)).toBe(0);
    });

    it("draws 16×16 sprites with DXY0", () => {
        const program = [
            0x00, 0xff,
            0x60, 0x00,
            0x61, 0x00,
            0xa2, 0x10,
            0xd0, 0x10,
        ];
        const sprite = new Array(32).fill(0);
        sprite[0] = 0x80;
        sprite[1] = 0x01;
        const bytes = [...program, ...new Array(16 - program.length).fill(0), ...sprite];
        const chip = load(bytes);

        step(chip, program.length / 2);
        expect(pixel(chip, 0, 0)).toBe(1);
        expect(pixel(chip, 15, 0)).toBe(1);
        expect(pixel(chip, 1, 0)).toBe(0);
        expect(chip.getRegisters()[0xF]).toBe(0);
    });

    it("points FX29 at the low/high resolution font", () => {
        const low = load([0x60, 0x0a, 0xf0, 0x29]);
        step(low, 2);
        expect(low.getI()).toBe(0x50 + 0x0a * 5);

        const high = load([0x00, 0xff, 0x60, 0x0a, 0xf0, 0x29]);
        step(high, 3);
        expect(high.getI()).toBe(0xa0 + 0x0a * 10);
        const memory = high.getMemory();
        expect(memory.slice(high.getI(), high.getI() + 10).some((byte) => byte !== 0)).toBe(true);
    });

    it("halts on 00FD and reset clears the halt", () => {
        const chip = load([0x00, 0xfd, 0x60, 0x01]);
        chip.run();
        expect(chip.isHalted()).toBe(true);
        expect(chip.getPC()).toBe(0x202);

        chip.run();
        expect(chip.getRegisters()[0]).toBe(0);

        chip.reset();
        expect(chip.isHalted()).toBe(false);
        expect(chip.isHighResolution()).toBe(false);
    });
});
