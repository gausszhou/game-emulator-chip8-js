/** 常见 CHIP-8 解释器在边界行为上的差异开关；默认全部关闭，保持原版语义。 */
export interface Quirks {
    /** 8XY1/8XY2/8XY3 执行后把 VF 置 0（CHIP-48 行为） */
    vfReset: boolean;
    /** 8XY6/8XYE 从 VY 取值并写回 VX（CHIP-48 行为） */
    shiftUsesVY: boolean;
    /** FX55/FX65 结束后 I 增加 X + 1 */
    memoryIncrement: boolean;
    /** BNNN 使用 BXNN 中的 VX 作为基址（CHIP-48 行为） */
    jumpUsesVX: boolean;
    /** DXYN 越界时裁剪而不是环绕 */
    clipSprites: boolean;
}

export const DEFAULT_QUIRKS: Readonly<Quirks> = Object.freeze({
    vfReset: false,
    shiftUsesVY: false,
    memoryIncrement: false,
    jumpUsesVX: false,
    clipSprites: false,
});
