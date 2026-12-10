export interface ControlHandlers {
    togglePause: () => void;
    step: () => void;
    reset: () => void;
    importRom: () => void;
    openKeymap: () => void;
}

/** 暂停 / 继续、单步与重置控制 */
export class Controls {
    public readonly container: HTMLElement;
    private readonly pauseButton: HTMLButtonElement;

    constructor(handlers: ControlHandlers) {
        this.container = document.createElement("div");
        this.container.classList.add("controls");

        this.pauseButton = this.button("暂停", "暂停或继续执行", () => handlers.togglePause());
        const stepButton = this.button("单步", "暂停并执行一条指令", () => handlers.step());
        const resetButton = this.button("重置", "重新装载当前 ROM", () => handlers.reset());
        const importButton = this.button("导入", "导入本地 .c8 ROM", () => handlers.importRom());
        const keymapButton = this.button("键位", "配置物理键盘映射", () => handlers.openKeymap());

        this.container.append(this.pauseButton, stepButton, resetButton, importButton, keymapButton);
    }

    public setPaused(paused: boolean): void {
        this.pauseButton.textContent = paused ? "继续" : "暂停";
        this.pauseButton.setAttribute("aria-pressed", String(paused));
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
