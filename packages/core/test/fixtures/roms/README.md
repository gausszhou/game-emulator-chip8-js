# 公共测试 ROM

这些 ROM 仅用于 `compat.test.ts` 的自动化回归，不参与运行时打包。版权归原作者，许可证原文见同目录文件。

| 文件 | 来源 | 固定提交 | 许可证 | SHA-256 |
| --- | --- | --- | --- | --- |
| `corax-test-opcode.ch8` | [corax89/chip8-test-rom](https://github.com/corax89/chip8-test-rom) | `6a2cc38be6f5e527221353df024b840a86bc8e5f` | MIT | `67759cf9f5b27db66f0769ea8fd0b30ba220f46d6f19f8ba4fd4108d986ce0ab` |
| `metteo-chip8-test-rom.ch8` | [metteo/chip8-test-rom](https://github.com/metteo/chip8-test-rom) | `8ff9e2af97a143b773a571312d705106943c689f` | Apache-2.0 | `06de9b7b910d17dc1ba091234b3c385115e89bd884012cdb18c07226ef9bb4b7` |
| `xotest-octo.ch8` | [JohnEarnest/Octo `examples/tests/xotest.8o`](https://github.com/JohnEarnest/Octo/blob/gh-pages/examples/tests/xotest.8o) | `76f816c8e36891478e1caf5209d85a95d16a38dc` | MIT | `00ec897630f30f738933fe676a4713a6a55a2b773fc56463278c18feecabdf39` |
| `testbigfont-octo.ch8` | [JohnEarnest/Octo `examples/tests/testbigfont.8o`](https://github.com/JohnEarnest/Octo/blob/gh-pages/examples/tests/testbigfont.8o) | `76f816c8e36891478e1caf5209d85a95d16a38dc` | MIT | `d9a9043e6d73cfb9c24ac4d318f1b5f3ec08301bb7dd18fd3d70e681ace364e7` |

- `corax-test-opcode` 跑完全部操作码测试后停在 `JP 0x3DC` 循环；
- `metteo-chip8-test-rom` 绘制 IBM logo 后停在 `LD V0, K` 等待按键；
- `xotest-octo.ch8` 由 Octo 编译器从 `xotest.8o` 编译而来，覆盖长地址、plane 3、5XY3、上下滚动与颜色；其中 `F002` 音频在核心中按空操作处理；
- `testbigfont-octo.ch8` 同样由 Octo 编译，覆盖 SCHIP hires 与 `FX30` 大字体。

更新 ROM 时请同步提交哈希与 `extensions.test.ts` 中的画面快照。
