/** 存档格式版本；字段变化时递增。 */
export const CHIP8_STATE_VERSION = 3;

/** 可序列化的完整虚拟机状态。 */
export interface ChipState {
    version: number;
    memory: number[];
    v: number[];
    i: number;
    pc: number;
    stack: number[];
    sp: number;
    delayTimer: number;
    soundTimer: number;
    display: number[];
    highResolution: boolean;
    halted: boolean;
    planeMask: number;
    needRedraw: boolean;
}
