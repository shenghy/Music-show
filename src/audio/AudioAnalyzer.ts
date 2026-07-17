import type { AudioFeatures } from '../types';
import { analyzeFrequencyBins } from './analyzeFrequencyBins';

export class AudioAnalyzer {
  private context: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaElementAudioSourceNode | null = null;
  private bins: Uint8Array<ArrayBuffer> = new Uint8Array();
  private previousVolume = 0;

  connect(audio: HTMLAudioElement): void {
    if (this.source) {
      return;
    }

    this.context = new AudioContext();
    this.analyser = this.context.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.82;
    this.bins = new Uint8Array(this.analyser.frequencyBinCount);
    this.source = this.context.createMediaElementSource(audio);
    this.source.connect(this.analyser);
    this.analyser.connect(this.context.destination);
  }

  async resume(): Promise<void> {
    if (this.context?.state === 'suspended') {
      await this.context.resume();
    }
  }

  read(): AudioFeatures {
    if (!this.analyser) {
      return analyzeFrequencyBins(new Uint8Array(), 0);
    }

    this.analyser.getByteFrequencyData(this.bins);
    const features = analyzeFrequencyBins(this.bins, this.previousVolume);
    this.previousVolume = features.volume;
    return features;
  }

  dispose(): void {
    this.source?.disconnect();
    this.analyser?.disconnect();
    void this.context?.close();
    this.context = null;
    this.analyser = null;
    this.source = null;
  }
}
