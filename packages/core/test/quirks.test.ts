import { describe, expect, it } from "vitest";
import { Chip, DEFAULT_QUIRKS, type Quirks } from "../src/index";

function load(quirks: Partial<Quirks>, ...bytes: number[]): Chip {
    const chip = new Chip(quirks);
    chip.loadRom(new Uint8Array(bytes));
    return chip;
}

function step(chip: Chip, times: number): void {
    for (let i = 0; i < times; i++) {
        chip.run();
    }
}

function reg(chip: Chip, index: number): number {
    return chip.getRegisters()[index]!;
}

describe("quirk 配置", () => {
    it("默认关闭全部 quirk，setQuirks 支持增量合并", () => {
        const chip = new Chip();
        expect(chip.getQuirks()).toEqual(DEFAULT_QUIRKS);

        chip.setQuirks({ clipSprites: true });
        expect(chip.getQuirks()).toEqual({ ...DEFAULT_QUIRKS, clipSprites: true });

        chip.setQuirks({ vfReset: true });
        expect(chip.getQuirks()).toEqual({ ...DEFAULT_QUIRKS, clipSprites: true, vfReset: true });

        const copy = chip.getQuirks() as Quirks;
        copy.vfReset = false;
        expect(chip.getQuirks().vfReset).toBe(true);
    });

    it("vfReset：8XY1/2/3 后把 VF 清零", () => {
        const program = [
            0x6f, 0x01, // VF = 1
            0x60, 0x01,
            0x61, 0x02,
            0x80, 0x11, // V0 |= V1
        ];
        const original = load({}, ...program);
        step(original, 4);
        expect(reg(original, 0)).toBe(0x03);
        expect(reg(original, 0x0f)).toBe(1);

        const ch48 = load({ vfReset: true }, ...program);
        step(ch48, 4);
        expect(reg(ch48, 0)).toBe(0x03);
        expect(reg(ch48, 0x0f)).toBe(0);
    });

    it("shiftUsesVY：8XY6/8XYE 从 VY 取值", () => {
        const shr = load(
            { shiftUsesVY: true },
            0x60, 0x04,
            0x61, 0x02,
            0x80, 0x16,
        );
        step(shr, 3);
        expect(reg(shr, 0)).toBe(0x01);
        expect(reg(shr, 0x0f)).toBe(0);

        const shl = load(
            { shiftUsesVY: true },
            0x60, 0x01,
            0x61, 0x02,
            0x80, 0x1e,
        );
        step(shl, 3);
        expect(reg(shl, 0)).toBe(0x04);
        expect(reg(shl, 0x0f)).toBe(0);
    });

    it("memoryIncrement：FX55/FX65 后 I 增加 X + 1", () => {
        const store = load(
            { memoryIncrement: true },
            0x60, 0x01,
            0x61, 0x02,
            0xa3, 0x00,
            0xf1, 0x55,
        );
        step(store, 4);
        expect(store.getI()).toBe(0x302);

        const read = load(
            { memoryIncrement: true },
            0xa3, 0x00,
            0xf1, 0x65,
        );
        step(read, 2);
        expect(read.getI()).toBe(0x302);
    });

    it("jumpUsesVX：BNNN 使用 BXNN 中的 VX 作为基址", () => {
        const program = [
            0x60, 0x01, // V0 = 1
            0x61, 0x05, // V1 = 5
            0xb1, 0x00, // BXNN：默认跳到 0x101，quirk 跳到 0x105
        ];
        const original = load({}, ...program);
        step(original, 3);
        expect(original.getPC()).toBe(0x101);

        const ch48 = load({ jumpUsesVX: true }, ...program);
        step(ch48, 3);
        expect(ch48.getPC()).toBe(0x105);
    });

    it("clipSprites：DXYN 越界时裁剪", () => {
        const chip = load(
            { clipSprites: true },
            0xa2, 0x08,
            0x60, 0x3f,
            0x61, 0x1f,
            0xd0, 0x11,
            0xc0, 0x00,
        );
        step(chip, 4);
        expect(chip.getFrameBuffer()[31 * 64 + 63]).toBe(1);
        expect(chip.getFrameBuffer()[31 * 64 + 0]).toBe(0);
    });
});
