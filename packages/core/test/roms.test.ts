import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { Chip } from "../src/index";

const PROGRAMS = new URL("../../../apps/web/public/programs/", import.meta.url);
const ROM_NAMES = ["pong2", "invaders", "tetris"] as const;
const CYCLES = 5000;

/** 固定 Math.random 后，各 ROM 运行 5000 条指令的显存快照 */
const SNAPSHOTS = {
    pong2: { lit: 214, hash: "752780eb" },
    invaders: { lit: 565, hash: "5b478ece" },
    tetris: { lit: 78, hash: "7ca49f37" },
} as const;

function loadRom(name: (typeof ROM_NAMES)[number]): Chip {
    const chip = new Chip();
    chip.loadRom(new Uint8Array(readFileSync(new URL(`${name}.c8`, PROGRAMS))));
    return chip;
}

function fnv1a(bytes: Uint8Array): string {
    let hash = 0x811c9dc5;
    for (const byte of bytes) {
        hash ^= byte;
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, "0");
}

describe("内置 ROM 冒烟测试", () => {
    for (const name of ROM_NAMES) {
        it(`${name} 装载并运行 ${CYCLES} 条指令`, () => {
            const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
            try {
                const chip = loadRom(name);
                expect(chip.getPC()).toBe(0x200);
                expect(chip.getFrameBuffer().every((pixel) => pixel === 0)).toBe(true);

                for (let i = 0; i < CYCLES; i++) {
                    chip.run();
                }

                const frame = chip.getFrameBuffer();
                const lit = frame.reduce((sum, pixel) => sum + pixel, 0);
                expect(lit).toBe(SNAPSHOTS[name].lit);
                expect(fnv1a(frame)).toBe(SNAPSHOTS[name].hash);
                expect(chip.getPC()).toBeGreaterThanOrEqual(0x200);
                expect(chip.getPC()).toBeLessThan(0x1000);
            } finally {
                random.mockRestore();
            }
        });
    }
});
