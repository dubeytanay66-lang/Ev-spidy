import React from 'react';
import {Mic, MicOff, Square, VolumeX} from 'lucide-react';
import {AccentTheme, AssistantStatus} from '../types/assistant';

interface AICoreOrbProps {
  assistantName: string;
  status: AssistantStatus;
  accentTheme: AccentTheme;
  spectrum: number[];
  interimTranscript: string;
  continuousListening: boolean;
  wakeWord: string;
  onStartListening: () => void;
  onStopListening: () => void;
  onInterruptSpeech: () => void;
  onToggleContinuous: () => void;
}

const ACCENT_PALETTE: Record<
  AccentTheme,
  {
    ring: string;
    inner: string;
    glow: string;
    bar: string;
    btn: string;
    text: string;
  }
> = {
  red: {
    ring: 'border-red-500/70',
    inner: 'from-red-500 via-red-600 to-rose-900',
    glow: 'shadow-[0_0_70px_rgba(239,68,68,0.42)]',
    bar: 'bg-red-500',
    btn: 'bg-red-600 hover:bg-red-500',
    text: 'text-red-500',
  },
  blue: {
    ring: 'border-blue-500/70',
    inner: 'from-blue-500 via-blue-600 to-indigo-900',
    glow: 'shadow-[0_0_70px_rgba(59,130,246,0.42)]',
    bar: 'bg-blue-500',
    btn: 'bg-blue-600 hover:bg-blue-500',
    text: 'text-blue-500',
  },
  purple: {
    ring: 'border-violet-500/70',
    inner: 'from-violet-500 via-purple-600 to-indigo-950',
    glow: 'shadow-[0_0_70px_rgba(139,92,246,0.42)]',
    bar: 'bg-violet-500',
    btn: 'bg-violet-600 hover:bg-violet-500',
    text: 'text-violet-500',
  },
};

const STATUS_LABELS: Record<AssistantStatus, string> = {
  idle: 'Ready for command',
  listening: 'Listening to your voice',
  thinking: 'Reasoning with Gemini',
  speaking: 'Speaking response',
  awaiting_confirmation: 'Waiting for your confirmation',
};

export const AICoreOrb: React.FC<AICoreOrbProps> = ({
  assistantName,
  status,
  accentTheme,
  spectrum,
  interimTranscript,
  continuousListening,
  wakeWord,
  onStartListening,
  onStopListening,
  onInterruptSpeech,
  onToggleContinuous,
}) => {
  const palette = ACCENT_PALETTE[accentTheme];
  const isListening = status === 'listening';
  const isSpeaking = status === 'speaking';
  const isThinking = status === 'thinking';

  const displayBars =
    spectrum.length >= 20
      ? spectrum.slice(0, 20)
      : Array.from({length: 20}, (_, i) => {
          if (isSpeaking) return 0.35 + ((Math.sin(Date.now() / 120 + i) + 1) / 2) * 0.55;
          if (isThinking) return 0.22 + (i % 3) * 0.14;
          return 0.14;
        });

  return (
    <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#101015] p-6 flex flex-col items-center">
      <div className="w-full flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            {assistantName} Core
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            {STATUS_LABELS[status]}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleContinuous}
          className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium border transition whitespace-nowrap shrink-0 ${
            continuousListening
              ? `${palette.btn} text-white border-transparent`
              : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
          }`}
        >
          {continuousListening ? 'Hands-Free On' : 'Hands-Free Off'}
        </button>
      </div>

      {/* Circular Glowing AI Core */}
      <div className="relative my-7 flex items-center justify-center w-52 h-52 select-none">
        {/* Outer rotating orbital ring */}
        <div
          className={`absolute inset-0 rounded-full border border-dashed ${palette.ring} opacity-60 animate-spidy-orbit`}
        />
        {/* Secondary counter-rotating ring */}
        <div
          className={`absolute inset-4 rounded-full border ${palette.ring} opacity-45 animate-spidy-orbit-reverse`}
        />
        {/* Reactive outer pulse */}
        <div
          className={`absolute inset-7 rounded-full transition-transform duration-200 ${palette.glow} ${
            isListening || isSpeaking ? 'scale-105 opacity-95' : 'scale-100 opacity-70 animate-spidy-breathe'
          }`}
        />

        {/* Core Sphere Button */}
        <button
          type="button"
          onClick={isListening ? onStopListening : onStartListening}
          aria-label={isListening ? 'Stop listening' : 'Start listening'}
          className={`relative z-10 w-32 h-32 rounded-full bg-gradient-to-br ${palette.inner} flex flex-col items-center justify-center text-white transition-transform duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-4 focus-visible:ring-red-500`}
        >
          <div className="w-24 h-24 rounded-full bg-black/55 backdrop-blur-sm border border-white/15 flex flex-col items-center justify-center gap-1">
            {isListening ? (
              <Mic className="w-7 h-7 text-white animate-pulse" />
            ) : (
              <Mic className="w-7 h-7 text-white/90" />
            )}
            <span className="text-[11px] font-medium tracking-wide text-white/90">
              {isListening ? 'Listening' : isThinking ? 'Thinking' : isSpeaking ? 'Speaking' : 'Tap to Talk'}
            </span>
          </div>
        </button>
      </div>

      {/* Live Sound Wave Visualizer */}
      <div
        className="w-full h-11 flex items-center justify-center gap-1 px-4"
        aria-label="Voice sound wave activity"
      >
        {displayBars.map((val, idx) => {
          const heightPct = Math.round(Math.min(100, Math.max(12, val * 100)));
          return (
            <span
              key={idx}
              style={{height: `${heightPct}%`}}
              className={`w-1.5 rounded-full transition-all duration-100 ${palette.bar} ${
                isListening || isSpeaking ? 'opacity-95' : isThinking ? 'opacity-65' : 'opacity-30'
              }`}
            />
          );
        })}
      </div>

      {/* Live Speech Transcript Preview */}
      <div className="w-full min-h-[36px] mt-2 text-center px-2">
        {interimTranscript ? (
          <p className="text-xs text-zinc-700 dark:text-zinc-200 italic truncate">
            “{interimTranscript}”
          </p>
        ) : (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Wake word: <span className={`font-medium ${palette.text}`}>"{wakeWord}"</span> · Hindi, English & Hinglish
          </p>
        )}
      </div>

      {/* Start / Stop / Interrupt Action Controls */}
      <div className="w-full grid grid-cols-3 gap-2.5 mt-4">
        <button
          type="button"
          onClick={onStartListening}
          disabled={isListening}
          className={`min-h-[44px] rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
            isListening ? 'bg-zinc-700/60 cursor-not-allowed opacity-60' : palette.btn
          }`}
        >
          <Mic className="w-3.5 h-3.5" />
          Start
        </button>

        <button
          type="button"
          onClick={onStopListening}
          disabled={!isListening}
          className={`min-h-[44px] rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
            isListening
              ? 'border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-700'
              : 'border-zinc-200 dark:border-zinc-800 text-zinc-400 dark:text-zinc-600 cursor-not-allowed'
          }`}
        >
          <Square className="w-3.5 h-3.5" />
          Stop
        </button>

        <button
          type="button"
          onClick={onInterruptSpeech}
          disabled={!isSpeaking}
          className={`min-h-[44px] rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
            isSpeaking
              ? 'border-amber-500/60 bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20'
              : 'border-zinc-200 dark:border-zinc-800 text-zinc-400 dark:text-zinc-600 cursor-not-allowed'
          }`}
        >
          <VolumeX className="w-3.5 h-3.5" />
          Mute
        </button>
      </div>

      {!isListening && continuousListening && (
        <div className="mt-3 w-full flex items-center justify-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
          <MicOff className="w-3 h-3" />
          <span>Press Start to activate continuous wake-word listening</span>
        </div>
      )}
    </section>
  );
};
