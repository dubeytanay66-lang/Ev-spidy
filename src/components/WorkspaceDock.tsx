import React, {useState} from 'react';
import {
  AlarmClock,
  BatteryCharging,
  Brain,
  CheckCircle2,
  Circle,
  ExternalLink,
  Flashlight,
  Music,
  Pause,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  StickyNote,
  Trash2,
  UserPlus,
  Zap,
} from 'lucide-react';
import {
  AccentTheme,
  AlarmItem,
  AutomationRoutine,
  BatteryTelemetry,
  ContactItem,
  MemoryItem,
  MusicPlayerState,
  NoteItem,
  PermissionState,
  ReminderItem,
  TaskItem,
  VoiceCommandHistoryItem,
} from '../types/assistant';

export type WorkspaceTab = 'tasks' | 'schedule' | 'device' | 'memory';

interface WorkspaceDockProps {
  activeTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  accentTheme: AccentTheme;
  tasks: TaskItem[];
  onAddTask: (title: string) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  routines: AutomationRoutine[];
  onRunRoutine: (routine: AutomationRoutine) => void;
  alarms: AlarmItem[];
  onDeleteAlarm: (id: string) => void;
  reminders: ReminderItem[];
  onToggleReminder: (id: string) => void;
  notes: NoteItem[];
  onDeleteNote: (id: string) => void;
  contacts: ContactItem[];
  onAddContact: (c: Omit<ContactItem, 'id'>) => void;
  onDeleteContact: (id: string) => void;
  onQuickCall: (contact: ContactItem) => void;
  permissions: PermissionState;
  onGrantContacts: () => void;
  battery: BatteryTelemetry;
  onRefreshBattery: () => void;
  flashlightOn: boolean;
  onToggleFlashlight: () => void;
  musicState: MusicPlayerState;
  onMusicAction: (action: 'play' | 'pause' | 'next' | 'previous') => void;
  onLaunchApp: (appName: string) => void;
  memories: MemoryItem[];
  onAddMemory: (key: string, value: string) => void;
  onDeleteMemory: (id: string) => void;
  voiceHistory: VoiceCommandHistoryItem[];
}

const ACCENT_ACTIVE: Record<AccentTheme, string> = {
  red: 'bg-red-600 text-white',
  blue: 'bg-blue-600 text-white',
  purple: 'bg-violet-600 text-white',
};

export const WorkspaceDock: React.FC<WorkspaceDockProps> = ({
  activeTab,
  onTabChange,
  accentTheme,
  tasks,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  routines,
  onRunRoutine,
  alarms,
  onDeleteAlarm,
  reminders,
  onToggleReminder,
  notes,
  onDeleteNote,
  contacts,
  onAddContact,
  onDeleteContact,
  onQuickCall,
  permissions,
  onGrantContacts,
  battery,
  onRefreshBattery,
  flashlightOn,
  onToggleFlashlight,
  musicState,
  onMusicAction,
  onLaunchApp,
  memories,
  onAddMemory,
  onDeleteMemory,
  voiceHistory,
}) => {
  const [newTask, setNewTask] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [memKey, setMemKey] = useState('');
  const [memVal, setMemVal] = useState('');

  const tabs: Array<{id: WorkspaceTab; label: string}> = [
    {id: 'tasks', label: 'Tasks & Routines'},
    {id: 'schedule', label: 'Alarms & Notes'},
    {id: 'device', label: 'Phone & Contacts'},
    {id: 'memory', label: 'Memory & Voice'},
  ];

  return (
    <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#101015] overflow-hidden">
      {/* Segmented Control */}
      <div className="p-2 border-b border-zinc-200 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#0B0B0F] grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onTabChange(tab.id)}
            className={`min-h-[40px] rounded-xl px-3 text-xs font-medium transition whitespace-nowrap ${
              activeTab === tab.id
                ? ACCENT_ACTIVE[accentTheme]
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800/70'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="p-5">
        {/* TAB 1: TASKS & ROUTINES */}
        {activeTab === 'tasks' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Daily Tasks
              </h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newTask.trim()) return;
                  onAddTask(newTask.trim());
                  setNewTask('');
                }}
                className="mt-3 flex gap-2"
              >
                <input
                  type="text"
                  value={newTask}
                  onChange={(e) => setNewTask(e.target.value)}
                  placeholder="Add a task…"
                  className="flex-1 min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#14141B] px-3 text-xs text-zinc-900 dark:text-zinc-100"
                />
                <button
                  type="submit"
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium flex items-center gap-1 ${ACCENT_ACTIVE[accentTheme]}`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </form>

              <div className="mt-3 space-y-2 max-h-60 overflow-y-auto">
                {tasks.length === 0 ? (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 py-4">
                    No tasks yet. Ask EV-SPIDY to add one or type above.
                  </p>
                ) : (
                  tasks.map((task) => (
                    <div
                      key={task.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 px-3 py-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleTask(task.id)}
                        className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                      >
                        {task.completed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-zinc-400 shrink-0" />
                        )}
                        <span
                          className={`text-xs truncate ${
                            task.completed
                              ? 'line-through text-zinc-400 dark:text-zinc-500'
                              : 'text-zinc-800 dark:text-zinc-200'
                          }`}
                        >
                          {task.title}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        aria-label="Delete task"
                        className="p-1.5 text-zinc-400 hover:text-red-500 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Automation Routines
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Multi-step workflows triggered by voice or tap
              </p>
              <div className="mt-3 space-y-2.5">
                {routines.map((routine) => (
                  <div
                    key={routine.id}
                    className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {routine.name}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                        {routine.steps.join(' · ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRunRoutine(routine)}
                      className="min-h-[38px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      Run
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ALARMS, REMINDERS & NOTES */}
        {activeTab === 'schedule' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                <AlarmClock className="w-4 h-4" />
                Alarms & Timers
              </h3>
              <div className="mt-3 space-y-2 max-h-56 overflow-y-auto">
                {alarms.length === 0 ? (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 py-3">
                    No active alarms or timers.
                  </p>
                ) : (
                  alarms.map((a) => {
                    const remainingSec =
                      a.type === 'timer' && a.targetEpoch
                        ? Math.max(0, Math.ceil((a.targetEpoch - Date.now()) / 1000))
                        : null;
                    return (
                      <div
                        key={a.id}
                        className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 px-3 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                            {a.label}
                          </p>
                          <p className="text-[11px] font-mono-tabular text-zinc-500 dark:text-zinc-400">
                            {a.type === 'timer'
                              ? a.triggered
                                ? 'Completed'
                                : `${remainingSec}s remaining`
                              : a.time || '07:00'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteAlarm(a.id)}
                          aria-label="Remove alarm"
                          className="p-1.5 text-zinc-400 hover:text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Reminders
              </h3>
              <div className="mt-3 space-y-2 max-h-56 overflow-y-auto">
                {reminders.length === 0 ? (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 py-3">
                    No reminders scheduled yet.
                  </p>
                ) : (
                  reminders.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onToggleReminder(r.id)}
                      className="w-full text-left rounded-xl border border-zinc-200/80 dark:border-zinc-800 px-3 py-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition"
                    >
                      <p
                        className={`text-xs font-medium ${
                          r.done
                            ? 'line-through text-zinc-400'
                            : 'text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        {r.title}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {r.dueAt} · {r.priority} priority
                      </p>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                <StickyNote className="w-4 h-4" />
                Saved Notes
              </h3>
              <div className="mt-3 space-y-2 max-h-56 overflow-y-auto">
                {notes.length === 0 ? (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 py-3">
                    Ask EV-SPIDY to save a note anytime.
                  </p>
                ) : (
                  notes.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 p-3 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {n.title}
                        </p>
                        <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5 line-clamp-2">
                          {n.content}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteNote(n.id)}
                        aria-label="Delete note"
                        className="p-1 text-zinc-400 hover:text-red-500 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: PHONE CONTROL & CONTACTS */}
        {activeTab === 'device' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Device Controls & Media
              </h3>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onToggleFlashlight}
                  className={`min-h-[52px] rounded-xl border px-3.5 py-2.5 text-left transition flex items-center justify-between ${
                    flashlightOn
                      ? `${ACCENT_ACTIVE[accentTheme]} border-transparent`
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
                  }`}
                >
                  <div>
                    <p className="text-xs font-semibold">Flashlight</p>
                    <p className="text-[11px] opacity-80">{flashlightOn ? 'Active' : 'Off'}</p>
                  </div>
                  <Flashlight className="w-4 h-4 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={onRefreshBattery}
                  className="min-h-[52px] rounded-xl border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 text-left text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs font-semibold">Battery</p>
                    <p className="text-[11px] font-mono-tabular text-zinc-500 dark:text-zinc-400">
                      {battery.supported && battery.level !== null
                        ? `${Math.round(battery.level * 100)}% ${battery.charging ? '· Charging' : ''}`
                        : 'Browser restricted'}
                    </p>
                  </div>
                  <BatteryCharging className="w-4 h-4 shrink-0" />
                </button>
              </div>

              {/* Music Playback Bar */}
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Music className="w-4 h-4 text-zinc-500 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {musicState.trackTitle}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                      {musicState.artist}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onMusicAction('previous')}
                    aria-label="Previous track"
                    className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onMusicAction(musicState.playing ? 'pause' : 'play')}
                    aria-label={musicState.playing ? 'Pause music' : 'Play music'}
                    className={`p-2 rounded-lg ${ACCENT_ACTIVE[accentTheme]}`}
                  >
                    {musicState.playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onMusicAction('next')}
                    aria-label="Next track"
                    className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Quick App Launchers */}
              <div>
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-2">
                  Quick App Launchers
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {['YouTube', 'Chrome', 'WhatsApp', 'Settings'].map((app) => (
                    <button
                      key={app}
                      type="button"
                      onClick={() => onLaunchApp(app)}
                      className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 inline-flex items-center justify-center gap-1 transition"
                    >
                      <span>{app}</span>
                      <ExternalLink className="w-3 h-3 opacity-60" />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Contacts Directory */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Contacts Directory
                </h3>
                {!permissions.contacts && (
                  <button
                    type="button"
                    onClick={onGrantContacts}
                    className="text-xs font-medium text-red-500 hover:underline"
                  >
                    Grant Access
                  </button>
                )}
              </div>

              {!permissions.contacts ? (
                <div className="mt-3 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 text-xs text-zinc-600 dark:text-zinc-400 space-y-3">
                  <p>
                    Contacts access is currently locked for privacy. Grant permission to let EV-SPIDY look up contacts for calls and messages.
                  </p>
                  <button
                    type="button"
                    onClick={onGrantContacts}
                    className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold ${ACCENT_ACTIVE[accentTheme]}`}
                  >
                    Enable Contacts Permission
                  </button>
                </div>
              ) : (
                <>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!contactName.trim() || !contactPhone.trim()) return;
                      onAddContact({
                        name: contactName.trim(),
                        phone: contactPhone.trim(),
                        relation: 'Contact',
                      });
                      setContactName('');
                      setContactPhone('');
                    }}
                    className="mt-3 flex gap-2"
                  >
                    <input
                      type="text"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Name"
                      className="w-1/2 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#14141B] px-3 text-xs"
                    />
                    <input
                      type="tel"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="+91 98..."
                      className="w-1/2 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#14141B] px-3 text-xs"
                    />
                    <button
                      type="submit"
                      aria-label="Add contact"
                      className={`min-h-[38px] px-3 rounded-xl ${ACCENT_ACTIVE[accentTheme]}`}
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                    </button>
                  </form>

                  <div className="mt-3 space-y-2 max-h-44 overflow-y-auto">
                    {contacts.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                            {c.name}
                          </p>
                          <p className="text-[11px] font-mono-tabular text-zinc-500 dark:text-zinc-400">
                            {c.phone} · {c.relation}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onQuickCall(c)}
                            className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          >
                            Call
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteContact(c.id)}
                            aria-label="Delete contact"
                            className="p-1.5 text-zinc-400 hover:text-red-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: PERSONAL MEMORY & VOICE HISTORY */}
        {activeTab === 'memory' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                <Brain className="w-4 h-4" />
                Stored Personal Memory
              </h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!memKey.trim() || !memVal.trim()) return;
                  onAddMemory(memKey.trim(), memVal.trim());
                  setMemKey('');
                  setMemVal('');
                }}
                className="mt-3 flex gap-2"
              >
                <input
                  type="text"
                  value={memKey}
                  onChange={(e) => setMemKey(e.target.value)}
                  placeholder="Key (e.g. coffee)"
                  className="w-2/5 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#14141B] px-3 text-xs"
                />
                <input
                  type="text"
                  value={memVal}
                  onChange={(e) => setMemVal(e.target.value)}
                  placeholder="Value (e.g. Black, no sugar)"
                  className="w-3/5 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#14141B] px-3 text-xs"
                />
                <button
                  type="submit"
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-medium ${ACCENT_ACTIVE[accentTheme]}`}
                >
                  Save
                </button>
              </form>

              <div className="mt-3 space-y-2 max-h-52 overflow-y-auto">
                {memories.length === 0 ? (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 py-3">
                    No saved memories yet. Tell EV-SPIDY your name or preferences to remember them.
                  </p>
                ) : (
                  memories.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {m.key}: {m.value}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {m.category}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteMemory(m.id)}
                        aria-label="Delete memory"
                        className="p-1.5 text-zinc-400 hover:text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Voice Command History
              </h3>
              <div className="mt-3 space-y-2 max-h-60 overflow-y-auto">
                {voiceHistory.length === 0 ? (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 py-3">
                    Spoken commands and wake-word triggers appear here.
                  </p>
                ) : (
                  voiceHistory.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 px-3 py-2"
                    >
                      <p className="text-xs text-zinc-800 dark:text-zinc-200">
                        “{item.transcript}”
                      </p>
                      <p className="text-[11px] font-mono-tabular text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {item.source === 'wake_word' ? 'Wake word' : item.source} · {item.timestamp}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
