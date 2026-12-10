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

function programWithSprite(program: number[], sprite: number[]): number[] {
    const padding = new Array(Math.max(0, 32 - program.length)).fill(0);
    return [...program, ...padding, ...sprite];
}

describe("XO-CHIP", () => {
    it("has 64 KB memory and loads F000 NNNN as a 16-bit address", () => {
        const chip = load([0xf0, 0x00, 0xab, 0xcd, 0x60, 0x01]);
        expect(chip.getMemory().length).toBe(65536);
        expect(() => new Chip().loadRom(new Uint8Array(65024))).not.toThrow();
        expect(() => new Chip().loadRom(new Uint8Array(65025))).toThrow(/too large/i);

        chip.run();
        expect(chip.getI()).toBe(0xabcd);
        expect(chip.getPC()).toBe(0x204);

        chip.run();
        expect(chip.getRegisters()[0]).toBe(1);
    });

    it("writes to memory above 0xFFF", () => {
        const chip = load([0xf0, 0x00, 0x10, 0x00, 0x60, 0x7b, 0xf0, 0x33]);
        step(chip, 3);
        const memory = chip.getMemory();
        expect(memory[0x1000]).toBe(1);
        expect(memory[0x1001]).toBe(2);
        expect(memory[0x1002]).toBe(3);
    });

    it("draws into the selected plane bitmask", () => {
        const program = [0x00, 0xff, 0x60, 0x00, 0x61, 0x00, 0xa2, 0x20, 0xf1, 0x01, 0xd0, 0x11, 0xf2, 0x01, 0xd0, 0x11, 0x00, 0xe0, 0x00, 0xfd];
        const chip = load(programWithSprite(program, [0x80]));
        step(chip, 8);
        expect(chip.getFrameBuffer()[0]).toBe(3);

        // 只选中 plane 1 时 CLS 不影响 plane 0
        step(chip, 2);
        expect(chip.getFrameBuffer()[0]).toBe(1);
        expect(chip.isHalted()).toBe(true);
    });

    it("draws both planes from consecutive sprite data", () => {
        const program = [0x00, 0xff, 0x60, 0x00, 0x61, 0x00, 0xa2, 0x20, 0xf3, 0x01, 0xd0, 0x11, 0x00, 0xfd];
        const chip = load(programWithSprite(program, [0x80, 0x40]));
        step(chip, 6);
        expect(chip.getFrameBuffer()[0]).toBe(1);
        expect(chip.getFrameBuffer()[1]).toBe(2);
    });

    it("scrolls only the selected plane", () => {
        const program = [0x00, 0xff, 0x60, 0x00, 0x61, 0x00, 0xa2, 0x20, 0xf3, 0x01, 0xd0, 0x11, 0xf1, 0x01, 0x00, 0xfb, 0x00, 0xfd];
        const chip = load(programWithSprite(program, [0x80, 0x40]));
        step(chip, 8);
        expect(chip.getFrameBuffer()[4]).toBe(1);
        expect(chip.getFrameBuffer()[1]).toBe(2);
    });

    it("saves and loads register ranges with 5XY2/5XY3", () => {
        const chip = load([
            0x60, 0x01, 0x61, 0x02, 0x62, 0x03,
            0xf0, 0x00, 0x03, 0x00,
            0x50, 0x12,
            0x60, 0x00, 0x61, 0x00,
            0x50, 0x13,
            0x00, 0xfd,
        ]);
        step(chip, 10);
        expect(chip.getMemory()[0x300]).toBe(1);
        expect(chip.getMemory()[0x301]).toBe(2);
        expect(chip.getRegisters()[0]).toBe(1);
        expect(chip.getRegisters()[1]).toBe(2);
    });

    it("saves descending ranges in reverse order", () => {
        const chip = load([
            0x60, 0x01, 0x61, 0x02, 0x62, 0x03,
            0xf0, 0x00, 0x03, 0x00,
            0x52, 0x12,
            0x00, 0xfd,
        ]);
        step(chip, 5);
        expect(chip.getMemory()[0x300]).toBe(3);
        expect(chip.getMemory()[0x301]).toBe(2);
    });

    it("scrolls up, ignores audio pattern loads and resolves the large font", () => {
        const bytes = new Uint8Array(33);
        bytes.set([0x00, 0xff, 0x60, 0x00, 0x61, 0x01, 0xa2, 0x20, 0xd0, 0x11, 0x00, 0xd1, 0x00, 0xfd], 0);
        bytes[32] = 0x80;
        const scroll = new Chip();
        scroll.loadRom(bytes);
        step(scroll, 7);
        expect(scroll.getFrameBuffer()[0]).toBe(1);

        const audio = load([0xf0, 0x02, 0x60, 0x01]);
        step(audio, 2);
        expect(audio.getPC()).toBe(0x204);
        expect(audio.getRegisters()[0]).toBe(1);

        const font = load([0x60, 0x0a, 0xf0, 0x30]);
        step(font, 2);
        expect(font.getI()).toBe(0xa0 + 0x0a * 10);
    });

    it("skips a whole F000 double-wide instruction", () => {
        const chip = load([0x60, 0x00, 0x30, 0x00, 0xf0, 0x00, 0x12, 0x34, 0x61, 0x01, 0x00, 0xfd]);
        step(chip, 4);
        expect(chip.getRegisters()[1]).toBe(1);
        expect(chip.getI()).toBe(0);
        expect(chip.isHalted()).toBe(true);
    });

    it("round-trips plane mask and 64 KB memory through state", () => {
        const chip = load([0x00, 0xff, 0x60, 0x00, 0x61, 0x00, 0xa2, 0x20, 0xf3, 0x01, 0xd0, 0x11]);
        const bytes = programWithSprite([0x00, 0xff, 0x60, 0x00, 0x61, 0x00, 0xa2, 0x20, 0xf3, 0x01, 0xd0, 0x11], [0x80, 0x40]);
        chip.loadRom(new Uint8Array(bytes));
        step(chip, 6);
        const saved = chip.getState();
        expect(saved.memory.length).toBe(65536);
        expect(saved.planeMask).toBe(3);
        expect(saved.display[0]).toBe(1);
        expect(saved.display[1]).toBe(2);

        const restored = new Chip();
        restored.loadState(saved);
        expect(restored.getPlaneMask()).toBe(3);
        expect(restored.getFrameBuffer()[0]).toBe(1);
        expect(restored.getFrameBuffer()[1]).toBe(2);
    });
});
