# Roadmap

当前发布版本为 `v0.0.2`（2025-12-12）；`main` 上已有一批未发布改动（workspace 拆分、核心修复、ROM 选择器、CI、0.0.3 质量底座等），详见 [CHANGELOG.md](./CHANGELOG.md)。

图例：✅ 已完成 · 🚧 进行中 · 📋 计划中

## 0.0.3：稳定与可测

质量底座已完成：逐指令测试、ROM 显存快照、60 Hz 定时器与速度调节。

- [ ] 发布 `v0.0.3`：把当前未发布改动整理进 CHANGELOG 并打 tag
- [x] 补全 35 条标准指令的逐条单测（含边界值与 `VF` 标志）
- [x] 为三个内置 ROM 增加自动化冒烟测试（装载、运行固定指令数、显存快照）
- [x] 定时器改为 60 Hz 时间驱动，与指令执行解耦；提供可配置的 cycles per frame / 速度上限
- [x] 抽离 quirk 配置：`VF` reset、`8XY6/8XYE` 参数、`FX55/FX65` 的 `I` 增量、裁剪与跳转语义
- [x] Web 端速度调节（顶部下拉框：300 / 600 / 1200 / 2400 条指令/秒）
- [x] Web 端暂停 / 单步 / 重置
- [x] 支持本地 ROM 导入（拖拽或文件选择），并记住上次选择

## 0.1.0：可玩性与调试

- [ ] 键盘映射配置界面（物理键盘与屏幕键盘）
- [ ] 存档 / 读档（`localStorage` 或导出状态 JSON）
- [ ] 反汇编视图与断点 / 单步调试
- [ ] 音量控制、静音与方波音色选项
- [ ] 全屏与移动端响应式布局
- [ ] URL 参数（如 `?rom=tetris`）与 ROM 深链接
- [ ] 扩充 ROM 兼容性回归（公共测试 ROM 集）

## 0.2.0：扩展指令集

- [ ] SCHIP：128×64 高分辨率、hires 字体、`00CN` / `00FB` / `00FC` / `00FD` / `00FE` / `00FF`
- [ ] XO-CHIP：多显存平面、`FN01` 平面选择、`5XY2` / `5XY3`、长 ROM
- [ ] 扩展指令的测试与 ROM 兼容性验证

## 工程化与文档

- [ ] ESLint + Prettier，并纳入 CI
- [ ] Playwright 端到端测试：ROM 切换、按键、Canvas 像素断言
- [ ] Vitest 覆盖率报告与阈值
- [ ] actionlint / markdownlint 纳入 CI
- [ ] 发布自动化：tag、GitHub Release 与构建产物上传
- [x] 架构文档（[CONTEXT.md](./CONTEXT.md)、[docs/adr](./docs/adr/)、[WIKI.md](./WIKI.md)）
- [ ] `CONTRIBUTING.md` 与演示 GIF

## 非目标

- 不模拟 CHIP-8 历史硬件的机器码指令，`0NNN`（SYS）保持空操作。
- 不引入重型 UI 框架，浏览器宿主保持轻量，运行时依赖仅有 `loglevel` 与核心包。
