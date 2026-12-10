import "./style/index.css";
import { Chip, type ChipState } from "@game-emulator/chip8-core";
import { Audio, DEFAULT_AUDIO_SETTINGS, type AudioSettings } from "./device/Audio";
import { Screen } from "./device/Screen";
import { Keyboard } from "./device/Keyboard";
import { DebugUI } from "./ui/DebugUI";
import { RomPicker } from "./ui/RomPicker";
import { SpeedPicker, SPEEDS, type SpeedOption } from "./ui/SpeedPicker";
import { Controls } from "./ui/Controls";
import { KeymapPanel } from "./ui/KeymapPanel";
import { DisassemblyPanel } from "./ui/DisassemblyPanel";
import { AudioControls } from "./ui/AudioControls";
import { ROMS, type RomOption } from "./roms";

type StoredRom = { kind: "builtin"; id: string } | { kind: "local"; name: string; data: string };

const STORAGE_KEY = "chip8:last-rom";
const KEYMAP_KEY = "chip8:keymap";
const SAVESTATE_KEY = "chip8:savestate";
const AUDIO_KEY = "chip8:audio";

function bytesToBase64(bytes: Uint8Array): string {
    let binary = "";
    for (const byte of bytes) {
        binary += String.fromCharCode(byte);
    }
    return btoa(binary);
}

function base64ToBytes(data: string): Uint8Array {
    const binary = atob(data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

export class Emulator {
    private container: HTMLElement;
    private root: HTMLElement;
    private chip8: Chip;
    private audio: Audio;
    private audioSettings: AudioSettings;
    private screen: Screen;
    private keyboard: Keyboard;
    private romPicker: RomPicker;
    private controls: Controls;
    private keymapPanel: KeymapPanel;
    private disasmPanel: DisassemblyPanel;
    private debugUI: DebugUI;
    /** 用户设置的断点地址 */
    private readonly breakpoints = new Set<number>();
    /** 从断点继续时，允许先执行当前地址的一条指令，避免立刻再次命中 */
    private skipBreakpointOnce: number | null = null;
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
    /** 当前运行的是本地导入的 ROM 时，记录文件名 */
    private localName: string | null = null;
    /** 当前 ROM 来源提示 */
    private sourceLabel: HTMLElement;
    /** 存档/读档等一次性操作的状态提示 */
    private statusLabel: HTMLElement;
    private statusTimer: number | undefined;
    /** 本地 ROM 文件选择器 */
    private fileInput: HTMLInputElement;

    constructor(container: HTMLElement) {
        this.audio = new Audio();
        this.audioSettings = this.readAudioSettings();
        this.audio.setSettings(this.audioSettings);
        this.currentRom = this.readUrlRom() ?? this.readSavedBuiltin() ?? ROMS[0];

        const $head = document.createElement("div");
        $head.classList.add("c8-head");
        const $body = document.createElement("div");
        $body.classList.add("c8-body");

        const $screen = document.createElement("div");
        $screen.classList.add("screen-container");
        this.screen = new Screen($screen);

        const $keyboard = document.createElement("div");
        $keyboard.classList.add("keyboard-container");
        this.keyboard = new Keyboard($keyboard, this.readSavedKeymap() ?? undefined);
        this.keyboard.bindToElement(document.documentElement);

        $body.appendChild($screen);
        $body.appendChild($keyboard);

        const box = document.createElement("div");
        box.classList.add("c8-container");
        box.appendChild($head);
        box.appendChild($body);
        this.container = container;
        this.root = box;
        this.container.appendChild(box);

        this.sourceLabel = document.createElement("div");
        this.sourceLabel.classList.add("rom-source");
        this.statusLabel = document.createElement("div");
        this.statusLabel.classList.add("save-status");
        this.statusLabel.setAttribute("aria-live", "polite");
        this.fileInput = document.createElement("input");
        this.fileInput.type = "file";
        this.fileInput.accept = ".c8,application/octet-stream";
        this.fileInput.hidden = true;
        this.fileInput.addEventListener("change", () => {
            const file = this.fileInput.files?.[0];
            this.fileInput.value = "";
            if (file) {
                void this.importFile(file);
            }
        });
        box.append(this.fileInput);

        for (const eventName of ["dragenter", "dragover"]) {
            box.addEventListener(eventName, (event) => {
                event.preventDefault();
            });
        }
        box.addEventListener("drop", (event) => {
            event.preventDefault();
            const file = event.dataTransfer?.files[0];
            if (file) {
                void this.importFile(file);
            }
        });

        this.chip8 = new Chip();
        this.chip8.linkAudio(this.audio);

        this.romPicker = new RomPicker(ROMS, this.currentRom.id, (rom) => this.selectRom(rom));
        $head.appendChild(this.romPicker.container);
        $head.appendChild(this.sourceLabel);

        const speedPicker = new SpeedPicker(SPEEDS, "600", (option) => this.setSpeed(option));
        $head.appendChild(speedPicker.container);

        this.controls = new Controls({
            togglePause: () => this.togglePause(),
            step: () => this.step(),
            reset: () => this.reset(),
            importRom: () => this.fileInput.click(),
            openKeymap: () => this.keymapPanel.open(),
            saveState: () => this.saveState(),
            loadState: () => this.loadState(),
            toggleFullscreen: () => this.toggleFullscreen(),
        });
        $head.appendChild(this.controls.container);

        const audioControls = new AudioControls(this.audioSettings, (settings) => {
            this.audioSettings = settings;
            this.audio.setSettings(settings);
            this.saveAudioSettings(settings);
        });
        $head.appendChild(audioControls.container);

        $head.appendChild(this.statusLabel);

        this.keymapPanel = new KeymapPanel(this.keyboard.getMapping(), (mapping) => {
            this.keyboard.setMapping(mapping);
            this.saveKeymap(mapping);
        });
        box.appendChild(this.keymapPanel.container);

        this.debugUI = new DebugUI(this.chip8);
        $head.appendChild(this.debugUI.container);

        this.disasmPanel = new DisassemblyPanel(this.chip8, this.breakpoints);
        $head.appendChild(this.disasmPanel.container);

        const fullscreenExit = document.createElement("button");
        fullscreenExit.type = "button";
        fullscreenExit.classList.add("fullscreen-exit");
        fullscreenExit.textContent = "退出全屏";
        fullscreenExit.addEventListener("click", () => {
            void this.toggleFullscreen();
        });
        box.appendChild(fullscreenExit);

        document.addEventListener("fullscreenchange", () => {
            const active = document.fullscreenElement === this.root;
            this.controls.setFullscreen(active);
            if (active) {
                this.root.scrollTop = 0;
            }
        });
    }

    public async run(): Promise<void> {
        await this.loadInitialRom();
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
        if (rom.id === this.currentRom.id && this.localName === null) {
            return;
        }
        this.pendingRom = rom;
    }

    private async applyRom(rom: RomOption): Promise<void> {
        try {
            await this.loadRom(rom);
        } catch (error) {
            console.error(`Failed to load ROM "${rom.id}"`, error);
            // 加载失败时把来源提示与下拉框恢复到仍在运行的 ROM
            this.updateSourceLabel();
        }
    }

    private async loadRom(rom: RomOption): Promise<void> {
        const url = `${import.meta.env.BASE_URL}${rom.file}`;
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Failed to load ROM: ${url} (HTTP ${response.status})`);
        }
        const bytes = new Uint8Array(await response.arrayBuffer());
        this.currentRom = rom;
        this.applyRomBytes(bytes, null);
        this.saveBuiltin(rom.id);
    }

    /** 读取本地文件并装载；大小与操作码错误交给核心和界面处理 */
    private async importFile(file: File): Promise<void> {
        try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            this.applyRomBytes(bytes, file.name);
            this.saveLocal(file.name, bytes);
            this.pendingRom = null;
        } catch (error) {
            console.error(`Failed to import ROM "${file.name}"`, error);
            this.sourceLabel.textContent = `无法导入：${file.name}`;
        }
    }

    /** 应用一段 ROM 字节（内置或本地），并同步缓存、画面与调试信息 */
    private applyRomBytes(bytes: Uint8Array, localName: string | null): void {
        this.chip8.loadRom(bytes);
        this.romBytes = bytes;
        this.localName = localName;
        this.breakpoints.clear();
        this.skipBreakpointOnce = null;

        this.keyboard.clearKeyBuffer();
        this.syncScreenSize();
        this.screen.render(this.chip8.getFrameBuffer());
        this.chip8.removeDrawFlag();
        this.debugUI.reset();
        this.lastTimerAt = performance.now();
        this.updateSourceLabel();
        this.disasmPanel.update();
    }

    private updateSourceLabel(): void {
        this.sourceLabel.textContent = this.localName
            ? `当前：本地 ${this.localName}`
            : `当前：${this.currentRom.name}`;
        if (this.localName) {
            this.romPicker.setLocal(this.localName);
        } else {
            this.romPicker.sync(this.currentRom.id);
        }
    }

    private async loadInitialRom(): Promise<void> {
        const fromUrl = this.readUrlRom();
        if (fromUrl) {
            await this.loadRom(fromUrl);
            return;
        }

        const saved = this.readStoredRom();
        if (saved?.kind === "local") {
            try {
                this.applyRomBytes(base64ToBytes(saved.data), saved.name);
                return;
            } catch (error) {
                console.error("Failed to restore local ROM", error);
            }
        }
        await this.loadRom(this.currentRom);
    }

    private readStoredRom(): StoredRom | null {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return null;
            const value: unknown = JSON.parse(raw);
            if (typeof value !== "object" || value === null) return null;
            const record = value as Record<string, unknown>;
            if (record.kind === "builtin" && typeof record.id === "string") {
                return { kind: "builtin", id: record.id };
            }
            if (record.kind === "local" && typeof record.name === "string" && typeof record.data === "string") {
                return { kind: "local", name: record.name, data: record.data };
            }
        } catch {
            // localStorage 不可用或内容损坏时回退到默认 ROM
        }
        return null;
    }

    private readSavedBuiltin(): RomOption | null {
        const saved = this.readStoredRom();
        if (saved?.kind !== "builtin") return null;
        return ROMS.find((rom) => rom.id === saved.id) ?? null;
    }

    private readUrlRom(): RomOption | null {
        try {
            const id = new URLSearchParams(window.location.search).get("rom");
            return id ? (ROMS.find((rom) => rom.id === id) ?? null) : null;
        } catch {
            return null;
        }
    }

    /** 让地址栏反映当前内置 ROM，便于分享/刷新；本地 ROM 则移除该参数 */
    private updateUrlRom(id: string | null): void {
        try {
            const url = new URL(window.location.href);
            if (id) {
                url.searchParams.set("rom", id);
            } else {
                url.searchParams.delete("rom");
            }
            window.history.replaceState(null, "", url);
        } catch {
            // URL 不可写时忽略，不影响模拟器
        }
    }

    private saveBuiltin(id: string): void {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({ kind: "builtin", id } satisfies StoredRom));
        } catch {
            // 忽略存储失败，ROM 仍可正常使用
        }
        this.updateUrlRom(id);
    }

    private saveLocal(name: string, bytes: Uint8Array): void {
        try {
            const data = bytesToBase64(bytes);
            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify({
                    kind: "local",
                    name,
                    data,
                } satisfies StoredRom),
            );
        } catch {
            // 忽略存储失败，ROM 仍可正常使用
        }
        this.updateUrlRom(null);
    }

    private readSavedKeymap(): (number | null)[] | null {
        try {
            const raw = localStorage.getItem(KEYMAP_KEY);
            if (!raw) return null;
            const value: unknown = JSON.parse(raw);
            if (!Array.isArray(value) || value.length !== 16) return null;
            if (!value.every((item) => item === null || (Number.isInteger(item) && item >= 0 && item < 256))) {
                return null;
            }
            return value as (number | null)[];
        } catch {
            return null;
        }
    }

    private saveKeymap(mapping: (number | null)[]): void {
        try {
            localStorage.setItem(KEYMAP_KEY, JSON.stringify(mapping));
        } catch {
            // 忽略存储失败，映射仍在当前会话生效
        }
    }

    private readAudioSettings(): AudioSettings {
        try {
            const raw = localStorage.getItem(AUDIO_KEY);
            if (!raw) return { ...DEFAULT_AUDIO_SETTINGS };
            const value = JSON.parse(raw) as Partial<AudioSettings>;
            const volume =
                typeof value.volume === "number"
                    ? Math.min(1, Math.max(0, value.volume))
                    : DEFAULT_AUDIO_SETTINGS.volume;
            const waveform =
                value.waveform === "sine" || value.waveform === "triangle" || value.waveform === "sawtooth"
                    ? value.waveform
                    : "square";
            return { volume, muted: Boolean(value.muted), waveform };
        } catch {
            return { ...DEFAULT_AUDIO_SETTINGS };
        }
    }

    private saveAudioSettings(settings: AudioSettings): void {
        try {
            localStorage.setItem(AUDIO_KEY, JSON.stringify(settings));
        } catch {
            // 忽略存储失败，设置仍在当前会话生效
        }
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
            const pc = this.chip8.getPC();
            this.skipBreakpointOnce = this.breakpoints.has(pc) ? pc : null;
        } else {
            this.skipBreakpointOnce = null;
        }
        this.disasmPanel.update();
    }

    /** 暂停并执行一条指令；单步不推进 60 Hz 定时器 */
    public step(): void {
        if (!this.paused) {
            this.paused = true;
            this.controls.setPaused(true);
        }

        this.skipBreakpointOnce = null;
        this.chip8.setKeyBuffer(this.keyboard.getKeyBuffer());
        this.chip8.run();
        this.syncScreenSize();
        if (this.chip8.isNeedRedraw()) {
            this.screen.render(this.chip8.getFrameBuffer());
            this.chip8.removeDrawFlag();
        }
        this.debugUI.update();
        this.disasmPanel.update();
    }

    /** 用缓存的 ROM 字节重新装载当前 ROM，不重新发起网络请求 */
    public reset(): void {
        if (!this.romBytes) {
            return;
        }

        this.chip8.loadRom(this.romBytes);
        this.keyboard.clearKeyBuffer();
        this.syncScreenSize();
        this.screen.render(this.chip8.getFrameBuffer());
        this.chip8.removeDrawFlag();
        this.debugUI.reset();
        this.lastTimerAt = performance.now();
        this.skipBreakpointOnce = null;
        this.updateSourceLabel();
        this.disasmPanel.update();
    }

    private async toggleFullscreen(): Promise<void> {
        try {
            if (document.fullscreenElement) {
                await document.exitFullscreen();
            } else {
                await this.root.requestFullscreen();
            }
        } catch (error) {
            console.error("Failed to toggle fullscreen", error);
        }
    }

    /** 保存当前虚拟机状态到 localStorage（单槽位）。 */
    public saveState(): void {
        try {
            const state = this.chip8.getState();
            const rom = this.localName ?? this.currentRom.name;
            localStorage.setItem(SAVESTATE_KEY, JSON.stringify({ state, rom, savedAt: Date.now() }));
            this.setStatus(`已存档：${rom}`);
        } catch (error) {
            console.error("Failed to save state", error);
            this.setStatus("存档失败");
        }
    }

    /** 从 localStorage 恢复最近一次存档；损坏时保持当前状态。 */
    public loadState(): void {
        try {
            const raw = localStorage.getItem(SAVESTATE_KEY);
            if (!raw) {
                this.setStatus("没有可读取的存档");
                return;
            }
            const saved = JSON.parse(raw) as {
                state?: ChipState;
                rom?: string;
            };
            if (!saved.state) {
                throw new Error("Missing state");
            }
            this.chip8.loadState(saved.state);
            this.keyboard.clearKeyBuffer();
            this.syncScreenSize();
            this.screen.render(this.chip8.getFrameBuffer());
            this.chip8.removeDrawFlag();
            this.debugUI.reset();
            this.lastTimerAt = performance.now();
            this.skipBreakpointOnce = null;
            this.disasmPanel.update();
            this.setStatus(`已读档：${saved.rom ?? "未知 ROM"}`);
        } catch (error) {
            console.error("Failed to load state", error);
            this.setStatus("存档损坏，无法读取");
        }
    }

    private setStatus(text: string): void {
        this.statusLabel.textContent = text;
        if (this.statusTimer !== undefined) {
            window.clearTimeout(this.statusTimer);
        }
        this.statusTimer = window.setTimeout(() => {
            this.statusLabel.textContent = "";
            this.statusTimer = undefined;
        }, 2500);
    }

    private syncScreenSize(): void {
        const width = this.chip8.getWidth();
        const height = this.chip8.getHeight();
        if (width !== this.screen.getWidth() || height !== this.screen.getHeight()) {
            this.screen.resize(width, height);
        }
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
            if (this.chip8.isHalted()) {
                this.paused = true;
                this.controls.setPaused(true);
                this.setStatus("程序已退出");
                this.debugUI.update();
                break;
            }
            const pc = this.chip8.getPC();
            if (this.skipBreakpointOnce === pc) {
                this.skipBreakpointOnce = null;
            } else if (this.breakpoints.has(pc)) {
                this.paused = true;
                this.controls.setPaused(true);
                this.setStatus(`命中断点：0x${pc.toString(16).toUpperCase().padStart(3, "0")}`);
                this.debugUI.update();
                break;
            }
            this.chip8.run();
        }

        this.syncScreenSize();
        if (this.chip8.isNeedRedraw()) {
            this.screen.render(this.chip8.getFrameBuffer());
            this.chip8.removeDrawFlag();
            this.debugUI.update();
        }
        this.disasmPanel.update();
    }

    private sleep(ms: number): Promise<void> {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }
}
