import type { AudioSettings, Waveform } from "../device/Audio";

const WAVEFORMS: { value: Waveform; label: string }[] = [
    { value: "square", label: "方波" },
    { value: "sine", label: "正弦波" },
    { value: "triangle", label: "三角波" },
    { value: "sawtooth", label: "锯齿波" },
];

/** 音量、静音与波形选择。 */
export class AudioControls {
    public readonly container: HTMLElement;
    private readonly volume: HTMLInputElement;
    private readonly muteButton: HTMLButtonElement;
    private readonly waveform: HTMLSelectElement;
    private settings: AudioSettings;

    constructor(initial: AudioSettings, onChange: (settings: AudioSettings) => void) {
        this.settings = { ...initial };
        this.container = document.createElement("div");
        this.container.classList.add("audio-controls");

        const volumeLabel = document.createElement("label");
        volumeLabel.classList.add("audio-label");
        volumeLabel.textContent = "音量";
        this.volume = document.createElement("input");
        this.volume.type = "range";
        this.volume.min = "0";
        this.volume.max = "100";
        this.volume.step = "1";
        this.volume.value = String(Math.round(this.settings.volume * 100));
        this.volume.setAttribute("aria-label", "音量");
        volumeLabel.appendChild(this.volume);

        this.muteButton = document.createElement("button");
        this.muteButton.type = "button";
        this.muteButton.classList.add("control-button");
        this.muteButton.addEventListener("click", () => {
            this.settings.muted = !this.settings.muted;
            this.render();
            onChange({ ...this.settings });
        });

        const waveformLabel = document.createElement("label");
        waveformLabel.classList.add("audio-label");
        waveformLabel.textContent = "音色";
        this.waveform = document.createElement("select");
        this.waveform.classList.add("audio-waveform");
        for (const item of WAVEFORMS) {
            const option = document.createElement("option");
            option.value = item.value;
            option.textContent = item.label;
            this.waveform.appendChild(option);
        }
        this.waveform.value = this.settings.waveform;
        this.waveform.addEventListener("change", () => {
            this.settings.waveform = this.waveform.value as Waveform;
            onChange({ ...this.settings });
        });
        waveformLabel.appendChild(this.waveform);

        this.volume.addEventListener("input", () => {
            this.settings.volume = Number(this.volume.value) / 100;
            onChange({ ...this.settings });
        });

        this.container.append(volumeLabel, this.muteButton, waveformLabel);
        this.render();
    }

    private render(): void {
        this.muteButton.textContent = this.settings.muted ? "取消静音" : "静音";
        this.muteButton.setAttribute("aria-pressed", String(this.settings.muted));
        this.volume.value = String(Math.round(this.settings.volume * 100));
        this.waveform.value = this.settings.waveform;
    }
}
