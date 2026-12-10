import { expect, test } from "@playwright/test";
import { canvasStats } from "./helpers";

test("切换内置 ROM 后持续渲染画面", async ({ page }) => {
    await page.goto("/");
    const canvas = page.locator(".screen-canvas");
    await expect(canvas).toBeVisible();

    await expect.poll(async () => (await canvasStats(page)).lit).toBeGreaterThan(0);

    for (const [id, label] of [
        ["tetris", "Tetris"],
        ["invaders", "Space Invaders"],
        ["pong2", "Pong 2"],
    ] as const) {
        await page.locator(".rom-select").selectOption(id);
        await expect(page.locator(".rom-source")).toContainText(label);
        await expect.poll(async () => (await canvasStats(page)).lit, { timeout: 5_000 }).toBeGreaterThan(0);
        const stats = await canvasStats(page);
        expect(stats.width).toBe(640);
        expect(stats.height).toBe(320);
    }
});
