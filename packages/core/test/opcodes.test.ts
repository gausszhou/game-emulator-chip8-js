import { describe, expect, it, vi } from "vitest";
import { Chip } from "../src/index";

const START = 0x200;

function load(...bytes: number[]): Chip {
    const chip = new Chip();
    chip.loadRom(new Uint8Array(bytes));
    return chip;
}

function step(chip: Chip, times = 1): void {
    for (let i = 0; i < times; i++) {
        chip.run();
    }
}

function reg(chip: Chip, index: number): number {
    return chip.getRegisters()[index]!;
}

describe("标准 CHIP-8 指令集", () => {
    it("0NNN：SYS 作为空操作跳过", () => {
        const chip = load(0x01, 0x23);
        step(chip);
        expect(chip.getPC()).toBe(START + 2);
    });

    it("00E0：清空帧缓冲并标记重绘", () => {
        const chip = load(
            0xa0, 0x50,
            0x60, 0x05,
            0x61, 0x05,
            0xd1, 0x15,
            0x00, 0xe0,
        );
        step(chip, 4);
        expect(chip.getFrameBuffer().some((pixel) => pixel === 1)).toBe(true);
        chip.removeDrawFlag();
        step(chip);
        expect(chip.getFrameBuffer().every((pixel) => pixel === 0)).toBe(true);
        expect(chip.isNeedRedraw()).toBe(true);
    });

    it("00EE：RET 返回 CALL 之后的地址", () => {
        const chip = load(
            0x22, 0x06, // 0x200: CALL 0x206
            0x60, 0x01, // 0x202: V0 = 1
            0x00, 0x00, // 0x204
            0x00, 0xee, // 0x206: RET
        );
        step(chip, 1);
        expect(chip.getPC()).toBe(0x206);
        step(chip, 1);
        expect(chip.getPC()).toBe(0x202);
        step(chip, 1);
        expect(reg(chip, 0)).toBe(1);
    });

    it("1NNN：JP 直接跳转", () => {
        const chip = load(0x12, 0x04);
        step(chip);
        expect(chip.getPC()).toBe(0x204);
    });

    it("2NNN：CALL 压栈并跳转，RET 后恢复", () => {
        const chip = load(
            0x22, 0x06,
            0x00, 0x00,
            0x00, 0x00,
            0x00, 0xee,
        );
        step(chip, 1);
        expect(chip.getPC()).toBe(0x206);
        step(chip, 1);
        expect(chip.getPC()).toBe(0x202);
    });

    it("3XNN：VX == NN 时跳过下一条", () => {
        const chip = load(
            0x60, 0x05,
            0x30, 0x05,
            0x60, 0x01,
            0x60, 0x02,
        );
        step(chip, 2);
        expect(chip.getPC()).toBe(0x206);
        step(chip, 1);
        expect(reg(chip, 0)).toBe(2);
    });

    it("4XNN：VX != NN 时跳过下一条", () => {
        const chip = load(
            0x60, 0x05,
            0x40, 0x04,
            0x60, 0x01,
            0x60, 0x02,
        );
        step(chip, 2);
        expect(chip.getPC()).toBe(0x206);
    });

    it("5XY0：VX == VY 时跳过下一条", () => {
        const chip = load(
            0x60, 0x05,
            0x61, 0x05,
            0x50, 0x10,
            0x60, 0x01,
            0x60, 0x02,
        );
        step(chip, 3);
        expect(chip.getPC()).toBe(0x208);
        step(chip, 1);
        expect(reg(chip, 0)).toBe(2);
    });

    it("6XNN：写入 8 位立即数", () => {
        const chip = load(0x60, 0xab);
        step(chip);
        expect(reg(chip, 0)).toBe(0xab);
    });

    it("7XNN：加立即数并截断，不修改 VF", () => {
        const chip = load(
            0x6f, 0x09, // VF = 9
            0x60, 0xff,
            0x70, 0x02, // V0 = 0x01，VF 不变
        );
        step(chip, 3);
        expect(reg(chip, 0)).toBe(0x01);
        expect(reg(chip, 0x0f)).toBe(0x09);
    });

    it("8XY0：寄存器赋值", () => {
        const chip = load(0x60, 0x05, 0x61, 0x07, 0x80, 0x10);
        step(chip, 3);
        expect(reg(chip, 0)).toBe(0x07);
    });

    it("8XY1：按位或", () => {
        const chip = load(0x60, 0x05, 0x61, 0x03, 0x80, 0x11);
        step(chip, 3);
        expect(reg(chip, 0)).toBe(0x07);
    });

    it("8XY2：按位与", () => {
        const chip = load(0x60, 0x05, 0x61, 0x03, 0x80, 0x12);
        step(chip, 3);
        expect(reg(chip, 0)).toBe(0x01);
    });

    it("8XY3：按位异或", () => {
        const chip = load(0x60, 0x05, 0x61, 0x03, 0x80, 0x13);
        step(chip, 3);
        expect(reg(chip, 0)).toBe(0x06);
    });

    it("8XY4：加法并设置进位 VF", () => {
        const carry = load(0x60, 0xff, 0x61, 0x02, 0x80, 0x14);
        step(carry, 3);
        expect(reg(carry, 0)).toBe(0x01);
        expect(reg(carry, 0x0f)).toBe(1);

        const noCarry = load(0x60, 0x01, 0x61, 0x02, 0x80, 0x14);
        step(noCarry, 3);
        expect(reg(noCarry, 0)).toBe(0x03);
        expect(reg(noCarry, 0x0f)).toBe(0);
    });

    it("8XY5：减法，无借位时 VF = 1", () => {
        const noBorrow = load(0x60, 0x05, 0x61, 0x03, 0x80, 0x15);
        step(noBorrow, 3);
        expect(reg(noBorrow, 0)).toBe(0x02);
        expect(reg(noBorrow, 0x0f)).toBe(1);

        const borrow = load(0x60, 0x03, 0x61, 0x05, 0x80, 0x15);
        step(borrow, 3);
        expect(reg(borrow, 0)).toBe(0xfe);
        expect(reg(borrow, 0x0f)).toBe(0);
    });

    it("8XY6：只右移 VX，VF = 移出位", () => {
        const chip = load(0x60, 0x03, 0x80, 0x06);
        step(chip, 2);
        expect(reg(chip, 0)).toBe(0x01);
        expect(reg(chip, 0x0f)).toBe(1);

        // VY 不应参与运算
        const ignoreVy = load(0x60, 0x04, 0x61, 0x02, 0x80, 0x16);
        step(ignoreVy, 3);
        expect(reg(ignoreVy, 0)).toBe(0x02);
        expect(reg(ignoreVy, 0x0f)).toBe(0);
    });

    it("8XY7：VX = VY - VX，无借位时 VF = 1", () => {
        const chip = load(0x60, 0x03, 0x61, 0x05, 0x80, 0x17);
        step(chip, 3);
        expect(reg(chip, 0)).toBe(0x02);
        expect(reg(chip, 0x0f)).toBe(1);

        const borrow = load(0x60, 0x05, 0x61, 0x03, 0x80, 0x17);
        step(borrow, 3);
        expect(reg(borrow, 0)).toBe(0xfe);
        expect(reg(borrow, 0x0f)).toBe(0);
    });

    it("8XYE：只左移 VX，VF = 移出位", () => {
        const chip = load(0x60, 0x81, 0x80, 0x0e);
        step(chip, 2);
        expect(reg(chip, 0)).toBe(0x02);
        expect(reg(chip, 0x0f)).toBe(1);

        const noCarry = load(0x60, 0x40, 0x80, 0x0e);
        step(noCarry, 2);
        expect(reg(noCarry, 0)).toBe(0x80);
        expect(reg(noCarry, 0x0f)).toBe(0);

        const ignoreVy = load(0x60, 0x01, 0x61, 0x80, 0x80, 0x0e);
        step(ignoreVy, 3);
        expect(reg(ignoreVy, 0)).toBe(0x02);
    });

    it("9XY0：VX != VY 时跳过下一条", () => {
        const chip = load(
            0x60, 0x05,
            0x61, 0x04,
            0x90, 0x10,
            0x60, 0x01,
            0x60, 0x02,
        );
        step(chip, 3);
        expect(chip.getPC()).toBe(0x208);
        step(chip, 1);
        expect(reg(chip, 0)).toBe(2);
    });

    it("ANNN：设置索引寄存器 I", () => {
        const chip = load(0xa1, 0x23);
        step(chip);
        expect(chip.getI()).toBe(0x123);
    });

    it("BNNN：跳转到 NNN + V0，不压栈", () => {
        const chip = load(
            0x60, 0x00,
            0xb2, 0x06,
            0x00, 0x00,
            0x00, 0xee,
        );
        step(chip, 2);
        expect(chip.getPC()).toBe(0x206);
        expect(() => chip.run()).toThrow(/Stack underflow/);
    });

    it("CXNN：随机数与 NN 按位与", () => {
        const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
        try {
            const chip = load(0xc0, 0xff);
            step(chip);
            expect(reg(chip, 0)).toBe(0x80);
        } finally {
            random.mockRestore();
        }
    });

    it("DXYN：绘制、碰撞与 XOR 擦除，坐标环绕", () => {
        const chip = load(
            0xa2, 0x0a, // I = 0x20A
            0x60, 0x01, // V0 = 1
            0x61, 0x02, // V1 = 2
            0xd0, 0x12, // 在 (1,2) 画 2 行
            0xd0, 0x12, // 再画一次，触发碰撞并擦除
            0x80, 0x40,
        );
        step(chip, 4);
        expect(chip.getFrameBuffer()[2 * 64 + 1]).toBe(1);
        expect(chip.getFrameBuffer()[3 * 64 + 2]).toBe(1);
        expect(reg(chip, 0x0f)).toBe(0);

        step(chip, 1);
        expect(chip.getFrameBuffer()[2 * 64 + 1]).toBe(0);
        expect(chip.getFrameBuffer()[3 * 64 + 2]).toBe(0);
        expect(reg(chip, 0x0f)).toBe(1);
    });

    it("DXYN：坐标越界时环绕", () => {
        const chip = load(
            0xa2, 0x08,
            0x60, 0x3f, // x = 63
            0x61, 0x1f, // y = 31
            0xd0, 0x11, // 画 1 行，后 7 列会绕到 x = 0..6
            0xc0, 0x00,
        );
        step(chip, 4);
        expect(chip.getFrameBuffer()[31 * 64 + 63]).toBe(1);
        expect(chip.getFrameBuffer()[31 * 64 + 0]).toBe(1);
        expect(chip.getFrameBuffer()[0]).toBe(0);
    });

    it("EX9E：按下 VX 对应键时跳过下一条", () => {
        const chip = load(
            0x60, 0x05,
            0xe0, 0x9e,
            0x60, 0x01,
            0x60, 0x02,
        );
        step(chip);
        chip.setKey(5, true);
        step(chip);
        expect(chip.getPC()).toBe(0x206);
        step(chip);
        expect(reg(chip, 0)).toBe(2);
    });

    it("EXA1：未按下 VX 对应键时跳过下一条", () => {
        const chip = load(
            0x60, 0x05,
            0xe0, 0xa1,
            0x60, 0x01,
            0x60, 0x02,
        );
        step(chip, 2);
        expect(chip.getPC()).toBe(0x206);
    });

    it("FX07：读取延迟定时器", () => {
        const chip = load(
            0x60, 0x03,
            0xf0, 0x15, // DT = 3
            0xf0, 0x07, // V0 = DT
        );
        step(chip, 3);
        expect(reg(chip, 0)).toBe(3);
    });

    it("FX0A：等待按键后写入 VX", () => {
        const chip = load(0xf0, 0x0a, 0x60, 0x01);
        step(chip);
        expect(chip.getPC()).toBe(START);
        expect(reg(chip, 0)).toBe(0);

        chip.setKey(7, true);
        step(chip);
        expect(reg(chip, 0)).toBe(7);
        expect(chip.getPC()).toBe(START + 2);

        step(chip);
        expect(reg(chip, 0)).toBe(1);
    });

    it("FX15：写入延迟定时器", () => {
        const chip = load(0x60, 0x03, 0xf0, 0x15);
        step(chip, 2);
        // 通过 FX07 读取，确认没有被指令执行自动递减
        const read = load(0x60, 0x03, 0xf0, 0x15, 0xf0, 0x07);
        step(read, 3);
        expect(reg(read, 0)).toBe(3);
        expect(chip.getPC()).toBe(START + 4);
    });

    it("FX18：写入声音定时器", () => {
        const events: string[] = [];
        const chip = load(0x60, 0x02, 0xf0, 0x18);
        chip.linkAudio({
            playSound: () => events.push("play"),
            stopSound: () => events.push("stop"),
        });
        step(chip, 2);
        expect(events).toEqual([]);
        chip.tickTimers();
        expect(events).toEqual(["play"]);
    });

    it("FX1E：I 加上 VX", () => {
        const chip = load(0x60, 0xff, 0xa3, 0x00, 0xf0, 0x1e);
        step(chip, 3);
        expect(chip.getI()).toBe(0x3ff);
    });

    it("FX29：I 指向 VX 字符的字体地址", () => {
        const chip = load(0x60, 0x0a, 0xf0, 0x29);
        step(chip, 2);
        expect(chip.getI()).toBe(0x50 + 0x0a * 5);
    });

    it("FX33：把 VX 的 BCD 写入 I 起的三个字节", () => {
        const chip = load(
            0x60, 0xea, // V0 = 234
            0xa3, 0x00, // I = 0x300
            0xf0, 0x33, // BCD
            0xf2, 0x65, // 读回 V0..V2
        );
        step(chip, 4);
        expect(reg(chip, 0)).toBe(2);
        expect(reg(chip, 1)).toBe(3);
        expect(reg(chip, 2)).toBe(4);
    });

    it("FX55 / FX65：批量读写内存，且不修改 I", () => {
        const chip = load(
            0x60, 0x01,
            0x61, 0x02,
            0x62, 0x03,
            0xa3, 0x00,
            0xf2, 0x55, // 存 V0..V2
            0x60, 0x00,
            0x61, 0x00,
            0x62, 0x00,
            0xa3, 0x00,
            0xf2, 0x65, // 读回 V0..V2
        );
        step(chip, 10);
        expect(reg(chip, 0)).toBe(0x01);
        expect(reg(chip, 1)).toBe(0x02);
        expect(reg(chip, 2)).toBe(0x03);
        expect(chip.getI()).toBe(0x300);
    });
});
