export type AssistantStatus = 'idle' | 'listening' | 'thinking' | 'speaking' | 'awaiting_confirmation';

export type AccentTheme = 'red' | 'blue' | 'purple';
export type ColorMode = 'dark' | 'light';
export type PersonalityMode = 'tactical' | 'companion' | 'analyst' | 'witty';
export type SpeechLanguage = 'en-IN' | 'hi-IN' | 'en-US';
export type GeminiModelId = 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';

export interface PermissionState {
  microphone: boolean;
  contacts: boolean;
  notifications: boolean;
}

export interface MemoryItem {
  id: string;
  key: string;
  value: string;
  category: 'identity' | 'preference' | 'routine';
  updatedAt: string;
}

export interface ContactItem {
  id: string;
  name: string;
  phone: string;
  relation: string;
}

export interface TaskItem {
  id: string;
  title: string;
  completed: boolean;
  createdAt: string;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  tags: string[];
  createdAt: string;
}

export interface ReminderItem {
  id: string;
  title: string;
  dueAt: string;
  priority: 'low' | 'medium' | 'high';
  done: boolean;
  createdAt: string;
}

export interface AlarmItem {
  id: string;
  type: 'alarm' | 'timer';
  label: string;
  time?: string;
  targetEpoch?: number;
  durationSeconds?: number;
  active: boolean;
  triggered?: boolean;
}

export interface AutomationRoutine {
  id: string;
  name: string;
  description: string;
  steps: string[];
}

export interface VoiceCommandHistoryItem {
  id: string;
  transcript: string;
  timestamp: string;
  source: 'voice' | 'wake_word' | 'text';
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface ToolExecutionRecord {
  id: string;
  name: string;
  status: 'executed' | 'awaiting_confirmation' | 'blocked_permission' | 'failed';
  summary: string;
}

export interface PendingConfirmation {
  id: string;
  toolName: 'make_call' | 'send_message';
  title: string;
  contactName: string;
  phoneNumber: string;
  platform?: 'sms' | 'whatsapp';
  message?: string;
  userMessage: string;
  modelContent: unknown;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  sources?: GroundingSource[];
  tools?: ToolExecutionRecord[];
  isError?: boolean;
  isQuotaError?: boolean;
  modelUsed?: string;
}

export interface AssistantSettings {
  assistantName: string;
  wakeWord: string;
  colorMode: ColorMode;
  accentTheme: AccentTheme;
  personality: PersonalityMode;
  speechLang: SpeechLanguage;
  voiceURI: string;
  voiceRate: number;
  voicePitch: number;
  autoSpeak: boolean;
  continuousListening: boolean;
  deepReasoning: boolean;
  memoryEnabled: boolean;
  userPreferredName: string;
  geminiModel: GeminiModelId;
  autoFallbackModel: boolean;
}

export interface BatteryTelemetry {
  level: number | null;
  charging: boolean | null;
  supported: boolean;
}

export interface MusicPlayerState {
  playing: boolean;
  trackTitle: string;
  artist: string;
  trackIndex: number;
}
