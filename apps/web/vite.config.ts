import { fileURLToPath } from "node:url";
import path from "node:path";
import { config as loadEnv } from "dotenv";
import { defineConfig } from "vite";

const appRoot = fileURLToPath(new URL(".", import.meta.url));
const repoRoot = path.resolve(appRoot, "../..");

// shells/*.sh 仍按旧约定在仓库根目录写 .env，这里显式加载以保持部署流程不变
loadEnv({ path: path.resolve(repoRoot, ".env") });

// VITE_BUILD_DIR 仍相对仓库根目录解析（默认 dist），与归档脚本、部署脚本保持一致
const outDir = path.resolve(repoRoot, process.env.VITE_BUILD_DIR || "dist");

export default defineConfig({
    base: process.env.VITE_BASE_URL || "/",
    envDir: repoRoot,
    server: {
        port: 9828,
    },
    build: {
        outDir,
        emptyOutDir: true,
    },
});
