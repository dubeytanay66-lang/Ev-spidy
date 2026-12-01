import {SpeechLanguage} from '../types/assistant';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: Event & {error?: string}) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return Boolean(getSpeechRecognitionCtor());
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function getAvailableVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSynthesisSupported()) return [];
  return window.speechSynthesis.getVoices();
}

export function speakText(
  text: string,
  options: {
    lang: SpeechLanguage;
    voiceURI?: string;
    rate: number;
    pitch: number;
    onStart?: () => void;
    onEnd?: () => void;
  }
): void {
  if (!isSpeechSynthesisSupported()) {
    options.onEnd?.();
    return;
  }
  window.speechSynthesis.cancel();
  const cleanText = text
    .replace(/[*_`#>-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleanText) {
    options.onEnd?.();
    return;
  }

  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.lang = options.lang;
  utterance.rate = Math.min(1.6, Math.max(0.6, options.rate));
  utterance.pitch = Math.min(1.5, Math.max(0.6, options.pitch));

  const voices = window.speechSynthesis.getVoices();
  if (options.voiceURI) {
    const chosen = voices.find((v) => v.voiceURI === options.voiceURI);
    if (chosen) utterance.voice = chosen;
  } else {
    const langPrefix = options.lang.split('-')[0];
    const match =
      voices.find((v) => v.lang === options.lang) || voices.find((v) => v.lang.startsWith(langPrefix));
    if (match) utterance.voice = match;
  }

  utterance.onstart = () => options.onStart?.();
  utterance.onend = () => options.onEnd?.();
  utterance.onerror = () => options.onEnd?.();

  window.speechSynthesis.speak(utterance);
}

export function stopSpeaking(): void {
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel();
  }
}

export class VoiceSessionController {
  private recognition: SpeechRecognitionLike | null = null;
  private audioStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private rafId: number | null = null;
  private active = false;

  async start(params: {
    lang: SpeechLanguage;
    continuous: boolean;
    wakeWord: string;
    requireWakeWord: boolean;
    onInterim: (text: string) => void;
    onCommand: (transcript: string, viaWakeWord: boolean) => void;
    onSpectrum: (bars: number[]) => void;
    onError: (msg: string) => void;
    onStop: () => void;
  }): Promise<boolean> {
    this.stop();

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      params.onError('Speech recognition is not supported in this browser. Use Chrome or Android WebView, or type below.');
      return false;
    }

    try {
      this.audioStream = await navigator.mediaDevices.getUserMedia({audio: true});
      const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      this.audioCtx = new Ctx();
      const source = this.audioCtx.createMediaStreamSource(this.audioStream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 64;
      source.connect(this.analyser);

      const freqData = new Uint8Array(this.analyser.frequencyBinCount);
      const tick = () => {
        if (!this.active || !this.analyser) return;
        this.analyser.getByteFrequencyData(freqData);
        const bars = Array.from(freqData.slice(0, 24)).map((v) => Math.max(0.12, v / 255));
        params.onSpectrum(bars);
        this.rafId = requestAnimationFrame(tick);
      };
      this.active = true;
      this.rafId = requestAnimationFrame(tick);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Microphone permission denied';
      params.onError(`Microphone access denied: ${msg}`);
      return false;
    }

    const recognition = new Ctor();
    recognition.lang = params.lang;
    recognition.continuous = params.continuous;
    recognition.interimResults = true;

    const wakeNormalized = params.wakeWord.trim().toLowerCase() || 'hey ev-spidy';
    const wakeAliases = [wakeNormalized, 'hey spidy', 'hey ev spidy', 'ev spidy', 'ev-spidy'];

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0]?.transcript?.trim() ?? '';
        if (!transcript) continue;

        if (!res.isFinal) {
          interim = transcript;
          params.onInterim(interim);
        } else {
          params.onInterim('');
          const lower = transcript.toLowerCase();
          const matchedWake = wakeAliases.find((alias) => lower.includes(alias));

          if (params.requireWakeWord) {
            if (matchedWake) {
              const stripped = lower.replace(matchedWake, '').replace(/^[,:\s-]+/, '').trim();
              if (stripped.length > 0) {
                params.onCommand(stripped, true);
              } else {
                params.onCommand('Hello EV-SPIDY, I am ready.', true);
              }
            }
          } else {
            params.onCommand(transcript, Boolean(matchedWake));
          }

          if (!params.continuous) {
            this.stop();
            params.onStop();
          }
        }
      }
    };

    recognition.onerror = (ev) => {
      if (ev.error === 'no-speech' && params.continuous && this.active) {
        return;
      }
      if (ev.error === 'aborted') return;
      params.onError(`Voice capture issue: ${ev.error || 'microphone interrupted'}`);
      this.stop();
      params.onStop();
    };

    recognition.onend = () => {
      if (params.continuous && this.active) {
        try {
          recognition.start();
        } catch {
          this.stop();
          params.onStop();
        }
      } else {
        this.stop();
        params.onStop();
      }
    };

    this.recognition = recognition;
    try {
      recognition.start();
      return true;
    } catch {
      this.stop();
      return false;
    }
  }

  stop(): void {
    this.active = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.recognition) {
      try {
        this.recognition.abort();
      } catch {
        // Ignore abort errors
      }
      this.recognition = null;
    }
    if (this.audioStream) {
      this.audioStream.getTracks().forEach((t) => t.stop());
      this.audioStream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.analyser = null;
  }
}
