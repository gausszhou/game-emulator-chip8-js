import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { Chip } from "../src/index";

const ROM_DIR = new URL("./fixtures/roms/", import.meta.url);
const CYCLES = 10_000;

/** 公共测试 ROM 运行 10000 条指令后的稳定画面快照 */
const CASES = [
    {
        name: "corax-test-opcode",
        pc: 0x3dc,
        lit: 626,
        hash: "20bcd3b1",
    },
    {
        name: "metteo-chip8-test-rom",
        pc: 0x276,
        lit: 24,
        hash: "51119f0d",
    },
] as const;

function fnv1a(bytes: Uint8Array): string {
    let hash = 0x811c9dc5;
    for (const byte of bytes) {
        hash ^= byte;
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, "0");
}

describe("公共测试 ROM 兼容性", () => {
    for (const item of CASES) {
        it(`${item.name} 运行 ${CYCLES} 条指令无异常并保持画面`, () => {
            const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
            try {
                const chip = new Chip();
                chip.loadRom(new Uint8Array(readFileSync(new URL(`${item.name}.ch8`, ROM_DIR))));

                for (let i = 0; i < CYCLES; i++) {
                    chip.run();
                }

                const frame = chip.getFrameBuffer();
                expect(chip.getPC()).toBe(item.pc);
                expect(frame.reduce((sum, pixel) => sum + pixel, 0)).toBe(item.lit);
                expect(fnv1a(frame)).toBe(item.hash);
            } finally {
                random.mockRestore();
            }
        });
    }
});
