# 贡献指南

感谢参与 CHIP-8 模拟器。本文说明本地开发、测试、提交与发布流程；开始前建议先读 [README](./README.md)、[CONTEXT](./CONTEXT.md)、[WIKI](./WIKI.md) 与 [ROADMAP](./ROADMAP.md)。

## 开发环境

需要 Node.js >= 20、pnpm >= 10；仓库使用 pnpm workspace 与 catalog 管理依赖。

```bash
pnpm install
pnpm dev        # http://127.0.0.1:9828
pnpm test       # 核心单测
pnpm test:e2e   # Playwright 端到端测试
pnpm build      # 输出到仓库根 dist/
```

首次运行 e2e 前安装 Chromium：

```bash
pnpm exec playwright install chromium
```

## 仓库结构

| 路径 | 说明 |
| --- | --- |
| `packages/core/src` | 与 DOM 无关的虚拟机：`Chip`、内存、寄存器、显示、定时器、反汇编与状态 |
| `packages/core/test` | Vitest 单测、兼容性 ROM fixtures 与快照 |
| `apps/web/src/c8` | 浏览器宿主：执行循环、Canvas、键盘、音频、存档、调试面板 |
| `apps/web/public/programs` | 内置 ROM |
| `e2e` | Playwright 用例 |
| `docs` | ADR、演示 GIF 等文档资源 |

依赖方向固定为 `chip8-web → chip8-core`。核心不得引入 DOM、浏览器 API 或 Web 运行时依赖；ROM 与音频设备由宿主注入。

## 代码约定

- TypeScript strict；避免 `any`，公共 API 需要显式类型与简短 JSDoc。
- 遵循 `.prettierrc`：4 空格、双引号、分号、120 列。
- 运行 `pnpm format` 格式化；提交前至少执行 `pnpm lint`、`pnpm format:check`、`pnpm typecheck`。
- 领域术语以 [CONTEXT](./CONTEXT.md) 为准；架构决策记录在 [`docs/adr`](./docs/adr)。
- 新增行为优先补测试，再改实现；不要用放宽阈值或跳过用例来“修复”失败。

## 测试与 ROM fixtures

核心测试覆盖标准 CHIP-8、SCHIP、XO-CHIP、quirks、状态迁移、反汇编、兼容性 ROM 与扩展快照：

```bash
pnpm test
pnpm test:coverage   # 阈值：statements 90 / branches 80 / functions 95 / lines 92
```

- 兼容性 ROM 放在 `packages/core/test/fixtures/roms`，必须记录来源、许可证与 SHA-256。
- 新增/替换 ROM 后同步更新 `roms.test.ts` 与 `extensions.test.ts` 的快照；快照变化需确认是预期行为。
- 修改显示、键盘、ROM 切换或执行循环时，补一条 Playwright 用例或更新 `e2e` 断言。
- 调试单条 opcode 时优先在 `opcodes.test.ts` / `schip.test.ts` / `xo.test.ts` 写最小程序，避免只测内部方法。

## 提交规范

采用 Conventional Commits，前缀与中文主题，正文用短横线列出关键改动：

```text
feat(web): 增加 ROM 拖放导入

- 支持拖放 .c8 文件并持久化到 localStorage
- 导入失败时显示错误状态
```

常用前缀：`feat`、`fix`、`test`、`docs`、`chore`、`refactor`、`perf`、`ci`。一个提交只做一件事；路线图步骤完成即提交，不要把无关改动混在一起。

## Pull Request

提交前确认：

- 工作区干净，改动范围与描述一致。
- `pnpm lint`、`pnpm format:check`、`pnpm lint:md` 通过。
- `pnpm typecheck`、`pnpm test`、`pnpm build` 通过；涉及界面时 `pnpm test:e2e` 通过。
- 新增源文件已纳入覆盖率统计，没有明显未测试分支。
- 文档、CHANGELOG 与路线图按需更新。
- PR 描述包含动机、行为变化、验证命令与截图/GIF（界面改动）。

## 发布

发布由维护者执行，详见 [README 的发布章节](./README.md#发布)。`pnpm release:patch` 等命令会同步版本、更新 CHANGELOG、运行检查、提交并推送 tag；tag 触发 Release 工作流生成 zip 与 GitHub Release。

## 许可证

项目使用 [Apache License 2.0](./LICENSE)。提交即表示同意以该许可证发布；引入第三方 ROM、字体或代码时必须兼容并保留版权声明。
