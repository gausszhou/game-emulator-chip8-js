function hex(value: number, width: number): string {
    return value.toString(16).toUpperCase().padStart(width, "0");
}

function vx(opcode: number): string {
    return `V${((opcode & 0x0f00) >> 8).toString(16).toUpperCase()}`;
}

function vy(opcode: number): string {
    return `V${((opcode & 0x00f0) >> 4).toString(16).toUpperCase()}`;
}

/** 把一条 16 位 CHIP-8 指令格式化为可读的反汇编文本。 */
export function disassemble(opcode: number, operand?: number): string {
    const nnn = opcode & 0x0fff;
    const nn = opcode & 0x00ff;
    const n = opcode & 0x000f;

    switch (opcode & 0xf000) {
        case 0x0000:
            switch (nnn) {
                case 0x00e0:
                    return "CLS";
                case 0x00ee:
                    return "RET";
                case 0x00fb:
                    return "SCROLL RIGHT";
                case 0x00fc:
                    return "SCROLL LEFT";
                case 0x00fd:
                    return "EXIT";
                case 0x00fe:
                    return "LOW";
                case 0x00ff:
                    return "HIGH";
                default:
                    if ((opcode & 0xfff0) === 0x00c0) return `SCROLL DOWN 0x${hex(n, 1)}`;
                    if ((opcode & 0xfff0) === 0x00d0) return `SCROLL UP 0x${hex(n, 1)}`;
                    return `SYS 0x${hex(nnn, 3)}`;
            }
        case 0x1000:
            return `JP 0x${hex(nnn, 3)}`;
        case 0x2000:
            return `CALL 0x${hex(nnn, 3)}`;
        case 0x3000:
            return `SE ${vx(opcode)}, 0x${hex(nn, 2)}`;
        case 0x4000:
            return `SNE ${vx(opcode)}, 0x${hex(nn, 2)}`;
        case 0x5000:
            switch (n) {
                case 0x0:
                    return `SE ${vx(opcode)}, ${vy(opcode)}`;
                case 0x2:
                    return `SAVE ${vx(opcode)}..${vy(opcode)}`;
                case 0x3:
                    return `LOAD ${vx(opcode)}..${vy(opcode)}`;
                default:
                    return `DW 0x${hex(opcode, 4)}`;
            }
        case 0x6000:
            return `LD ${vx(opcode)}, 0x${hex(nn, 2)}`;
        case 0x7000:
            return `ADD ${vx(opcode)}, 0x${hex(nn, 2)}`;
        case 0x8000:
            switch (n) {
                case 0x0:
                    return `LD ${vx(opcode)}, ${vy(opcode)}`;
                case 0x1:
                    return `OR ${vx(opcode)}, ${vy(opcode)}`;
                case 0x2:
                    return `AND ${vx(opcode)}, ${vy(opcode)}`;
                case 0x3:
                    return `XOR ${vx(opcode)}, ${vy(opcode)}`;
                case 0x4:
                    return `ADD ${vx(opcode)}, ${vy(opcode)}`;
                case 0x5:
                    return `SUB ${vx(opcode)}, ${vy(opcode)}`;
                case 0x6:
                    return `SHR ${vx(opcode)}`;
                case 0x7:
                    return `SUBN ${vx(opcode)}, ${vy(opcode)}`;
                case 0xe:
                    return `SHL ${vx(opcode)}`;
                default:
                    return `DW 0x${hex(opcode, 4)}`;
            }
        case 0x9000:
            return n === 0 ? `SNE ${vx(opcode)}, ${vy(opcode)}` : `DW 0x${hex(opcode, 4)}`;
        case 0xa000:
            return `LD I, 0x${hex(nnn, 3)}`;
        case 0xb000:
            return `JP V0, 0x${hex(nnn, 3)}`;
        case 0xc000:
            return `RND ${vx(opcode)}, 0x${hex(nn, 2)}`;
        case 0xd000:
            return `DRW ${vx(opcode)}, ${vy(opcode)}, 0x${hex(n, 1)}`;
        case 0xe000:
            switch (nn) {
                case 0x9e:
                    return `SKP ${vx(opcode)}`;
                case 0xa1:
                    return `SKNP ${vx(opcode)}`;
                default:
                    return `DW 0x${hex(opcode, 4)}`;
            }
        case 0xf000:
            switch (nn) {
                case 0x00:
                    return operand === undefined ? "LD I, LONG" : `LD I, 0x${hex(operand, 4)}`;
                case 0x01:
                    return `PLANE ${(opcode >> 8) & 0x3}`;
                case 0x02:
                    return "AUDIO";
                case 0x30:
                    return `LD BIGF, ${vx(opcode)}`;
                case 0x07:
                    return `LD ${vx(opcode)}, DT`;
                case 0x0a:
                    return `LD ${vx(opcode)}, K`;
                case 0x15:
                    return `LD DT, ${vx(opcode)}`;
                case 0x18:
                    return `LD ST, ${vx(opcode)}`;
                case 0x1e:
                    return `ADD I, ${vx(opcode)}`;
                case 0x29:
                    return `LD F, ${vx(opcode)}`;
                case 0x33:
                    return `LD B, ${vx(opcode)}`;
                case 0x55:
                    return `LD [I], ${vx(opcode)}`;
                case 0x65:
                    return `LD ${vx(opcode)}, [I]`;
                default:
                    return `DW 0x${hex(opcode, 4)}`;
            }
        default:
            return `DW 0x${hex(opcode, 4)}`;
    }
}
