import { disassemble, type Chip } from "@game-emulator/chip8-core";

function addressLabel(value: number): string {
    return `0x${value.toString(16).toUpperCase().padStart(3, "0")}`;
}

/** 反汇编视图：显示 PC 起的若干条指令，并可切换断点。 */
export class DisassemblyPanel {
    public readonly container: HTMLElement;
    private readonly list: HTMLElement;
    private readonly chip: Chip;
    private readonly breakpoints: Set<number>;

    constructor(chip: Chip, breakpoints: Set<number>) {
        this.chip = chip;
        this.breakpoints = breakpoints;
        this.container = document.createElement("div");
        this.container.classList.add("disasm-container");

        const header = document.createElement("div");
        header.classList.add("disasm-header");
        header.textContent = "反汇编";

        this.list = document.createElement("div");
        this.list.classList.add("disasm-list");
        this.container.append(header, this.list);
        this.update();
    }

    public update(): void {
        const pc = this.chip.getPC();
        const memory = this.chip.getMemory();
        this.list.replaceChildren();

        for (let i = 0; i < 6; i++) {
            const address = pc + i * 2;
            const row = document.createElement("div");
            row.classList.add("disasm-row");
            if (i === 0) row.classList.add("current");

            const addressNode = document.createElement("span");
            addressNode.classList.add("disasm-address");
            addressNode.textContent = address < memory.length ? addressLabel(address) : "----";

            const textNode = document.createElement("span");
            textNode.classList.add("disasm-text");
            if (address + 1 < memory.length) {
                const opcode = ((memory[address] ?? 0) << 8) | (memory[address + 1] ?? 0);
                const operand =
                    address + 3 < memory.length
                        ? ((memory[address + 2] ?? 0) << 8) | (memory[address + 3] ?? 0)
                        : undefined;
                textNode.textContent = disassemble(opcode, operand);
            } else {
                textNode.textContent = "----";
            }

            const button = document.createElement("button");
            button.type = "button";
            button.classList.add("disasm-breakpoint");
            const active = this.breakpoints.has(address);
            button.classList.toggle("active", active);
            button.textContent = active ? "●" : "○";
            button.title = active ? "移除断点" : "添加断点";
            button.addEventListener("click", () => {
                if (this.breakpoints.has(address)) {
                    this.breakpoints.delete(address);
                } else {
                    this.breakpoints.add(address);
                }
                this.update();
            });

            row.append(addressNode, textNode, button);
            this.list.appendChild(row);
        }
    }
}
