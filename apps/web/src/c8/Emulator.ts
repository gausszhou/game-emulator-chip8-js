import "./style/index.css";
import { Chip } from "@gaussemu/chip8-core";
import { Audio } from "./device/Audio";
import { Screen } from "./device/Screen";
import { Keyboard } from "./device/Keyboard";
import { DebugUI } from "./ui/DebugUI";

/** 内置 ROM 的地址，跟随 Vite base 以便部署到子路径 */
const ROM_URL = `${import.meta.env.BASE_URL}programs/pong2.c8`;

export class Emulator {
    private container: HTMLElement;
    private chip8: Chip;
    private audio: Audio;
    private screen: Screen;
    private keyboard: Keyboard;
    private debugUI: DebugUI;
    private isRunning: boolean = false;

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

        this.debugUI = new DebugUI(this.chip8);
        $head.appendChild(this.debugUI.container);
    }

    public async run(): Promise<void> {
        // 先装载 ROM 再进入执行循环，避免启动瞬间执行空内存
        await this.loadRom();
        this.isRunning = true;
        while (this.isRunning) {
            this.chip8.setKeyBuffer(this.keyboard.getKeyBuffer());
            this.chip8.run();
            if (this.chip8.isNeedRedraw()) {
                this.screen.render(this.chip8.getFrameBuffer());
                this.chip8.removeDrawFlag();
                this.debugUI.update();
            }
            await this.sleep(8);
        }
    }

    public stop(): void {
        this.isRunning = false;
    }

    private async loadRom(): Promise<void> {
        const response = await fetch(ROM_URL);
        if (!response.ok) {
            throw new Error(`Failed to load ROM: ${ROM_URL} (HTTP ${response.status})`);
        }
        this.chip8.loadRom(new Uint8Array(await response.arrayBuffer()));
    }

    private sleep(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}
