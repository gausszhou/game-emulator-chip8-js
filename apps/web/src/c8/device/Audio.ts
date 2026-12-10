export type Waveform = "square" | "sine" | "triangle" | "sawtooth";

export interface AudioSettings {
    volume: number;
    muted: boolean;
    waveform: Waveform;
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
    volume: 0.3,
    muted: false,
    waveform: "square",
};

/** 基于 Web Audio 的方波/单音蜂鸣器。 */
export class Audio {
    private audioContext: AudioContext | null = null;
    private oscillator: OscillatorNode | null = null;
    private gainNode: GainNode | null = null;
    private settings: AudioSettings = { ...DEFAULT_AUDIO_SETTINGS };

    constructor() {
        if (typeof window !== "undefined") {
            const AudioContextClass =
                window.AudioContext ??
                (
                    window as unknown as {
                        webkitAudioContext?: typeof AudioContext;
                    }
                ).webkitAudioContext;
            if (AudioContextClass) {
                this.audioContext = new AudioContextClass();
            }
        }
    }

    public setSettings(settings: Partial<AudioSettings>): void {
        this.settings = { ...this.settings, ...settings };
        this.settings.volume = Math.min(1, Math.max(0, this.settings.volume));
        this.applyGain();
        if (this.oscillator) {
            this.oscillator.type = this.settings.waveform;
        }
    }

    public getSettings(): AudioSettings {
        return { ...this.settings };
    }

    /**
     * 开始持续蜂鸣；重复调用不会叠加振荡器。
     * 声音的停止由 CHIP-8 的 sound timer 驱动，调用 stopSound()。
     */
    public playSound(frequency: number = 800): void {
        if (!this.audioContext || this.oscillator) {
            return;
        }

        try {
            if (this.audioContext.state === "suspended") {
                void this.audioContext.resume();
            }

            const oscillator = this.audioContext.createOscillator();
            const gainNode = this.audioContext.createGain();

            oscillator.type = this.settings.waveform;
            oscillator.frequency.setValueAtTime(frequency, this.audioContext.currentTime);
            gainNode.gain.setValueAtTime(this.currentGain(), this.audioContext.currentTime);

            oscillator.connect(gainNode);
            gainNode.connect(this.audioContext.destination);
            oscillator.start();

            oscillator.onended = () => {
                if (this.oscillator === oscillator) {
                    this.oscillator = null;
                    this.gainNode = null;
                }
            };

            this.oscillator = oscillator;
            this.gainNode = gainNode;
        } catch (error) {
            console.error("Error playing sound:", error);
        }
    }

    public stopSound(): void {
        if (!this.oscillator) return;
        try {
            this.oscillator.stop();
        } catch {
            // 已经停止时忽略
        }
        this.oscillator.disconnect();
        this.gainNode?.disconnect();
        this.oscillator = null;
        this.gainNode = null;
    }

    public close(): void {
        this.stopSound();
        if (this.audioContext && this.audioContext.state !== "closed") {
            void this.audioContext.close();
        }
    }

    private currentGain(): number {
        return this.settings.muted ? 0 : this.settings.volume;
    }

    private applyGain(): void {
        if (!this.audioContext || !this.gainNode) return;
        this.gainNode.gain.setTargetAtTime(this.currentGain(), this.audioContext.currentTime, 0.01);
    }
}
