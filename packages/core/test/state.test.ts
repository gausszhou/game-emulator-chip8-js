import { describe, expect, it } from "vitest";
import { CHIP8_STATE_VERSION, Chip, type ChipState } from "../src/index";

function program(): Chip {
    const chip = new Chip();
    chip.loadRom(
        new Uint8Array([
            0x60,
            0x05, // V0 = 5
            0x61,
            0x00, // V1 = 0
            0xa0,
            0x50, // I = 0x50 (fontset)
            0xd0,
            0x11, // draw 1-line sprite at (5, 0)
            0x22,
            0x20, // call 0x220 -> stack push
            0xf0,
            0x15, // delay timer = V0
            0xf1,
            0x18, // sound timer = V1
        ]),
    );
    for (let i = 0; i < 7; i++) chip.run();
    chip.removeDrawFlag();
    return chip;
}

describe("Chip state", () => {
    it("round-trips memory, registers, stack, timers and display", () => {
        const chip = program();
        const saved = chip.getState();
        expect(saved.version).toBe(CHIP8_STATE_VERSION);
        expect(saved.pc).toBe(0x224);
        expect(saved.stack[0]).toBe(0x20a);
        expect(saved.display.some((pixel) => pixel === 1)).toBe(true);

        const restored = new Chip();
        restored.loadState(saved);
        const actual = restored.getState();

        expect({ ...actual, needRedraw: false }).toEqual({
            ...saved,
            needRedraw: false,
        });
        expect(restored.isNeedRedraw()).toBe(true);
    });

    it("restores state even when the target VM had already run", () => {
        const saved = program().getState();
        const target = new Chip();
        target.loadRom(new Uint8Array([0x60, 0xff, 0x61, 0xff, 0x12, 0x00]));
        target.run();

        target.loadState(saved);
        expect(target.getPC()).toBe(0x224);
        expect(target.getRegisters()[0]).toBe(5);
        expect(target.getRegisters()[1]).toBe(0);
        expect(target.getI()).toBe(0x50);
    });

    it("round-trips high-resolution display and halt state", () => {
        const chip = new Chip();
        chip.loadRom(new Uint8Array([0x00, 0xff, 0x00, 0xfd]));
        chip.run();
        chip.run();
        const saved = chip.getState();
        expect(saved.highResolution).toBe(true);
        expect(saved.halted).toBe(true);
        expect(saved.display.length).toBe(128 * 64);

        const restored = new Chip();
        restored.loadState(saved);
        expect(restored.isHighResolution()).toBe(true);
        expect(restored.isHalted()).toBe(true);
        expect(restored.getWidth()).toBe(128);
        expect(restored.getHeight()).toBe(64);
        expect({ ...restored.getState(), needRedraw: false }).toEqual({
            ...saved,
            needRedraw: false,
        });
    });

    it("migrates a v2 state with 4 KB memory", () => {
        const base = program().getState();
        const legacy = {
            ...base,
            version: 2,
            memory: base.memory.slice(0, 4096),
        } as unknown as ChipState;
        const restored = new Chip();
        restored.loadState(legacy);
        expect(restored.getMemory().length).toBe(65536);
        expect(restored.getPC()).toBe(base.pc);
        expect(restored.getPlaneMask()).toBe(1);
    });

    it("rejects unsupported versions and malformed fields", () => {
        const base = program().getState();
        expect(() => new Chip().loadState({ ...base, version: 4 })).toThrow(/version/i);
        expect(() => new Chip().loadState({ ...base, memory: base.memory.slice(1) })).toThrow(/memory length/i);
        expect(() => new Chip().loadState({ ...base, v: [...base.v.slice(1), 256] })).toThrow(/Invalid v/);
        expect(() => new Chip().loadState({ ...base, stack: base.stack.slice(1) })).toThrow(/stack length/i);
        expect(() => new Chip().loadState({ ...base, display: base.display.slice(1) })).toThrow(/display length/i);
        expect(() => new Chip().loadState({ ...base, i: 0x10000 })).toThrow(/Invalid i/);
        expect(() => new Chip().loadState({ ...base, sp: 17 })).toThrow(/Invalid sp/);
    });
});
