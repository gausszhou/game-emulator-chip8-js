function keyLabel(code: number | null): string {
    if (code === null) return "未绑定";
    if (code >= 65 && code <= 90) return String.fromCharCode(code);
    if (code >= 48 && code <= 57) return String.fromCharCode(code);
    if (code === 32) return "Space";
    if (code === 13) return "Enter";
    if (code === 27) return "Esc";
    return `Key ${code}`;
}

function chipLabel(key: number): string {
    return key.toString(16).toUpperCase();
}

/** 物理键盘映射配置面板：点击“修改”后按下新键。 */
export class KeymapPanel {
    public readonly container: HTMLElement;
    private readonly grid: HTMLElement;
    private mapping: (number | null)[];
    private pending: number | null = null;
    private readonly onChange: (mapping: (number | null)[]) => void;

    constructor(initial: readonly (number | null)[], onChange: (mapping: (number | null)[]) => void) {
        this.mapping = [...initial];
        this.onChange = onChange;

        this.container = document.createElement("div");
        this.container.classList.add("keymap-overlay");
        this.container.hidden = true;

        const panel = document.createElement("div");
        panel.classList.add("keymap-panel");
        panel.setAttribute("role", "dialog");
        panel.setAttribute("aria-label", "键盘映射");

        const header = document.createElement("div");
        header.classList.add("keymap-header");
        const title = document.createElement("h2");
        title.textContent = "键盘映射";
        const close = document.createElement("button");
        close.type = "button";
        close.textContent = "关闭";
        close.addEventListener("click", () => this.close());
        header.append(title, close);

        const hint = document.createElement("p");
        hint.classList.add("keymap-hint");
        hint.textContent = "点击“修改”后按下新的物理键；Esc 取消本次修改。";

        this.grid = document.createElement("div");
        this.grid.classList.add("keymap-grid");

        panel.append(header, hint, this.grid);
        this.container.appendChild(panel);
        this.container.addEventListener("click", (event) => {
            if (event.target === this.container) {
                this.close();
            }
        });

        window.addEventListener("keydown", this.onKeyDown, true);
        this.render();
    }

    public open(): void {
        this.container.hidden = false;
        this.pending = null;
        this.render();
    }

    public close(): void {
        this.pending = null;
        this.container.hidden = true;
        this.render();
    }

    private render(): void {
        this.grid.replaceChildren();
        for (let chipKey = 0; chipKey < 16; chipKey++) {
            const row = document.createElement("div");
            row.classList.add("keymap-row");

            const chip = document.createElement("span");
            chip.classList.add("keymap-chip");
            chip.textContent = chipLabel(chipKey);

            const key = document.createElement("span");
            key.classList.add("keymap-key");
            key.textContent = this.pending === chipKey ? "按键中…" : keyLabel(this.mapping[chipKey] ?? null);

            const button = document.createElement("button");
            button.type = "button";
            button.textContent = "修改";
            button.addEventListener("click", () => {
                this.pending = chipKey;
                this.render();
            });

            row.append(chip, key, button);
            this.grid.appendChild(row);
        }
    }

    private onKeyDown = (event: KeyboardEvent): void => {
        if (this.pending === null || this.container.hidden) return;
        event.preventDefault();
        event.stopPropagation();

        if (event.key === "Escape") {
            this.pending = null;
            this.render();
            return;
        }

        const code = event.keyCode || event.which;
        if (!code) return;

        for (let i = 0; i < this.mapping.length; i++) {
            if (this.mapping[i] === code) {
                this.mapping[i] = null;
            }
        }
        this.mapping[this.pending] = code;
        this.pending = null;
        this.onChange([...this.mapping]);
        this.render();
    };
}
