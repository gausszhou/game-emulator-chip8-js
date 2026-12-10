import { expect, test } from "@playwright/test";
import { canvasPixel, importRom } from "./helpers";

test("XO-CHIP 双平面在 Canvas 上呈现不同颜色", async ({ page }) => {
    const rom = new Uint8Array(34);
    rom.set([
        0x00,
        0xff, // hires
        0x60,
        0x00, // V0 = 0
        0x61,
        0x00, // V1 = 0
        0xa2,
        0x20, // I = 0x220（sprite）
        0xf3,
        0x01, // plane 3
        0xd0,
        0x11, // 画 8×1 sprite 到两个平面
        0x00,
        0xfd, // 退出
    ]);
    rom[32] = 0x80;
    rom[33] = 0x40;

    await page.goto("/");
    await importRom(page, "xo-colors.ch8", rom);

    await expect
        .poll(async () => await page.locator(".screen-canvas").evaluate((canvas: HTMLCanvasElement) => canvas.width))
        .toBe(1280);
    await expect.poll(async () => canvasPixel(page, 5, 5)).toEqual([255, 255, 255, 255]);
    expect(await canvasPixel(page, 15, 5)).toEqual([255, 204, 0, 255]);
    expect(await canvasPixel(page, 25, 5)).toEqual([0, 0, 0, 255]);
});
