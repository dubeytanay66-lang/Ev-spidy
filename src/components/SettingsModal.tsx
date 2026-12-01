import React, {useEffect, useState} from 'react';
import {CheckCircle2, Shield, Smartphone, Trash2, X, AlertCircle} from 'lucide-react';
import {getAvailableVoices} from '../services/voiceEngine';
import {
  AccentTheme,
  AssistantSettings,
  GeminiModelId,
  PermissionState,
  PersonalityMode,
  SpeechLanguage,
} from '../types/assistant';

interface ApiHealthInfo {
  geminiConfigured: boolean;
  defaultModel: string;
  supportedModels: string[];
}

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: AssistantSettings;
  onUpdateSettings: (next: AssistantSettings) => void;
  permissions: PermissionState;
  onTogglePermission: (perm: keyof PermissionState) => void;
  onWipeMemory: () => void;
  cooldownSeconds: number;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  settings,
  onUpdateSettings,
  permissions,
  onTogglePermission,
  onWipeMemory,
  cooldownSeconds,
}) => {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [tab, setTab] = useState<'general' | 'voice' | 'security' | 'android'>('general');
  const [healthInfo, setHealthInfo] = useState<ApiHealthInfo | null>(null);

  useEffect(() => {
    if (!open) return;
    setVoices(getAvailableVoices());
    const onVoicesChanged = () => setVoices(getAvailableVoices());
    window.speechSynthesis?.addEventListener?.('voiceschanged', onVoicesChanged);

    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setHealthInfo(d))
      .catch(() => setHealthInfo(null));

    return () => {
      window.speechSynthesis?.removeEventListener?.('voiceschanged', onVoicesChanged);
    };
  }, [open]);

  if (!open) return null;

  const accents: Array<{id: AccentTheme; label: string; dot: string}> = [
    {id: 'red', label: 'Crimson Red', dot: 'bg-red-500'},
    {id: 'blue', label: 'Cobalt Blue', dot: 'bg-blue-500'},
    {id: 'purple', label: 'Royal Purple', dot: 'bg-violet-500'},
  ];

  const personalities: Array<{id: PersonalityMode; label: string}> = [
    {id: 'tactical', label: 'Tactical Co-Pilot'},
    {id: 'companion', label: 'Warm Companion'},
    {id: 'analyst', label: 'Precision Analyst'},
    {id: 'witty', label: 'Quick-Witted'},
  ];

  const models: Array<{id: GeminiModelId; title: string; desc: string}> = [
    {
      id: 'gemini-4-hydrogen',
      title: 'Gemini 4 Hydrogen',
      desc: 'Balanced intelligence & tool reasoning (default)',
    },
    {
      id: 'gemini-3.1-flash-lite',
      title: 'Gemini 3.1 Flash Lite',
      desc: 'Fastest responses with lower quota consumption',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#101015] overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Assistant Customization & Security
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation tabs */}
        <div className="px-6 pt-3 pb-2 border-b border-zinc-200 dark:border-zinc-800 flex gap-2 overflow-x-auto">
          {(['general', 'voice', 'security', 'android'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium capitalize transition whitespace-nowrap ${
                tab === t
                  ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              {t === 'android' ? 'Android APK Guide' : t}
            </button>
          ))}
        </div>

        <div className="p-6 overflow-y-auto space-y-5 text-sm">
          {tab === 'general' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                    Assistant Name
                  </label>
                  <input
                    type="text"
                    value={settings.assistantName}
                    onChange={(e) =>
                      onUpdateSettings({...settings, assistantName: e.target.value || 'EV-SPIDY'})
                    }
                    className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#16161E] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                    Your Preferred Name
                  </label>
                  <input
                    type="text"
                    value={settings.userPreferredName}
                    onChange={(e) =>
                      onUpdateSettings({...settings, userPreferredName: e.target.value})
                    }
                    placeholder="How should EV-SPIDY address you?"
                    className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#16161E] px-3 text-sm"
                  />
                </div>
              </div>

              {/* Gemini Model Switcher */}
              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Gemini Intelligence Model
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {models.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onUpdateSettings({...settings, geminiModel: m.id})}
                      className={`text-left rounded-xl border p-3 transition ${
                        settings.geminiModel === m.id
                          ? 'border-red-500 bg-red-500/10 text-zinc-900 dark:text-zinc-100'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      <p className="text-xs font-semibold">{m.title}</p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {m.desc}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 cursor-pointer">
                <div>
                  <p className="text-xs font-semibold">Auto-Fallback on Rate Limit</p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Automatically retry on Gemini 3.1 Flash Lite if Hydrogen hits a rate limit
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.autoFallbackModel}
                  onChange={(e) =>
                    onUpdateSettings({...settings, autoFallbackModel: e.target.checked})
                  }
                  className="w-4 h-4 accent-red-600"
                />
              </label>

              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Theme Mode
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {(['dark', 'light'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onUpdateSettings({...settings, colorMode: mode})}
                      className={`min-h-[42px] rounded-xl border text-xs font-medium capitalize ${
                        settings.colorMode === mode
                          ? 'border-red-500 bg-red-500/10 text-red-600 dark:text-red-400'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {mode} Theme
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Core Accent Palette
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {accents.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => onUpdateSettings({...settings, accentTheme: acc.id})}
                      className={`min-h-[42px] rounded-xl border px-3 text-xs font-medium flex items-center justify-center gap-2 ${
                        settings.accentTheme === acc.id
                          ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-100 dark:bg-zinc-800'
                          : 'border-zinc-200 dark:border-zinc-800'
                      }`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full ${acc.dot}`} />
                      {acc.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  AI Personality
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {personalities.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onUpdateSettings({...settings, personality: p.id})}
                      className={`min-h-[42px] rounded-xl border text-xs font-medium ${
                        settings.personality === p.id
                          ? 'border-red-500 bg-red-500/10 text-red-600 dark:text-red-400'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 cursor-pointer">
                <div>
                  <p className="text-xs font-semibold">Deep Reasoning Mode</p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Allocates deeper Gemini thinking for multi-step coding, math, and planning
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.deepReasoning}
                  onChange={(e) =>
                    onUpdateSettings({...settings, deepReasoning: e.target.checked})
                  }
                  className="w-4 h-4 accent-red-600"
                />
              </label>
            </>
          )}

          {tab === 'voice' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                    Custom Wake Word
                  </label>
                  <input
                    type="text"
                    value={settings.wakeWord}
                    onChange={(e) =>
                      onUpdateSettings({...settings, wakeWord: e.target.value || 'hey ev-spidy'})
                    }
                    className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#16161E] px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                    Speech Recognition Language
                  </label>
                  <select
                    value={settings.speechLang}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        speechLang: e.target.value as SpeechLanguage,
                      })
                    }
                    className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#16161E] px-3 text-sm"
                  >
                    <option value="en-IN">Hinglish / English (India)</option>
                    <option value="hi-IN">Hindi (हिन्दी)</option>
                    <option value="en-US">English (US)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Speech Output Voice
                </label>
                <select
                  value={settings.voiceURI}
                  onChange={(e) => onUpdateSettings({...settings, voiceURI: e.target.value})}
                  className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#16161E] px-3 text-sm"
                >
                  <option value="">Auto-select matching language voice</option>
                  {voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-zinc-500 dark:text-zinc-400">Voice Speed</span>
                    <span className="font-mono-tabular">{settings.voiceRate.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.7"
                    max="1.5"
                    step="0.05"
                    value={settings.voiceRate}
                    onChange={(e) =>
                      onUpdateSettings({...settings, voiceRate: Number(e.target.value)})
                    }
                    className="w-full accent-red-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-zinc-500 dark:text-zinc-400">Voice Pitch</span>
                    <span className="font-mono-tabular">{settings.voicePitch.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0.7"
                    max="1.4"
                    step="0.05"
                    value={settings.voicePitch}
                    onChange={(e) =>
                      onUpdateSettings({...settings, voicePitch: Number(e.target.value)})
                    }
                    className="w-full accent-red-600"
                  />
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 cursor-pointer">
                <div>
                  <p className="text-xs font-semibold">Auto-Speak Responses</p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Read EV-SPIDY replies aloud automatically
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.autoSpeak}
                  onChange={(e) =>
                    onUpdateSettings({...settings, autoSpeak: e.target.checked})
                  }
                  className="w-4 h-4 accent-red-600"
                />
              </label>
            </>
          )}

          {tab === 'security' && (
            <>
              {/* Server API Configuration & Quota Diagnostics */}
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Server API Configuration
                  </span>
                  {healthInfo ? (
                    healthInfo.geminiConfigured ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        API Key Configured
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400">
                        <AlertCircle className="w-3.5 h-3.5" />
                        API Key Missing
                      </span>
                    )
                  ) : (
                    <span className="text-xs text-zinc-500">Checking…</span>
                  )}
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Active model: <span className="font-mono-tabular">{settings.geminiModel}</span> ·{' '}
                  {cooldownSeconds > 0
                    ? `Rate-limit cooldown active (${cooldownSeconds}s remaining)`
                    : 'Quota ready · Local fallback active for timers, time, date & math'}
                </p>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                  <Shield className="w-4 h-4" />
                  Device Permissions
                </h3>
                {(
                  [
                    {
                      key: 'microphone',
                      title: 'Microphone Access',
                      desc: 'Required for voice commands, sound wave visualization, and wake-word listening.',
                    },
                    {
                      key: 'contacts',
                      title: 'Contacts Access',
                      desc: 'Required before searching contacts, initiating dialer calls, or drafting messages.',
                    },
                    {
                      key: 'notifications',
                      title: 'Notifications Access',
                      desc: 'Required to trigger local alerts when alarms, timers, or reminders complete.',
                    },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.key}
                    className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs font-semibold">{item.title}</p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{item.desc}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onTogglePermission(item.key)}
                      className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium shrink-0 ${
                        permissions[item.key]
                          ? 'bg-emerald-600 text-white'
                          : 'border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {permissions[item.key] ? 'Granted' : 'Request'}
                    </button>
                  </div>
                ))}
              </div>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 cursor-pointer">
                <div>
                  <p className="text-xs font-semibold">Allow Personal Memory Learning</p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Remember your preferred name and preferences across sessions
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.memoryEnabled}
                  onChange={(e) =>
                    onUpdateSettings({...settings, memoryEnabled: e.target.checked})
                  }
                  className="w-4 h-4 accent-red-600"
                />
              </label>

              <button
                type="button"
                onClick={onWipeMemory}
                className="w-full min-h-[44px] rounded-xl border border-red-500/40 text-red-600 dark:text-red-400 hover:bg-red-500/10 text-xs font-semibold flex items-center justify-center gap-2"
              >
                <Trash2 className="w-4 h-4" />
                Clear Conversation, Voice History & Saved Memory
              </button>
            </>
          )}

          {tab === 'android' && (
            <div className="space-y-3 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                <Smartphone className="w-4 h-4" />
                Installable Android APK & PWA Packaging
              </div>
              <p>
                EV-SPIDY includes both a <strong>Progressive Web App (PWA)</strong> manifest for instant Android Chrome installation and a complete <strong>Capacitor + Kotlin Native Bridge</strong> (`capacitor.config.ts`, `android-native/EVSpidyNativeBridge.kt`) for compiling a signed Android APK.
              </p>
              <pre className="rounded-xl bg-zinc-950 text-zinc-200 p-3.5 overflow-x-auto font-mono-tabular text-[11px]">
{`npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
npx cap open android`}
              </pre>
              <p>
                See <code>ANDROID_BUILD_GUIDE.md</code> in the project root for manifest permissions (`RECORD_AUDIO`, `READ_CONTACTS`, `CAMERA`, `SET_ALARM`) and attaching `EVSpidyNativeBridge`.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
