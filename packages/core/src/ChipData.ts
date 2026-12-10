export class ChipData {
    /**
     * Fontset in bytes
     * Memory position 0x50
     */
    public static fontset = [
        0xf0,
        0x90,
        0x90,
        0x90,
        0xf0, // 0
        0x20,
        0x60,
        0x20,
        0x20,
        0x70, // 1
        0xf0,
        0x10,
        0xf0,
        0x80,
        0xf0, // 2
        0xf0,
        0x10,
        0xf0,
        0x10,
        0xf0, // 3
        0x90,
        0x90,
        0xf0,
        0x10,
        0x10, // 4
        0xf0,
        0x80,
        0xf0,
        0x10,
        0xf0, // 5
        0xf0,
        0x80,
        0xf0,
        0x90,
        0xf0, // 6
        0xf0,
        0x10,
        0x20,
        0x40,
        0x40, // 7
        0xf0,
        0x90,
        0xf0,
        0x90,
        0xf0, // 8
        0xf0,
        0x90,
        0xf0,
        0x10,
        0xf0, // 9
        0xf0,
        0x90,
        0xf0,
        0x90,
        0x90, // A
        0xe0,
        0x90,
        0xe0,
        0x90,
        0xe0, // B
        0xf0,
        0x80,
        0x80,
        0x80,
        0xf0, // C
        0xe0,
        0x90,
        0x90,
        0x90,
        0xe0, // D
        0xf0,
        0x80,
        0xf0,
        0x80,
        0xf0, // E
        0xf0,
        0x80,
        0xf0,
        0x80,
        0x80, // F
    ];

    /**
     * 高分辨率字体：把 5 行 4 位字形横向展开为 8 位，再逐行重复成 10 行。
     * 16 个字符共 160 字节，装载到 0xA0。
     */
    public static highFontset = ChipData.buildHighFontset();

    private static buildHighFontset(): number[] {
        const bytes: number[] = [];
        for (let character = 0; character < 16; character++) {
            for (let row = 0; row < 5; row++) {
                const nibble = (ChipData.fontset[character * 5 + row] ?? 0) >> 4;
                let expanded = 0;
                for (let bit = 0; bit < 4; bit++) {
                    if (nibble & (8 >> bit)) {
                        expanded |= 0xc0 >> (bit * 2);
                    }
                }
                bytes.push(expanded, expanded);
            }
        }
        return bytes;
    }
}
