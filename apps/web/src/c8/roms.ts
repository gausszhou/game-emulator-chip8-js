export interface RomOption {
    /** 选项值，同时用于状态判断 */
    id: string;
    /** 下拉框展示名称 */
    name: string;
    /** 相对 Vite base 的 ROM 路径 */
    file: string;
}

/** 内置 ROM 列表（public/programs 下） */
export const ROMS: RomOption[] = [
    { id: "pong2", name: "Pong 2", file: "programs/pong2.c8" },
    { id: "invaders", name: "Space Invaders", file: "programs/invaders.c8" },
    { id: "tetris", name: "Tetris", file: "programs/tetris.c8" },
];
