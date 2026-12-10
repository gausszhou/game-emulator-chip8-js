/**
 * 声音设备抽象。
 *
 * 核心包不依赖任何 DOM/Web Audio API，由宿主（Web 应用、测试）注入具体实现。
 */
export interface AudioDevice {
    /**
     * 播放一声蜂鸣。
     * @param frequency 频率（Hz）
     * @param duration 持续时间（毫秒）
     */
    playSound(frequency?: number, duration?: number): void;

    /**
     * 停止当前正在播放的声音（声音计时器归零时调用）。
     */
    stopSound?(): void;
}
