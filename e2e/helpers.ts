import { expect, type Page } from "@playwright/test";

export interface CanvasStats {
    width: number;
    height: number;
    lit: number;
}

export async function canvasStats(page: Page): Promise<CanvasStats> {
    return page.locator(".screen-canvas").evaluate((canvas: HTMLCanvasElement) => {
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas 2D context unavailable");
        const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
        let lit = 0;
        for (let i = 0; i < data.length; i += 4) {
            if (data[i] !== 0 || data[i + 1] !== 0 || data[i + 2] !== 0) lit++;
        }
        return { width: canvas.width, height: canvas.height, lit };
    });
}

export async function canvasPixel(page: Page, x: number, y: number): Promise<number[]> {
    return page.locator(".screen-canvas").evaluate(
        (canvas: HTMLCanvasElement, point) => {
            const context = canvas.getContext("2d");
            if (!context) throw new Error("Canvas 2D context unavailable");
            const data = context.getImageData(point.x, point.y, 1, 1).data;
            return Array.from(data);
        },
        { x, y },
    );
}

export async function importRom(page: Page, name: string, bytes: Uint8Array): Promise<void> {
    await page.locator('input[type="file"]').setInputFiles({
        name,
        mimeType: "application/octet-stream",
        buffer: Buffer.from(bytes),
    });
    await expect(page.locator(".rom-source")).toContainText(name);
}
