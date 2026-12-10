import { expect, test } from "@playwright/test";
import { canvasPixel, canvasStats, importRom } from "./helpers";

test("等待按键的 ROM 在按下物理键后绘制像素", async ({ page }) => {
    const rom = new Uint8Array(11);
    rom.set([
        0xf0,
        0x0a, // V0 = 等待按键
        0x61,
        0x00, // V1 = 0
        0xa2,
        0x0a, // I = 0x20A（sprite）
        0xd0,
        0x11, // 在 (V0, V1) 画一行
        0x12,
        0x08, // 循环
    ]);
    rom[10] = 0x80;

    await page.goto("/");
    await importRom(page, "key-test.ch8", rom);
    await expect.poll(async () => (await canvasStats(page)).lit).toBe(0);

    await page.locator(".screen-canvas").click();
    await page.keyboard.down("w"); // 默认键位：CHIP-8 5 -> W
    await expect.poll(async () => (await canvasStats(page)).lit).toBeGreaterThan(0);
    await page.keyboard.up("w");

    expect(await canvasPixel(page, 5 * 10 + 5, 5)).toEqual([255, 255, 255, 255]);
    expect(await canvasPixel(page, 4 * 10 + 5, 5)).toEqual([0, 0, 0, 255]);
});
