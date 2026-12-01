import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Brain, Cpu, ListChecks, Settings, Smartphone} from 'lucide-react';
import {AICoreOrb} from './components/AICoreOrb';
import {ChatPanel} from './components/ChatPanel';
import {OfflineIndicator, PWAInstallButton} from './components/PWAInstallButton';
import {SettingsModal} from './components/SettingsModal';
import {WorkspaceDock, WorkspaceTab} from './components/WorkspaceDock';
import {
  AMBIENT_TRACKS,
  launchAppOrUrl,
  playAlarmChime,
  readBatteryTelemetry,
  sendBrowserNotification,
  startAmbientMusic,
  stopAmbientMusic,
  toggleDeviceFlashlight,
  triggerDialer,
  triggerMessageComposer,
} from './services/androidBridge';
import {tryLocalFallback} from './services/localFallback';
import {storage} from './services/storage';
import {executeAssistantTool} from './services/toolExecutor';
import {
  speakText,
  stopSpeaking,
  VoiceSessionController,
} from './services/voiceEngine';
import {
  AccentTheme,
  AlarmItem,
  AssistantSettings,
  AssistantStatus,
  AutomationRoutine,
  BatteryTelemetry,
  ChatMessage,
  ContactItem,
  MemoryItem,
  MusicPlayerState,
  NoteItem,
  PendingConfirmation,
  PermissionState,
  ReminderItem,
  TaskItem,
  ToolExecutionRecord,
  VoiceCommandHistoryItem,
} from './types/assistant';

const ACCENT_BTN_CLASS: Record<AccentTheme, string> = {
  red: 'bg-red-600 hover:bg-red-500',
  blue: 'bg-blue-600 hover:bg-blue-500',
  purple: 'bg-violet-600 hover:bg-violet-500',
};

function formatTimeNow(): string {
  return new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
}

export default function App() {
  const [settings, setSettings] = useState<AssistantSettings>(() => storage.getSettings());
  const [permissions, setPermissions] = useState<PermissionState>(() => storage.getPermissions());
  const [memories, setMemories] = useState<MemoryItem[]>(() => storage.getMemories());
  const [messages, setMessages] = useState<ChatMessage[]>(() => storage.getMessages());
  const [tasks, setTasks] = useState<TaskItem[]>(() => storage.getTasks());
  const [notes, setNotes] = useState<NoteItem[]>(() => storage.getNotes());
  const [reminders, setReminders] = useState<ReminderItem[]>(() => storage.getReminders());
  const [alarms, setAlarms] = useState<AlarmItem[]>(() => storage.getAlarms());
  const [contacts, setContacts] = useState<ContactItem[]>(() => storage.getContacts());
  const [routines] = useState<AutomationRoutine[]>(() => storage.getRoutines());
  const [voiceHistory, setVoiceHistory] = useState<VoiceCommandHistoryItem[]>(() =>
    storage.getVoiceHistory()
  );

  const [status, setStatus] = useState<AssistantStatus>('idle');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [spectrum, setSpectrum] = useState<number[]>([]);
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('tasks');
  const [mobileView, setMobileView] = useState<'assistant' | WorkspaceTab>('assistant');
  const [cooldownUntil, setCooldownUntil] = useState<number>(0);
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(0);

  const [battery, setBattery] = useState<BatteryTelemetry>({
    level: null,
    charging: null,
    supported: false,
  });
  const [flashlightOn, setFlashlightOn] = useState(false);
  const [musicState, setMusicState] = useState<MusicPlayerState>({
    playing: false,
    trackTitle: AMBIENT_TRACKS[0].title,
    artist: AMBIENT_TRACKS[0].artist,
    trackIndex: 0,
  });

  const voiceControllerRef = useRef<VoiceSessionController | null>(null);
  const inFlightRef = useRef<boolean>(false);
  const lastRequestRef = useRef<{text: string; ts: number}>({text: '', ts: 0});

  // Sync theme & accent attributes on root html element
  useEffect(() => {
    const root = document.documentElement;
    if (settings.colorMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.setAttribute('data-accent', settings.accentTheme);
    storage.saveSettings(settings);
  }, [settings]);

  useEffect(() => storage.savePermissions(permissions), [permissions]);
  useEffect(() => storage.saveMemories(memories), [memories]);
  useEffect(() => storage.saveMessages(messages), [messages]);
  useEffect(() => storage.saveTasks(tasks), [tasks]);
  useEffect(() => storage.saveNotes(notes), [notes]);
  useEffect(() => storage.saveReminders(reminders), [reminders]);
  useEffect(() => storage.saveAlarms(alarms), [alarms]);
  useEffect(() => storage.saveContacts(contacts), [contacts]);
  useEffect(() => storage.saveVoiceHistory(voiceHistory), [voiceHistory]);

  // Cooldown countdown ticker
  useEffect(() => {
    if (!cooldownUntil) {
      setCooldownSeconds(0);
      return;
    }
    const update = () => {
      const rem = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setCooldownSeconds(rem);
      if (rem === 0) setCooldownUntil(0);
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [cooldownUntil]);

  const refreshBattery = useCallback(async () => {
    const tel = await readBatteryTelemetry();
    setBattery(tel);
  }, []);

  useEffect(() => {
    void refreshBattery();
  }, [refreshBattery]);

  // Real-time countdown timer & clock alarm watcher
  useEffect(() => {
    const interval = window.setInterval(() => {
      const now = Date.now();
      const hhmm = new Date().toTimeString().slice(0, 5);
      setAlarms((prev) => {
        let changed = false;
        const next = prev.map((a) => {
          if (!a.active || a.triggered) return a;
          const timerHit = a.type === 'timer' && a.targetEpoch && now >= a.targetEpoch;
          const alarmHit = a.type === 'alarm' && a.time === hhmm;
          if (timerHit || alarmHit) {
            changed = true;
            playAlarmChime();
            if (permissions.notifications) {
              void sendBrowserNotification(`${settings.assistantName} Alert`, a.label);
            }
            return {...a, triggered: true, active: false};
          }
          return a;
        });
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [permissions.notifications, settings.assistantName]);

  // Clean up voice session on unmount
  useEffect(() => {
    return () => {
      voiceControllerRef.current?.stop();
      stopSpeaking();
    };
  }, []);

  const speakAssistantReply = useCallback(
    (text: string) => {
      if (!settings.autoSpeak || !text.trim()) return;
      speakText(text, {
        lang: settings.speechLang,
        voiceURI: settings.voiceURI,
        rate: settings.voiceRate,
        pitch: settings.voicePitch,
        onStart: () => setStatus('speaking'),
        onEnd: () => setStatus((cur) => (cur === 'speaking' ? 'idle' : cur)),
      });
    },
    [settings.autoSpeak, settings.speechLang, settings.voiceURI, settings.voiceRate, settings.voicePitch]
  );

  const buildServerConfig = useCallback(() => {
    return {
      assistantName: settings.assistantName,
      personality: settings.personality,
      userPreferredName: settings.userPreferredName,
      memories: memories.map((m) => ({key: m.key, value: m.value, category: m.category})),
      memoryEnabled: settings.memoryEnabled,
      permissions,
      deviceContext: {
        batteryLevel: battery.level,
        batteryCharging: battery.charging,
        localTime: new Date().toLocaleString(),
        platform: navigator.userAgent.includes('Android') ? 'Android Browser / APK' : 'Desktop Web',
        activeTasksCount: tasks.filter((t) => !t.completed).length,
        routines: routines.map((r) => r.name),
      },
    };
  }, [settings, memories, permissions, battery, tasks, routines]);

  const sendToAssistant = useCallback(
    async (text: string, source: 'text' | 'voice' | 'wake_word' = 'text') => {
      const clean = text.trim();
      if (!clean) return;

      // Prevent duplicate rapid submissions and concurrent Gemini requests
      const now = Date.now();
      if (inFlightRef.current) return;
      if (
        lastRequestRef.current.text.toLowerCase() === clean.toLowerCase() &&
        now - lastRequestRef.current.ts < 1500
      ) {
        return;
      }
      lastRequestRef.current = {text: clean, ts: now};

      stopSpeaking();
      const userMsg: ChatMessage = {
        id: `u_${now}`,
        role: 'user',
        text: clean,
        timestamp: formatTimeNow(),
      };

      if (source !== 'text') {
        setVoiceHistory((prev) => [
          {id: `vh_${now}`, transcript: clean, timestamp: formatTimeNow(), source},
          ...prev,
        ]);
      }

      setMessages((prev) => [...prev, userMsg]);

      // 1. Try local fallback system FIRST (timers, alarms, time, date, math, direct hardware controls)
      const localResult = tryLocalFallback(clean);
      if (localResult.handled) {
        if (localResult.alarmToCreate) {
          const al = localResult.alarmToCreate;
          const newAlarm: AlarmItem = {
            id: `alm_${Date.now()}`,
            type: al.type,
            label: al.label,
            time: al.time,
            durationSeconds: al.durationSeconds,
            targetEpoch:
              al.type === 'timer' && al.durationSeconds
                ? Date.now() + al.durationSeconds * 1000
                : undefined,
            active: true,
            triggered: false,
          };
          setAlarms((prev) => [newAlarm, ...prev]);
          if (permissions.notifications) {
            void sendBrowserNotification(`${al.type === 'timer' ? 'Timer' : 'Alarm'} Set`, al.label);
          }
        }

        if (localResult.deviceAction) {
          const da = localResult.deviceAction;
          let reply = '';
          let failed = false;
          let toolRecord: ToolExecutionRecord;

          if (da.kind === 'flashlight') {
            const out = await toggleDeviceFlashlight(da.state);
            if (out.success) setFlashlightOn(out.isOn);
            reply = out.message;
            failed = !out.success;
            toolRecord = {
              id: `loc_fl_${Date.now()}`,
              name: 'control_flashlight',
              status: out.success ? 'executed' : 'failed',
              summary: out.message,
            };
          } else if (da.kind === 'battery') {
            const tel = await readBatteryTelemetry();
            setBattery(tel);
            if (!tel.supported || tel.level === null) {
              reply =
                'Battery telemetry is restricted by this browser. Use Android Chrome or the Android APK for live battery status.';
              failed = true;
              toolRecord = {
                id: `loc_bat_${Date.now()}`,
                name: 'get_battery_status',
                status: 'failed',
                summary: reply,
              };
            } else {
              const pct = Math.round(tel.level * 100);
              reply = `Battery is at ${pct}% (${tel.charging ? 'charging' : 'discharging'}).`;
              toolRecord = {
                id: `loc_bat_${Date.now()}`,
                name: 'get_battery_status',
                status: 'executed',
                summary: reply,
              };
            }
          } else if (da.kind === 'music') {
            const idx = musicState.trackIndex;
            if (da.action === 'pause') {
              stopAmbientMusic();
              setMusicState((m) => ({...m, playing: false}));
              reply = 'Music playback paused.';
            } else {
              startAmbientMusic(idx);
              setMusicState((m) => ({...m, playing: true}));
              reply = `Playing "${AMBIENT_TRACKS[idx].title}".`;
            }
            toolRecord = {
              id: `loc_mus_${Date.now()}`,
              name: 'play_music',
              status: 'executed',
              summary: reply,
            };
          } else {
            const out = launchAppOrUrl({appName: da.appName});
            reply = out.message;
            failed = !out.success;
            toolRecord = {
              id: `loc_app_${Date.now()}`,
              name: 'open_app',
              status: out.success ? 'executed' : 'failed',
              summary: out.message,
            };
          }

          setMessages((prev) => [
            ...prev,
            {
              id: `m_${Date.now()}`,
              role: 'model',
              text: reply,
              timestamp: formatTimeNow(),
              tools: [toolRecord],
              isError: failed,
              modelUsed: 'local-engine',
            },
          ]);
          speakAssistantReply(reply);
          return;
        }

        if (localResult.reply) {
          setMessages((prev) => [
            ...prev,
            {
              id: `m_${Date.now()}`,
              role: 'model',
              text: localResult.reply!,
              timestamp: formatTimeNow(),
              tools: localResult.tools,
              isError: Boolean(localResult.isError),
              modelUsed: 'local-engine',
            },
          ]);
          speakAssistantReply(localResult.reply);
          return;
        }
      }

      // 2. Enforce local cooldown if Gemini quota was recently exhausted
      if (cooldownUntil > Date.now()) {
        const rem = Math.ceil((cooldownUntil - Date.now()) / 1000);
        const msg = `Gemini API is cooling down for ${rem}s due to rate limits. You can switch to Gemini 3.1 Flash Lite or run local commands (time, date, timers, alarms, math) right now.`;
        setMessages((prev) => [
          ...prev,
          {
            id: `cool_${Date.now()}`,
            role: 'model',
            text: msg,
            timestamp: formatTimeNow(),
            isError: true,
            isQuotaError: true,
          },
        ]);
        return;
      }

      // 3. Call Gemini server brain with in-flight lock
      inFlightRef.current = true;
      setStatus('thinking');

      const historySnapshot = messages
        .filter((m) => !m.isError)
        .slice(-10)
        .map((m) => ({role: m.role, text: m.text}));

      try {
        const config = buildServerConfig();
        const res = await fetch('/api/assistant/chat', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            message: clean,
            history: historySnapshot,
            config,
            deepReasoning: settings.deepReasoning,
            model: settings.geminiModel,
            autoFallbackModel: settings.autoFallbackModel,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          if (data.quotaExhausted || res.status === 429) {
            const waitSec = Number(data.retryAfterSeconds) || 20;
            setCooldownUntil(Date.now() + waitSec * 1000);
          }
          const errObj = new Error(data.error || 'Assistant request failed.') as Error & {
            isQuotaError?: boolean;
          };
          errObj.isQuotaError = Boolean(data.quotaExhausted || res.status === 429);
          throw errObj;
        }

        let finalText: string = data.text || '';
        let finalSources = data.groundingSources || [];
        let modelUsed: string = data.modelUsed || settings.geminiModel;
        const executedRecords: ToolExecutionRecord[] = [];
        let awaitingConfirm = false;

        if (Array.isArray(data.toolCalls) && data.toolCalls.length > 0) {
          const toolResults: Array<{id: string; name: string; result: Record<string, unknown>}> = [];
          let needsSynthesisRoundTrip = false;

          for (const tc of data.toolCalls) {
            if (tc.name === 'web_search') {
              needsSynthesisRoundTrip = true;
            }
            const outcome = await executeAssistantTool(
              tc,
              {
                permissions,
                contacts,
                tasks,
                routines,
                memories,
                memoryEnabled: settings.memoryEnabled,
                musicState,
                geminiModel: settings.geminiModel,
                autoFallbackModel: settings.autoFallbackModel,
                setTasks,
                setNotes,
                setReminders,
                setAlarms,
                setMemories,
                setPreferredName: (name) =>
                  setSettings((s) => ({...s, userPreferredName: name})),
                setFlashlightOn,
                setMusicState,
                onPendingConfirmation: (pending) => {
                  awaitingConfirm = true;
                  setPendingConfirmation(pending);
                },
              },
              {userMessage: clean, modelContent: data.modelContent}
            );
            executedRecords.push(outcome.record);
            toolResults.push({id: outcome.id, name: outcome.name, result: outcome.result});
          }

          // Only perform the 2nd Gemini round-trip when web_search needs synthesis,
          // saving ~50% of API quota on deterministic device/workspace actions!
          if (needsSynthesisRoundTrip && data.modelContent) {
            const followRes = await fetch('/api/assistant/tool-result', {
              method: 'POST',
              headers: {'Content-Type': 'application/json'},
              body: JSON.stringify({
                userMessage: clean,
                history: historySnapshot,
                modelContent: data.modelContent,
                toolResults,
                config,
                model: settings.geminiModel,
                autoFallbackModel: settings.autoFallbackModel,
              }),
            });
            const followData = await followRes.json();
            if (followRes.ok) {
              if (followData.text) finalText = followData.text;
              if (followData.modelUsed) modelUsed = followData.modelUsed;
              if (Array.isArray(followData.groundingSources) && followData.groundingSources.length > 0) {
                finalSources = followData.groundingSources;
              }
            }
          } else if (!finalText) {
            // Synthesize honest summary directly from verified tool outcomes
            finalText = executedRecords.map((r) => r.summary).join(' ');
          }
        }

        const anyFailed =
          executedRecords.length > 0 &&
          executedRecords.every((r) => r.status === 'failed' || r.status === 'blocked_permission');

        const assistantMsg: ChatMessage = {
          id: `m_${Date.now()}`,
          role: 'model',
          text: finalText || 'Action could not be completed.',
          timestamp: formatTimeNow(),
          sources: finalSources,
          tools: executedRecords.length > 0 ? executedRecords : undefined,
          isError: anyFailed,
          modelUsed,
        };

        setMessages((prev) => [...prev, assistantMsg]);
        setStatus(awaitingConfirm ? 'awaiting_confirmation' : 'idle');
        if (!awaitingConfirm) {
          speakAssistantReply(assistantMsg.text);
        } else {
          speakAssistantReply('Please review and confirm this action before I proceed.');
        }
      } catch (err) {
        const errWithMeta = err as Error & {isQuotaError?: boolean};
        const errMsg = errWithMeta.message || 'Unable to reach EV-SPIDY server.';
        setMessages((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            role: 'model',
            text: errMsg,
            timestamp: formatTimeNow(),
            isError: true,
            isQuotaError: Boolean(errWithMeta.isQuotaError),
          },
        ]);
        setStatus('idle');
      } finally {
        inFlightRef.current = false;
      }
    },
    [
      messages,
      cooldownUntil,
      buildServerConfig,
      settings.deepReasoning,
      settings.memoryEnabled,
      settings.geminiModel,
      settings.autoFallbackModel,
      permissions,
      contacts,
      tasks,
      routines,
      memories,
      musicState,
      speakAssistantReply,
    ]
  );

  const handleStartListening = useCallback(async () => {
    stopSpeaking();
    if (!voiceControllerRef.current) {
      voiceControllerRef.current = new VoiceSessionController();
    }

    setStatus('listening');
    const started = await voiceControllerRef.current.start({
      lang: settings.speechLang,
      continuous: settings.continuousListening,
      wakeWord: settings.wakeWord,
      requireWakeWord: settings.continuousListening,
      onInterim: (t) => setInterimTranscript(t),
      onCommand: (transcript, viaWakeWord) => {
        setInterimTranscript('');
        void sendToAssistant(transcript, viaWakeWord ? 'wake_word' : 'voice');
      },
      onSpectrum: (bars) => setSpectrum(bars),
      onError: (msg) => {
        setInterimTranscript('');
        setStatus('idle');
        setMessages((prev) => [
          ...prev,
          {
            id: `v_err_${Date.now()}`,
            role: 'model',
            text: msg,
            timestamp: formatTimeNow(),
            isError: true,
          },
        ]);
      },
      onStop: () => {
        setInterimTranscript('');
        setSpectrum([]);
        setStatus((cur) => (cur === 'listening' ? 'idle' : cur));
      },
    });

    if (started) {
      setPermissions((p) => ({...p, microphone: true}));
    }
  }, [settings.speechLang, settings.continuousListening, settings.wakeWord, sendToAssistant]);

  const handleStopListening = useCallback(() => {
    voiceControllerRef.current?.stop();
    setInterimTranscript('');
    setSpectrum([]);
    setStatus('idle');
  }, []);

  const handleInterruptSpeech = useCallback(() => {
    stopSpeaking();
    setStatus('idle');
  }, []);

  const handleConfirmAction = (pending: PendingConfirmation, editedMessage?: string) => {
    setPendingConfirmation(null);
    setStatus('idle');
    if (pending.toolName === 'make_call') {
      const outcome = triggerDialer(pending.phoneNumber);
      setMessages((prev) => [
        ...prev,
        {
          id: `conf_${Date.now()}`,
          role: 'model',
          text: outcome.message,
          timestamp: formatTimeNow(),
          isError: !outcome.success,
        },
      ]);
      speakAssistantReply(outcome.message);
      return;
    }

    const body = editedMessage !== undefined ? editedMessage : pending.message || '';
    const outcome = triggerMessageComposer({
      platform: pending.platform || 'sms',
      phoneNumber: pending.phoneNumber,
      message: body,
    });
    setMessages((prev) => [
      ...prev,
      {
        id: `conf_${Date.now()}`,
        role: 'model',
        text: outcome.message,
        timestamp: formatTimeNow(),
        isError: !outcome.success,
      },
    ]);
    speakAssistantReply(outcome.message);
  };

  const handleCancelAction = (pending: PendingConfirmation) => {
    setPendingConfirmation(null);
    setStatus('idle');
    const msg = `Cancelled ${pending.toolName === 'make_call' ? 'call' : 'message'} to ${pending.contactName}.`;
    setMessages((prev) => [
      ...prev,
      {id: `canc_${Date.now()}`, role: 'model', text: msg, timestamp: formatTimeNow()},
    ]);
  };

  const handleTogglePermission = async (perm: keyof PermissionState) => {
    if (perm === 'notifications' && !permissions.notifications && typeof Notification !== 'undefined') {
      const res = await Notification.requestPermission();
      setPermissions((p) => ({...p, notifications: res === 'granted'}));
      return;
    }
    if (perm === 'microphone' && !permissions.microphone) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({audio: true});
        stream.getTracks().forEach((t) => t.stop());
        setPermissions((p) => ({...p, microphone: true}));
      } catch {
        setPermissions((p) => ({...p, microphone: false}));
      }
      return;
    }
    setPermissions((p) => ({...p, [perm]: !p[perm]}));
  };

  const handleMusicAction = (action: 'play' | 'pause' | 'next' | 'previous') => {
    let idx = musicState.trackIndex;
    let playing = musicState.playing;
    if (action === 'pause') {
      stopAmbientMusic();
      playing = false;
    } else {
      if (action === 'next') idx = (idx + 1) % AMBIENT_TRACKS.length;
      if (action === 'previous') idx = (idx - 1 + AMBIENT_TRACKS.length) % AMBIENT_TRACKS.length;
      startAmbientMusic(idx);
      playing = true;
    }
    const track = AMBIENT_TRACKS[idx];
    setMusicState({playing, trackTitle: track.title, artist: track.artist, trackIndex: idx});
  };

  const navigateWorkspace = (tab: WorkspaceTab) => {
    setWorkspaceTab(tab);
    setMobileView(tab);
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-[#070709] text-zinc-900 dark:text-zinc-100 flex flex-col">
      {/* Top Bar Contract: 3 zones separated cleanly */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 dark:border-zinc-800/80 bg-white/85 dark:bg-[#070709]/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setMobileView('assistant');
            }}
            className="text-lg font-display font-bold tracking-tight text-zinc-900 dark:text-white whitespace-nowrap shrink-0"
          >
            {settings.assistantName}
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-600 dark:text-zinc-400">
            <button
              type="button"
              onClick={() => navigateWorkspace('tasks')}
              className={`hover:text-zinc-900 dark:hover:text-white transition whitespace-nowrap shrink-0 ${
                workspaceTab === 'tasks' ? 'text-zinc-900 dark:text-white underline underline-offset-8' : ''
              }`}
            >
              Tasks
            </button>
            <button
              type="button"
              onClick={() => navigateWorkspace('schedule')}
              className={`hover:text-zinc-900 dark:hover:text-white transition whitespace-nowrap shrink-0 ${
                workspaceTab === 'schedule' ? 'text-zinc-900 dark:text-white underline underline-offset-8' : ''
              }`}
            >
              Alarms
            </button>
            <button
              type="button"
              onClick={() => navigateWorkspace('device')}
              className={`hover:text-zinc-900 dark:hover:text-white transition whitespace-nowrap shrink-0 ${
                workspaceTab === 'device' ? 'text-zinc-900 dark:text-white underline underline-offset-8' : ''
              }`}
            >
              Device
            </button>
            <button
              type="button"
              onClick={() => navigateWorkspace('memory')}
              className={`hover:text-zinc-900 dark:hover:text-white transition whitespace-nowrap shrink-0 ${
                workspaceTab === 'memory' ? 'text-zinc-900 dark:text-white underline underline-offset-8' : ''
              }`}
            >
              Memory
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton accentClass={ACCENT_BTN_CLASS[settings.accentTheme]} />
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="min-h-[40px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-[#121218] text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Settings className="w-3.5 h-3.5" />
              Settings
            </button>
          </div>
        </div>
      </header>

      {/* Main Responsive Dashboard */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 pb-24 lg:pb-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: AI Core Orb + Quick Device Status */}
          <div
            className={`lg:col-span-4 space-y-5 ${
              mobileView === 'assistant' ? 'block' : 'hidden lg:block'
            }`}
          >
            <AICoreOrb
              assistantName={settings.assistantName}
              status={status}
              accentTheme={settings.accentTheme}
              spectrum={spectrum}
              interimTranscript={interimTranscript}
              continuousListening={settings.continuousListening}
              wakeWord={settings.wakeWord}
              onStartListening={() => void handleStartListening()}
              onStopListening={handleStopListening}
              onInterruptSpeech={handleInterruptSpeech}
              onToggleContinuous={() =>
                setSettings((s) => ({...s, continuousListening: !s.continuousListening}))
              }
            />

            {/* Compact System Context Summary */}
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#101015] p-5 space-y-3">
              <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Active Context
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-zinc-500 dark:text-zinc-400">Preferred Name</p>
                  <p className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5 truncate">
                    {settings.userPreferredName || 'Not set'}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-500 dark:text-zinc-400">Saved Memories</p>
                  <p className="font-mono-tabular font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                    {memories.length} items
                  </p>
                </div>
                <div>
                  <p className="text-zinc-500 dark:text-zinc-400">Active Tasks</p>
                  <p className="font-mono-tabular font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                    {tasks.filter((t) => !t.completed).length} pending
                  </p>
                </div>
                <div>
                  <p className="text-zinc-500 dark:text-zinc-400">Battery</p>
                  <p className="font-mono-tabular font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                    {battery.supported && battery.level !== null
                      ? `${Math.round(battery.level * 100)}%`
                      : 'Restricted'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Chat + Workspace Dock */}
          <div className="lg:col-span-8 space-y-6">
            <div className={mobileView === 'assistant' ? 'block' : 'hidden lg:block'}>
              <ChatPanel
                assistantName={settings.assistantName}
                messages={messages}
                status={status}
                accentTheme={settings.accentTheme}
                selectedModel={settings.geminiModel}
                cooldownSeconds={cooldownSeconds}
                pendingConfirmation={pendingConfirmation}
                onSelectModel={(model) => {
                  setSettings((s) => ({...s, geminiModel: model}));
                  setCooldownUntil(0);
                }}
                onSendMessage={(txt) => void sendToAssistant(txt, 'text')}
                onStartVoice={() => void handleStartListening()}
                onSpeakMessage={speakAssistantReply}
                onConfirmAction={handleConfirmAction}
                onCancelAction={handleCancelAction}
              />
            </div>

            <div className={mobileView !== 'assistant' ? 'block' : 'hidden lg:block'}>
              <WorkspaceDock
                activeTab={mobileView !== 'assistant' ? mobileView : workspaceTab}
                onTabChange={(t) => {
                  setWorkspaceTab(t);
                  if (mobileView !== 'assistant') setMobileView(t);
                }}
                accentTheme={settings.accentTheme}
                tasks={tasks}
                onAddTask={(title) =>
                  setTasks((prev) => [
                    {id: `task_${Date.now()}`, title, completed: false, createdAt: new Date().toISOString()},
                    ...prev,
                  ])
                }
                onToggleTask={(id) =>
                  setTasks((prev) =>
                    prev.map((t) => (t.id === id ? {...t, completed: !t.completed} : t))
                  )
                }
                onDeleteTask={(id) => setTasks((prev) => prev.filter((t) => t.id !== id))}
                routines={routines}
                onRunRoutine={(routine) => {
                  setMobileView('assistant');
                  void sendToAssistant(
                    `Run my "${routine.name}" routine: ${routine.steps.join(', ')}.`,
                    'text'
                  );
                }}
                alarms={alarms}
                onDeleteAlarm={(id) => setAlarms((prev) => prev.filter((a) => a.id !== id))}
                reminders={reminders}
                onToggleReminder={(id) =>
                  setReminders((prev) =>
                    prev.map((r) => (r.id === id ? {...r, done: !r.done} : r))
                  )
                }
                notes={notes}
                onDeleteNote={(id) => setNotes((prev) => prev.filter((n) => n.id !== id))}
                contacts={contacts}
                onAddContact={(c) =>
                  setContacts((prev) => [{...c, id: `c_${Date.now()}`}, ...prev])
                }
                onDeleteContact={(id) => setContacts((prev) => prev.filter((c) => c.id !== id))}
                onQuickCall={(c) => {
                  setMobileView('assistant');
                  void sendToAssistant(`Call ${c.name} at ${c.phone}`, 'text');
                }}
                permissions={permissions}
                onGrantContacts={() => setPermissions((p) => ({...p, contacts: true}))}
                battery={battery}
                onRefreshBattery={() => void refreshBattery()}
                flashlightOn={flashlightOn}
                onToggleFlashlight={async () => {
                  const res = await toggleDeviceFlashlight('toggle');
                  if (res.success) {
                    setFlashlightOn(res.isOn);
                  } else {
                    setMessages((prev) => [
                      ...prev,
                      {
                        id: `fl_${Date.now()}`,
                        role: 'model',
                        text: res.message,
                        timestamp: formatTimeNow(),
                        isError: true,
                      },
                    ]);
                  }
                }}
                musicState={musicState}
                onMusicAction={handleMusicAction}
                onLaunchApp={(app) => {
                  const res = launchAppOrUrl({appName: app});
                  if (!res.success) {
                    setMessages((prev) => [
                      ...prev,
                      {
                        id: `app_${Date.now()}`,
                        role: 'model',
                        text: res.message,
                        timestamp: formatTimeNow(),
                        isError: true,
                      },
                    ]);
                    setMobileView('assistant');
                  }
                }}
                memories={memories}
                onAddMemory={(key, value) => {
                  if (key.toLowerCase() === 'preferred_name') {
                    setSettings((s) => ({...s, userPreferredName: value}));
                  }
                  setMemories((prev) => [
                    {
                      id: `mem_${Date.now()}`,
                      key,
                      value,
                      category: 'preference',
                      updatedAt: new Date().toISOString(),
                    },
                    ...prev,
                  ]);
                }}
                onDeleteMemory={(id) => setMemories((prev) => prev.filter((m) => m.id !== id))}
                voiceHistory={voiceHistory}
              />
            </div>
          </div>
        </div>
      </main>

      {/* Mobile Bottom Thumb-Zone Navigation (<= 15% viewport height) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 border-t border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-[#0B0B0F]/95 backdrop-blur-md grid grid-cols-4"
      >
        <button
          type="button"
          onClick={() => setMobileView('assistant')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            mobileView === 'assistant'
              ? 'text-red-500'
              : 'text-zinc-500 dark:text-zinc-400'
          }`}
        >
          <Cpu className="w-5 h-5" />
          <span>Assistant</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileView('tasks')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            mobileView === 'tasks' || mobileView === 'schedule'
              ? 'text-red-500'
              : 'text-zinc-500 dark:text-zinc-400'
          }`}
        >
          <ListChecks className="w-5 h-5" />
          <span>Tasks</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileView('device')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            mobileView === 'device'
              ? 'text-red-500'
              : 'text-zinc-500 dark:text-zinc-400'
          }`}
        >
          <Smartphone className="w-5 h-5" />
          <span>Phone</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileView('memory')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            mobileView === 'memory'
              ? 'text-red-500'
              : 'text-zinc-500 dark:text-zinc-400'
          }`}
        >
          <Brain className="w-5 h-5" />
          <span>Memory</span>
        </button>
      </nav>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={setSettings}
        permissions={permissions}
        onTogglePermission={(perm) => void handleTogglePermission(perm)}
        cooldownSeconds={cooldownSeconds}
        onWipeMemory={() => {
          storage.clearAllPrivateMemory();
          setMemories([]);
          setMessages([]);
          setVoiceHistory([]);
          setSettings((s) => ({...s, userPreferredName: ''}));
        }}
      />

      <OfflineIndicator />
    </div>
  );
}
