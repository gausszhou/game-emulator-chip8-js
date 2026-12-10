import type { Chip } from "@game-emulator/chip8-core";

function toHex(value: number): string {
    return value.toString(16).padStart(2, "0").toUpperCase();
}

/**
 * 调试面板：显示 FPS、16 个寄存器与程序计数器。
 * 移植自 develop 分支 408b70c，改为独立模块并接入新的 workspace 结构。
 */
export class DebugUI {
    public readonly container: HTMLElement;
    private readonly $fps: HTMLElement;
    private readonly $reg: HTMLElement;
    private readonly $pc: HTMLElement;
    private readonly chip: Chip;
    private readonly frames: number[] = [];

    constructor(chip: Chip) {
        this.chip = chip;

        this.container = document.createElement("div");
        this.container.classList.add("debug-container");

        this.$fps = document.createElement("div");
        this.$fps.classList.add("fps");
        this.$reg = document.createElement("div");
        this.$reg.classList.add("reg");
        this.$pc = document.createElement("div");
        this.$pc.classList.add("pc");

        this.container.append(this.$fps, this.$reg, this.$pc);
        this.update();
    }

    public update(): void {
        this.updateFps();
        this.updateRegisters();
        this.updatePC();
    }

    /** 切换 ROM 后清空 FPS 采样并立即刷新面板 */
    public reset(): void {
        this.frames.length = 0;
        this.update();
    }

    private updateFps(): void {
        const now = Date.now();
        this.frames.push(now);
        if (this.frames.length > 100) {
            this.frames.shift();
        }
        const first = this.frames[0];
        const span = first === undefined ? 0 : now - first;
        const fps = this.frames.length > 1 && span > 0 ? ((this.frames.length - 1) / span) * 1000 : 0;
        this.$fps.textContent = `FPS: ${fps.toFixed(0)}`;
    }

    private updateRegisters(): void {
        const text = Array.from(this.chip.getRegisters(), toHex).join(" ");
        this.$reg.textContent = `REG: ${text}`;
    }

    private updatePC(): void {
        const pc = this.chip.getPC();
        this.$pc.textContent = `PC : ${toHex(pc >> 8)} ${toHex(pc & 0xff)}`;
    }
}
