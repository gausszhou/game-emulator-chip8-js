import { getLogger } from "loglevel";
const logger = getLogger("Keyboard");
logger.setLevel("debug");
/**
 * 键盘设备
 * 模拟 CHIP-8 键盘布局
 * 共 16 个键位，对应 0-F
 * 按键布局：
 * 1 2 3 C
 * 4 5 6 D
 * 7 8 9 E
 * A 0 B F
 */
/** 默认物理键映射：数组下标为 CHIP-8 键位 0–F，值为 KeyboardEvent.keyCode。 */
export const DEFAULT_KEYMAP: readonly (number | null)[] = [
    0x58, // 0 -> X
    0x31, // 1 -> 1
    0x32, // 2 -> 2
    0x33, // 3 -> 3
    0x51, // 4 -> Q
    0x57, // 5 -> W
    0x45, // 6 -> E
    0x41, // 7 -> A
    0x53, // 8 -> S
    0x44, // 9 -> D
    0x5a, // A -> Z
    0x43, // B -> C
    0x34, // C -> 4
    0x52, // D -> R
    0x46, // E -> F
    0x56, // F -> V
];

export class Keyboard {
    private container: HTMLElement;
    private keyPanel: HTMLDivElement;
    private keyBuffer: number[];
    private keyIdToKey: number[];
    private chipToKeyCode: (number | null)[] = [];
    private pressedVirtualKey: number | null = null;

    constructor(container: HTMLElement, mapping: readonly (number | null)[] = DEFAULT_KEYMAP) {
        this.container = container;
        this.keyPanel = this.createKeyboardPanel();
        this.container.appendChild(this.keyPanel);
        this.keyBuffer = new Array(16).fill(0);
        this.keyIdToKey = new Array(256).fill(-1);
        this.setMapping(mapping);
        this.bindPanelPointer();
    }

    private createKeyboardPanel() {
        const panel = document.createElement("div");
        panel.classList.add("keyboard-panel");
        const keys = [
            ["1", "2", "3", "C"],
            ["4", "5", "6", "D"],
            ["7", "8", "9", "E"],
            ["A", "0", "B", "F"],
        ];
        keys.forEach((row) => {
            const rowItem = document.createElement("div");
            rowItem.classList.add("row");
            row.forEach((item) => {
                const keyItem = document.createElement("div");
                keyItem.innerText = item;
                keyItem.dataset.value = `0x${item}`;
                keyItem.classList.add("key");
                rowItem.appendChild(keyItem);
            });
            panel.appendChild(rowItem);
        });
        return panel;
    }

    updateRender() {
        const keys = this.keyPanel.getElementsByClassName("key");
        const map: Map<number, number> = new Map();
        this.keyBuffer.forEach((value, key) => {
            map.set(key, value);
        });
        Array.from(keys).forEach((item) => {
            const key = (item as HTMLElement).dataset.value;
            const flag = map.get(Number(key));
            if (flag === 1) {
                item.classList.add("key-down");
            } else {
                item.classList.remove("key-down");
            }
        });
    }

    /**
     * 设置物理键映射。mapping 下标为 CHIP-8 键位，值为 keyCode；null 表示未绑定。
     */
    public setMapping(mapping: readonly (number | null)[]): void {
        if (mapping.length !== 16) {
            throw new RangeError("Keymap must contain 16 entries");
        }
        this.keyIdToKey.fill(-1);
        this.chipToKeyCode = [];
        mapping.forEach((keyCode, chipKey) => {
            const code = typeof keyCode === "number" && keyCode >= 0 && keyCode < 256 ? keyCode : null;
            this.chipToKeyCode[chipKey] = code;
            if (code !== null) {
                this.keyIdToKey[code] = chipKey;
            }
        });
    }

    /** 返回当前物理键映射的副本。 */
    public getMapping(): (number | null)[] {
        return [...this.chipToKeyCode];
    }

    /**
     * 处理按键按下事件
     * @param keyCode 按键代码
     */
    public keyPressed(keyCode: number): void {
        const key = this.keyIdToKey[keyCode];
        logger.debug(`keyPressed: ${keyCode} -> ${key}`);
        if (key !== -1) {
            this.keyBuffer[key!] = 1;
        }
        this.updateRender();
    }

    /**
     * 处理按键释放事件
     * @param keyCode 按键代码
     */
    public keyReleased(keyCode: number): void {
        const key = this.keyIdToKey[keyCode];
        if (key !== -1) {
            this.keyBuffer[key!] = 0;
        }
        this.updateRender();
    }

    /**
     * 获取按键缓冲区
     * @returns 按键状态数组
     */
    public getKeyBuffer(): number[] {
        return this.keyBuffer;
    }

    /**
     * 获取指定按键的状态
     * @param key 按键编号 (0-15)
     * @returns 按键状态 (0: 未按下, 1: 按下)
     */
    public getKeyState(key: number): number {
        if (key >= 0 && key < this.keyBuffer.length) {
            return this.keyBuffer[key]!;
        }
        return 0;
    }

    /**
     * 清空按键缓冲区
     */
    public clearKeyBuffer(): void {
        for (let i = 0; i < this.keyBuffer.length; i++) {
            this.keyBuffer[i] = 0;
        }
        this.updateRender();
    }

    /**
     * 绑定到 DOM 键盘事件
     * @param element 要绑定事件的 DOM 元素
     */
    public bindToElement(element: HTMLElement): void {
        logger.debug("bindToElement", element);
        element.addEventListener("keydown", (event: KeyboardEvent) => {
            this.keyPressed(event.keyCode || event.which);
        });

        element.addEventListener("keyup", (event: KeyboardEvent) => {
            this.keyReleased(event.keyCode || event.which);
        });
    }

    /**
     * 屏幕键盘的指针按下处理：按住期间按键保持按下，松开后释放。
     * 同时覆盖鼠标与触摸（Pointer Events）。
     */
    private bindPanelPointer(): void {
        this.keyPanel.addEventListener("pointerdown", (event: PointerEvent) => {
            if (event.pointerType === "mouse" && event.button !== 0) return;
            const key = this.resolveKey(event.target);
            if (key === null) return;
            event.preventDefault();
            this.pressedVirtualKey = key;
            this.keyBuffer[key] = 1;
            this.updateRender();
        });

        // 在 window 上监听释放，避免指针移出键盘后按键卡在按下状态
        window.addEventListener("pointerup", this.releaseVirtualKey);
        window.addEventListener("pointercancel", this.releaseVirtualKey);
    }

    private releaseVirtualKey = (): void => {
        if (this.pressedVirtualKey === null) return;
        this.keyBuffer[this.pressedVirtualKey] = 0;
        this.pressedVirtualKey = null;
        this.updateRender();
    };

    private resolveKey(target: EventTarget | null): number | null {
        if (!(target instanceof HTMLElement)) return null;
        const keyElement = target.closest<HTMLElement>(".key");
        if (!keyElement) return null;
        const key = Number(keyElement.dataset.value);
        return Number.isInteger(key) && key >= 0 && key < 16 ? key : null;
    }
}
