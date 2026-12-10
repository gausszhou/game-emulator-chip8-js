import "./style/index.css";
import { Chip } from "@game-emulator/chip8-core";
import { Audio } from "./device/Audio";
import { Screen } from "./device/Screen";
import { Keyboard } from "./device/Keyboard";
import { DebugUI } from "./ui/DebugUI";
import { RomPicker } from "./ui/RomPicker";
import { SpeedPicker, SPEEDS, type SpeedOption } from "./ui/SpeedPicker";
import { ROMS, type RomOption } from "./roms";

export class Emulator {
    private container: HTMLElement;
    private chip8: Chip;
    private audio: Audio;
    private screen: Screen;
    private keyboard: Keyboard;
    private romPicker: RomPicker;
    private debugUI: DebugUI;
    private isRunning: boolean = false;
    /** 当前已加载的 ROM */
    private currentRom: RomOption = ROMS[0];
    /** 等待执行循环装载的 ROM（切换时在循环内应用，避免并发加载） */
    private pendingRom: RomOption | null = null;
    /** 每帧执行指令数，按 60 Hz 帧循环换算为速度 */
    private cyclesPerFrame: number = 10;
    /** 上一次推进 60 Hz 定时器的时间戳 */
    private lastTimerAt = 0;

    constructor(container: HTMLElement) {
        this.audio = new Audio();

        const $head = document.createElement("div");
        $head.classList.add("c8-head");
        const $body = document.createElement("div");
        $body.classList.add("c8-body");

        const $screen = document.createElement("div");
        $screen.classList.add("screen-container");
        this.screen = new Screen($screen);

        const $keyboard = document.createElement("div");
        $keyboard.classList.add("keyboard-container");
        this.keyboard = new Keyboard($keyboard);
        this.keyboard.bindToElement(document.documentElement);

        $body.appendChild($screen);
        $body.appendChild($keyboard);

        const box = document.createElement("div");
        box.classList.add("c8-container");
        box.appendChild($head);
        box.appendChild($body);
        this.container = container;
        this.container.appendChild(box);

        this.chip8 = new Chip();
        this.chip8.linkAudio(this.audio);

        this.romPicker = new RomPicker(ROMS, this.currentRom.id, (rom) => this.selectRom(rom));
        $head.appendChild(this.romPicker.container);

        const speedPicker = new SpeedPicker(SPEEDS, "600", (option) => this.setSpeed(option));
        $head.appendChild(speedPicker.container);

        this.debugUI = new DebugUI(this.chip8);
        $head.appendChild(this.debugUI.container);
    }

    public async run(): Promise<void> {
        await this.loadRom(this.currentRom);
        this.isRunning = true;
        this.lastTimerAt = performance.now();
        while (this.isRunning) {
            if (this.pendingRom) {
                const next = this.pendingRom;
                this.pendingRom = null;
                await this.applyRom(next);
            }

            const frameStart = performance.now();
            this.tick();
            await this.sleep(Math.max(0, 1000 / 60 - (performance.now() - frameStart)));
        }
    }

    public stop(): void {
        this.isRunning = false;
    }

    /** 用户选择 ROM：交给执行循环在下一帧装载 */
    private selectRom(rom: RomOption): void {
        if (rom.id === this.currentRom.id) {
            return;
        }
        this.pendingRom = rom;
    }

    private async applyRom(rom: RomOption): Promise<void> {
        try {
            await this.loadRom(rom);
        } catch (error) {
            console.error(`Failed to load ROM "${rom.id}"`, error);
            // 加载失败时把下拉框回滚到当前 ROM
            this.romPicker.sync(this.currentRom.id);
        }
    }

    private async loadRom(rom: RomOption): Promise<void> {
        const url = `${import.meta.env.BASE_URL}${rom.file}`;
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Failed to load ROM: ${url} (HTTP ${response.status})`);
        }
        this.chip8.loadRom(new Uint8Array(await response.arrayBuffer()));
        this.currentRom = rom;

        // 新 ROM 的显存是空的，立即清屏并复位调试信息
        this.keyboard.clearKeyBuffer();
        this.screen.render(this.chip8.getFrameBuffer());
        this.chip8.removeDrawFlag();
        this.debugUI.reset();
    }

    private setSpeed(option: SpeedOption): void {
        this.cyclesPerFrame = option.cyclesPerFrame;
    }

    /** 一帧：先按 60 Hz 推进定时器，再执行本帧的指令并重绘 */
    private tick(): void {
        this.chip8.setKeyBuffer(this.keyboard.getKeyBuffer());

        const now = performance.now();
        const dueTicks = Math.min(5, Math.floor((now - this.lastTimerAt) / (1000 / 60)));
        for (let i = 0; i < dueTicks; i++) {
            this.chip8.tickTimers();
        }
        if (dueTicks > 0) {
            this.lastTimerAt += dueTicks * (1000 / 60);
        }

        for (let i = 0; i < this.cyclesPerFrame; i++) {
            this.chip8.run();
        }

        if (this.chip8.isNeedRedraw()) {
            this.screen.render(this.chip8.getFrameBuffer());
            this.chip8.removeDrawFlag();
            this.debugUI.update();
        }
    }

    private sleep(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}
