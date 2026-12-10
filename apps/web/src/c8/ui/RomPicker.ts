import type { RomOption } from "../roms";

/** ROM 选择器：下拉框 + 当前选中状态 */
export class RomPicker {
    public readonly container: HTMLElement;
    private readonly select: HTMLSelectElement;
    private localOption: HTMLOptionElement | null = null;

    constructor(roms: readonly RomOption[], selectedId: string, onSelect: (rom: RomOption) => void) {
        this.container = document.createElement("label");
        this.container.classList.add("rom-picker");

        const label = document.createElement("span");
        label.textContent = "ROM";

        this.select = document.createElement("select");
        this.select.classList.add("rom-select");
        this.select.setAttribute("aria-label", "选择 ROM");

        for (const rom of roms) {
            const option = document.createElement("option");
            option.value = rom.id;
            option.textContent = rom.name;
            if (rom.id === selectedId) {
                option.selected = true;
            }
            this.select.appendChild(option);
        }

        this.select.addEventListener("change", () => {
            if (this.select.value === "__local__") {
                return;
            }
            const rom = roms.find((item) => item.id === this.select.value);
            if (rom) {
                onSelect(rom);
            }
        });

        this.container.append(label, this.select);
    }

    /** 同步下拉框显示（例如加载失败时回滚），并移除本地 ROM 选项 */
    public sync(id: string): void {
        this.clearLocal();
        this.select.value = id;
    }

    /** 显示并选中当前本地导入的 ROM */
    public setLocal(name: string): void {
        this.clearLocal();
        this.localOption = document.createElement("option");
        this.localOption.value = "__local__";
        this.localOption.textContent = `本地：${name}`;
        this.select.appendChild(this.localOption);
        this.select.value = "__local__";
    }

    private clearLocal(): void {
        if (this.localOption) {
            this.localOption.remove();
            this.localOption = null;
        }
    }
}
