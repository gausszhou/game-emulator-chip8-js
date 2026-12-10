/** 速度选项：cyclesPerFrame 按 60 Hz 帧循环换算为每秒指令数 */
export interface SpeedOption {
    id: string;
    label: string;
    cyclesPerFrame: number;
}

export const SPEEDS: readonly SpeedOption[] = [
    { id: "300", label: "300 指令/秒", cyclesPerFrame: 5 },
    { id: "600", label: "600 指令/秒", cyclesPerFrame: 10 },
    { id: "1200", label: "1200 指令/秒", cyclesPerFrame: 20 },
    { id: "2400", label: "2400 指令/秒", cyclesPerFrame: 40 },
];

/** 执行速度选择器 */
export class SpeedPicker {
    public readonly container: HTMLElement;
    private readonly select: HTMLSelectElement;

    constructor(options: readonly SpeedOption[], selectedId: string, onChange: (option: SpeedOption) => void) {
        this.container = document.createElement("label");
        this.container.classList.add("speed-picker");

        const label = document.createElement("span");
        label.textContent = "速度";

        this.select = document.createElement("select");
        this.select.classList.add("speed-select");
        this.select.setAttribute("aria-label", "选择执行速度");

        for (const option of options) {
            const item = document.createElement("option");
            item.value = option.id;
            item.textContent = option.label;
            if (option.id === selectedId) {
                item.selected = true;
            }
            this.select.appendChild(item);
        }

        this.select.addEventListener("change", () => {
            const option = options.find((item) => item.id === this.select.value);
            if (option) {
                onChange(option);
            }
        });

        this.container.append(label, this.select);
    }

    public sync(id: string): void {
        this.select.value = id;
    }
}
