import {
  AlarmItem,
  AssistantSettings,
  AutomationRoutine,
  ChatMessage,
  ContactItem,
  MemoryItem,
  NoteItem,
  PermissionState,
  ReminderItem,
  TaskItem,
  VoiceCommandHistoryItem,
} from '../types/assistant';

const STORAGE_KEYS = {
  SETTINGS: 'evspidy_settings_v1',
  PERMISSIONS: 'evspidy_permissions_v1',
  MEMORIES: 'evspidy_memories_v1',
  MESSAGES: 'evspidy_messages_v1',
  TASKS: 'evspidy_tasks_v1',
  NOTES: 'evspidy_notes_v1',
  REMINDERS: 'evspidy_reminders_v1',
  ALARMS: 'evspidy_alarms_v1',
  CONTACTS: 'evspidy_contacts_v1',
  ROUTINES: 'evspidy_routines_v1',
  VOICE_HISTORY: 'evspidy_voice_history_v1',
};

export const DEFAULT_SETTINGS: AssistantSettings = {
  assistantName: 'EV-SPIDY',
  wakeWord: 'hey ev-spidy',
  colorMode: 'dark',
  accentTheme: 'red',
  personality: 'tactical',
  speechLang: 'en-IN',
  voiceURI: '',
  voiceRate: 1.04,
  voicePitch: 1.0,
  autoSpeak: true,
  continuousListening: false,
  deepReasoning: false,
  memoryEnabled: true,
  userPreferredName: '',
  geminiModel: 'gemini-4-hydrogen',
  autoFallbackModel: true,
};

export const DEFAULT_PERMISSIONS: PermissionState = {
  microphone: false,
  contacts: false,
  notifications: false,
};

const DEFAULT_ROUTINES: AutomationRoutine[] = [
  {
    id: 'routine-morning',
    name: 'Morning Briefing',
    description: 'Check battery status, list active tasks, and summarize today’s top headlines.',
    steps: ['Check battery status', 'Review active daily tasks', 'Fetch morning news briefing'],
  },
  {
    id: 'routine-focus',
    name: 'Deep Focus Mode',
    description: 'Start a 25-minute focus timer and play ambient focus audio.',
    steps: ['Set 25m focus timer', 'Start ambient focus music'],
  },
  {
    id: 'routine-night',
    name: 'Night Wrap-Up',
    description: 'Turn off flashlight, pause music, and prepare tomorrow’s 07:00 AM alarm.',
    steps: ['Turn off flashlight', 'Pause music playback', 'Set 07:00 AM alarm'],
  },
];

const DEFAULT_CONTACTS: ContactItem[] = [
  {id: 'c-1', name: 'Aarav Sharma', phone: '+91 98765 43210', relation: 'Colleague'},
  {id: 'c-2', name: 'Mom', phone: '+91 98111 22334', relation: 'Family'},
  {id: 'c-3', name: 'Priya Verma', phone: '+91 99200 11223', relation: 'Friend'},
];

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export const storage = {
  getSettings: (): AssistantSettings => ({...DEFAULT_SETTINGS, ...safeRead(STORAGE_KEYS.SETTINGS, {})}),
  saveSettings: (s: AssistantSettings) => safeWrite(STORAGE_KEYS.SETTINGS, s),

  getPermissions: (): PermissionState => ({...DEFAULT_PERMISSIONS, ...safeRead(STORAGE_KEYS.PERMISSIONS, {})}),
  savePermissions: (p: PermissionState) => safeWrite(STORAGE_KEYS.PERMISSIONS, p),

  getMemories: (): MemoryItem[] => safeRead(STORAGE_KEYS.MEMORIES, []),
  saveMemories: (m: MemoryItem[]) => safeWrite(STORAGE_KEYS.MEMORIES, m),

  getMessages: (): ChatMessage[] => safeRead(STORAGE_KEYS.MESSAGES, []),
  saveMessages: (m: ChatMessage[]) => safeWrite(STORAGE_KEYS.MESSAGES, m.slice(-60)),

  getTasks: (): TaskItem[] => safeRead(STORAGE_KEYS.TASKS, []),
  saveTasks: (t: TaskItem[]) => safeWrite(STORAGE_KEYS.TASKS, t),

  getNotes: (): NoteItem[] => safeRead(STORAGE_KEYS.NOTES, []),
  saveNotes: (n: NoteItem[]) => safeWrite(STORAGE_KEYS.NOTES, n),

  getReminders: (): ReminderItem[] => safeRead(STORAGE_KEYS.REMINDERS, []),
  saveReminders: (r: ReminderItem[]) => safeWrite(STORAGE_KEYS.REMINDERS, r),

  getAlarms: (): AlarmItem[] => safeRead(STORAGE_KEYS.ALARMS, []),
  saveAlarms: (a: AlarmItem[]) => safeWrite(STORAGE_KEYS.ALARMS, a),

  getContacts: (): ContactItem[] => safeRead(STORAGE_KEYS.CONTACTS, DEFAULT_CONTACTS),
  saveContacts: (c: ContactItem[]) => safeWrite(STORAGE_KEYS.CONTACTS, c),

  getRoutines: (): AutomationRoutine[] => safeRead(STORAGE_KEYS.ROUTINES, DEFAULT_ROUTINES),
  saveRoutines: (r: AutomationRoutine[]) => safeWrite(STORAGE_KEYS.ROUTINES, r),

  getVoiceHistory: (): VoiceCommandHistoryItem[] => safeRead(STORAGE_KEYS.VOICE_HISTORY, []),
  saveVoiceHistory: (v: VoiceCommandHistoryItem[]) => safeWrite(STORAGE_KEYS.VOICE_HISTORY, v.slice(0, 40)),

  clearAllPrivateMemory: () => {
    localStorage.removeItem(STORAGE_KEYS.MEMORIES);
    localStorage.removeItem(STORAGE_KEYS.MESSAGES);
    localStorage.removeItem(STORAGE_KEYS.VOICE_HISTORY);
  },
};
