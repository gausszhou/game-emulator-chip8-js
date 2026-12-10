import "./style/index.css";
import { Chip } from "@game-emulator/chip8-core";
import { Audio } from "./device/Audio";
import { Screen } from "./device/Screen";
import { Keyboard } from "./device/Keyboard";
import { DebugUI } from "./ui/DebugUI";
import { RomPicker } from "./ui/RomPicker";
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

        this.debugUI = new DebugUI(this.chip8);
        $head.appendChild(this.debugUI.container);
    }

    public async run(): Promise<void> {
        await this.loadRom(this.currentRom);
        this.isRunning = true;
        while (this.isRunning) {
            if (this.pendingRom) {
                const next = this.pendingRom;
                this.pendingRom = null;
                await this.applyRom(next);
            }
            this.tick();
            await this.sleep(8);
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

    private tick(): void {
        this.chip8.setKeyBuffer(this.keyboard.getKeyBuffer());
        this.chip8.run();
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
