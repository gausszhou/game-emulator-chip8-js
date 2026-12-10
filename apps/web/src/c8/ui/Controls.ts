export interface ControlHandlers {
    togglePause: () => void;
    step: () => void;
    reset: () => void;
    importRom: () => void;
    openKeymap: () => void;
    saveState: () => void;
    loadState: () => void;
    toggleFullscreen: () => void;
}

/** 暂停 / 继续、单步与重置控制 */
export class Controls {
    public readonly container: HTMLElement;
    private readonly pauseButton: HTMLButtonElement;
    private readonly fullscreenButton: HTMLButtonElement;

    constructor(handlers: ControlHandlers) {
        this.container = document.createElement("div");
        this.container.classList.add("controls");

        this.pauseButton = this.button("暂停", "暂停或继续执行", () => handlers.togglePause());
        const stepButton = this.button("单步", "暂停并执行一条指令", () => handlers.step());
        const resetButton = this.button("重置", "重新装载当前 ROM", () => handlers.reset());
        const importButton = this.button("导入", "导入本地 .c8 ROM", () => handlers.importRom());
        const keymapButton = this.button("键位", "配置物理键盘映射", () => handlers.openKeymap());
        const saveButton = this.button("存档", "把当前虚拟机状态保存到 localStorage", () => handlers.saveState());
        const loadButton = this.button("读档", "从 localStorage 恢复虚拟机状态", () => handlers.loadState());
        this.fullscreenButton = this.button("全屏", "进入全屏", () => handlers.toggleFullscreen());

        this.container.append(
            this.pauseButton,
            stepButton,
            resetButton,
            importButton,
            keymapButton,
            saveButton,
            loadButton,
            this.fullscreenButton,
        );
    }

    public setPaused(paused: boolean): void {
        this.pauseButton.textContent = paused ? "继续" : "暂停";
        this.pauseButton.setAttribute("aria-pressed", String(paused));
    }

    public setFullscreen(active: boolean): void {
        this.fullscreenButton.textContent = active ? "退出全屏" : "全屏";
        this.fullscreenButton.setAttribute("aria-pressed", String(active));
        this.fullscreenButton.title = active ? "退出全屏" : "进入全屏";
    }

    private button(text: string, title: string, onClick: () => void): HTMLButtonElement {
        const button = document.createElement("button");
        button.type = "button";
        button.classList.add("control-button");
        button.textContent = text;
        button.title = title;
        button.addEventListener("click", onClick);
        return button;
    }
}
