import { describe, expect, it } from "vitest";
import { disassemble, Chip } from "../src/index";

describe("disassemble", () => {
    it("formats control and flow instructions", () => {
        expect(disassemble(0x00e0)).toBe("CLS");
        expect(disassemble(0x00ee)).toBe("RET");
        expect(disassemble(0x0123)).toBe("SYS 0x123");
        expect(disassemble(0x1220)).toBe("JP 0x220");
        expect(disassemble(0x2345)).toBe("CALL 0x345");
        expect(disassemble(0x1abc)).toBe("JP 0xABC");
        expect(disassemble(0x00fb)).toBe("SCROLL RIGHT");
        expect(disassemble(0x00fc)).toBe("SCROLL LEFT");
        expect(disassemble(0x00fd)).toBe("EXIT");
        expect(disassemble(0x00fe)).toBe("LOW");
        expect(disassemble(0x00ff)).toBe("HIGH");
        expect(disassemble(0x00c3)).toBe("SCROLL DOWN 0x3");
        expect(disassemble(0x5012)).toBe("SAVE V0..V1");
        expect(disassemble(0x5213)).toBe("LOAD V2..V1");
        expect(disassemble(0xf101)).toBe("PLANE 1");
        expect(disassemble(0xf000, 0x1234)).toBe("LD I, 0x1234");
        expect(disassemble(0x00d3)).toBe("SCROLL UP 0x3");
        expect(disassemble(0xf002)).toBe("AUDIO");
        expect(disassemble(0xf030)).toBe("LD BIGF, V0");
    });

    it("formats skips, loads and arithmetic", () => {
        expect(disassemble(0x3010)).toBe("SE V0, 0x10");
        expect(disassemble(0x4abc)).toBe("SNE VA, 0xBC");
        expect(disassemble(0x5ab0)).toBe("SE VA, VB");
        expect(disassemble(0x6a05)).toBe("LD VA, 0x05");
        expect(disassemble(0x7b01)).toBe("ADD VB, 0x01");
        expect(disassemble(0x8ab4)).toBe("ADD VA, VB");
        expect(disassemble(0x8ab5)).toBe("SUB VA, VB");
        expect(disassemble(0x8ab6)).toBe("SHR VA");
        expect(disassemble(0x8abe)).toBe("SHL VA");
    });

    it("formats memory, draw, keyboard and timer instructions", () => {
        expect(disassemble(0xa123)).toBe("LD I, 0x123");
        expect(disassemble(0xb220)).toBe("JP V0, 0x220");
        expect(disassemble(0xc0ff)).toBe("RND V0, 0xFF");
        expect(disassemble(0xd125)).toBe("DRW V1, V2, 0x5");
        expect(disassemble(0xe09e)).toBe("SKP V0");
        expect(disassemble(0xe0a1)).toBe("SKNP V0");
        expect(disassemble(0xf007)).toBe("LD V0, DT");
        expect(disassemble(0xf00a)).toBe("LD V0, K");
        expect(disassemble(0xf015)).toBe("LD DT, V0");
        expect(disassemble(0xf018)).toBe("LD ST, V0");
        expect(disassemble(0xf01e)).toBe("ADD I, V0");
        expect(disassemble(0xf029)).toBe("LD F, V0");
        expect(disassemble(0xf033)).toBe("LD B, V0");
        expect(disassemble(0xf055)).toBe("LD [I], V0");
        expect(disassemble(0xf065)).toBe("LD V0, [I]");
    });

    it("falls back to DW for unknown opcodes", () => {
        expect(disassemble(0xffff)).toBe("DW 0xFFFF");
        expect(disassemble(0x8ab8)).toBe("DW 0x8AB8");
    });

    it("can read the current opcode through Chip.getMemory", () => {
        const chip = new Chip();
        chip.loadRom(new Uint8Array([0x60, 0x05, 0x12, 0x00]));
        const memory = chip.getMemory();
        expect(memory.length).toBe(65536);
        expect(disassemble((memory[0x200]! << 8) | memory[0x201]!)).toBe("LD V0, 0x05");
    });
});
