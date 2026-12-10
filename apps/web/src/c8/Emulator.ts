import "./style/index.css";
import { Chip } from "@game-emulator/chip8-core";
import { Audio } from "./device/Audio";
import { Screen } from "./device/Screen";
import { Keyboard } from "./device/Keyboard";
import { DebugUI } from "./ui/DebugUI";
import { RomPicker } from "./ui/RomPicker";
import { SpeedPicker, SPEEDS, type SpeedOption } from "./ui/SpeedPicker";
import { Controls } from "./ui/Controls";
import { ROMS, type RomOption } from "./roms";

export class Emulator {
    private container: HTMLElement;
    private chip8: Chip;
    private audio: Audio;
    private screen: Screen;
    private keyboard: Keyboard;
    private romPicker: RomPicker;
    private controls: Controls;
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
    /** 暂停时不执行指令、不推进定时器 */
    private paused = false;
    /** 当前 ROM 的原始字节，用于重置时离线重新装载 */
    private romBytes: Uint8Array | null = null;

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

        this.controls = new Controls({
            togglePause: () => this.togglePause(),
            step: () => this.step(),
            reset: () => this.reset(),
        });
        $head.appendChild(this.controls.container);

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
            if (!this.paused) {
                this.tick();
            }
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
        this.romBytes = new Uint8Array(await response.arrayBuffer());
        this.chip8.loadRom(this.romBytes);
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

    /** 暂停/继续；继续时重置定时器基准，避免把暂停期间的时间补进来 */
    public togglePause(): void {
        this.paused = !this.paused;
        this.controls.setPaused(this.paused);
        if (!this.paused) {
            this.lastTimerAt = performance.now();
        }
    }

    /** 暂停并执行一条指令；单步不推进 60 Hz 定时器 */
    public step(): void {
        if (!this.paused) {
            this.paused = true;
            this.controls.setPaused(true);
        }

        this.chip8.setKeyBuffer(this.keyboard.getKeyBuffer());
        this.chip8.run();
        if (this.chip8.isNeedRedraw()) {
            this.screen.render(this.chip8.getFrameBuffer());
            this.chip8.removeDrawFlag();
        }
        this.debugUI.update();
    }

    /** 用缓存的 ROM 字节重新装载当前 ROM，不重新发起网络请求 */
    public reset(): void {
        if (!this.romBytes) {
            return;
        }

        this.chip8.loadRom(this.romBytes);
        this.keyboard.clearKeyBuffer();
        this.screen.render(this.chip8.getFrameBuffer());
        this.chip8.removeDrawFlag();
        this.debugUI.reset();
        this.lastTimerAt = performance.now();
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
