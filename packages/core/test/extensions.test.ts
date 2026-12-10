import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Chip } from "../src/index";

interface RomCase {
    name: string;
    cycles: number;
    pc: number;
    i: number;
    width: number;
    height: number;
    hash: string;
    pixels: [number, number, number, number];
}

const CASES: RomCase[] = [
    {
        // Octo 的 XO-CHIP 测试：长地址、plane 3、5XY3、滚动、颜色
        name: "xotest-octo.ch8",
        cycles: 6000,
        pc: 0x25e,
        i: 0x82,
        width: 64,
        height: 32,
        hash: "369b4aed",
        pixels: [1849, 51, 109, 39],
    },
    {
        // Octo 的 SuperChip 大字体测试：hires、FX30、8×10 sprite
        name: "testbigfont-octo.ch8",
        cycles: 4000,
        pc: 0x216,
        i: 0x136,
        width: 128,
        height: 64,
        hash: "a694abf9",
        pixels: [7380, 812, 0, 0],
    },
];

function hash(display: Uint8Array): string {
    let value = 0x811c9dc5;
    for (const byte of display) {
        value ^= byte;
        value = Math.imul(value, 0x01000193) >>> 0;
    }
    return value.toString(16).padStart(8, "0");
}

describe("扩展指令 ROM 兼容性", () => {
    for (const item of CASES) {
        it(`${item.name} 运行 ${item.cycles} 条指令后保持一致`, () => {
            const chip = new Chip();
            chip.loadRom(readFileSync(new URL(`./fixtures/roms/${item.name}`, import.meta.url)));
            for (let i = 0; i < item.cycles; i++) {
                chip.run();
                if (i % 10 === 0) chip.tickTimers();
            }

            const display = chip.getFrameBuffer();
            const pixels: [number, number, number, number] = [0, 0, 0, 0];
            for (const pixel of display) pixels[pixel] = (pixels[pixel] ?? 0) + 1;

            expect(chip.getWidth()).toBe(item.width);
            expect(chip.getHeight()).toBe(item.height);
            expect(chip.getPC()).toBe(item.pc);
            expect(chip.getI()).toBe(item.i);
            expect(chip.isHalted()).toBe(false);
            expect(pixels).toEqual(item.pixels);
            expect(hash(display)).toBe(item.hash);
        });
    }
});
