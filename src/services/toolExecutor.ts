import {
  AlarmItem,
  AutomationRoutine,
  ContactItem,
  MemoryItem,
  MusicPlayerState,
  NoteItem,
  PendingConfirmation,
  PermissionState,
  ReminderItem,
  TaskItem,
  ToolExecutionRecord,
} from '../types/assistant';
import {
  AMBIENT_TRACKS,
  launchAppOrUrl,
  readBatteryTelemetry,
  sendBrowserNotification,
  startAmbientMusic,
  stopAmbientMusic,
  toggleDeviceFlashlight,
} from './androidBridge';

export interface ToolContextActions {
  permissions: PermissionState;
  contacts: ContactItem[];
  tasks: TaskItem[];
  routines: AutomationRoutine[];
  memories: MemoryItem[];
  memoryEnabled: boolean;
  musicState: MusicPlayerState;
  geminiModel?: string;
  autoFallbackModel?: boolean;
  setTasks: (updater: (prev: TaskItem[]) => TaskItem[]) => void;
  setNotes: (updater: (prev: NoteItem[]) => NoteItem[]) => void;
  setReminders: (updater: (prev: ReminderItem[]) => ReminderItem[]) => void;
  setAlarms: (updater: (prev: AlarmItem[]) => AlarmItem[]) => void;
  setMemories: (updater: (prev: MemoryItem[]) => MemoryItem[]) => void;
  setPreferredName: (name: string) => void;
  setFlashlightOn: (on: boolean) => void;
  setMusicState: (state: MusicPlayerState) => void;
  onPendingConfirmation: (pending: PendingConfirmation) => void;
}

export interface ToolCallInput {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface ExecutedToolResult {
  id: string;
  name: string;
  result: Record<string, unknown>;
  record: ToolExecutionRecord;
}

function findBestContact(contacts: ContactItem[], name?: string, phone?: string): ContactItem | undefined {
  if (phone) {
    const cleanTarget = phone.replace(/\D/g, '');
    const byPhone = contacts.find((c) => c.phone.replace(/\D/g, '').includes(cleanTarget));
    if (byPhone) return byPhone;
  }
  if (name) {
    const q = name.trim().toLowerCase();
    return contacts.find((c) => c.name.toLowerCase().includes(q));
  }
  return undefined;
}

export async function executeAssistantTool(
  tool: ToolCallInput,
  ctx: ToolContextActions,
  meta: {userMessage: string; modelContent: unknown}
): Promise<ExecutedToolResult> {
  const args = tool.args || {};

  switch (tool.name) {
    case 'open_app': {
      const appName = String(args.appName || '');
      const url = typeof args.url === 'string' ? args.url : undefined;
      const screen = typeof args.screen === 'string' ? args.screen : undefined;
      const outcome = launchAppOrUrl({appName, url, screen});
      return {
        id: tool.id,
        name: tool.name,
        result: outcome,
        record: {
          id: tool.id,
          name: 'open_app',
          status: outcome.success ? 'executed' : 'failed',
          summary: outcome.message,
        },
      };
    }

    case 'make_call': {
      if (!ctx.permissions.contacts) {
        const msg = 'Contacts permission is not enabled. Enable Contacts access in Settings before looking up or calling contacts.';
        return {
          id: tool.id,
          name: tool.name,
          result: {success: false, permissionRequired: 'contacts', message: msg},
          record: {id: tool.id, name: 'make_call', status: 'blocked_permission', summary: msg},
        };
      }
      const contactName = typeof args.contactName === 'string' ? args.contactName : '';
      const rawNumber = typeof args.phoneNumber === 'string' ? args.phoneNumber : '';
      const matched = findBestContact(ctx.contacts, contactName, rawNumber);
      const finalName = matched?.name || contactName || 'Unknown Contact';
      const finalPhone = matched?.phone || rawNumber;

      if (!finalPhone) {
        const msg = `No phone number found for "${contactName || 'unspecified contact'}". Add them to Contacts or provide a number.`;
        return {
          id: tool.id,
          name: tool.name,
          result: {success: false, message: msg},
          record: {id: tool.id, name: 'make_call', status: 'failed', summary: msg},
        };
      }

      ctx.onPendingConfirmation({
        id: tool.id,
        toolName: 'make_call',
        title: `Confirm voice call to ${finalName}`,
        contactName: finalName,
        phoneNumber: finalPhone,
        userMessage: meta.userMessage,
        modelContent: meta.modelContent,
      });

      return {
        id: tool.id,
        name: tool.name,
        result: {
          success: false,
          requiresConfirmation: true,
          contactName: finalName,
          phoneNumber: finalPhone,
          message: `Awaiting user confirmation before dialing ${finalName} (${finalPhone}).`,
        },
        record: {
          id: tool.id,
          name: 'make_call',
          status: 'awaiting_confirmation',
          summary: `Waiting for confirmation to call ${finalName} (${finalPhone})`,
        },
      };
    }

    case 'send_message': {
      if (!ctx.permissions.contacts) {
        const msg = 'Contacts permission is disabled. Grant Contacts access in Settings to compose messages to contacts.';
        return {
          id: tool.id,
          name: tool.name,
          result: {success: false, permissionRequired: 'contacts', message: msg},
          record: {id: tool.id, name: 'send_message', status: 'blocked_permission', summary: msg},
        };
      }
      const platform = String(args.platform || 'sms').toLowerCase() === 'whatsapp' ? 'whatsapp' : 'sms';
      const contactName = typeof args.contactName === 'string' ? args.contactName : '';
      const rawNumber = typeof args.phoneNumber === 'string' ? args.phoneNumber : '';
      const messageBody = typeof args.message === 'string' ? args.message : '';
      const matched = findBestContact(ctx.contacts, contactName, rawNumber);
      const finalName = matched?.name || contactName || 'Recipient';
      const finalPhone = matched?.phone || rawNumber;

      ctx.onPendingConfirmation({
        id: tool.id,
        toolName: 'send_message',
        title: `Review ${platform === 'whatsapp' ? 'WhatsApp' : 'SMS'} message`,
        contactName: finalName,
        phoneNumber: finalPhone,
        platform,
        message: messageBody,
        userMessage: meta.userMessage,
        modelContent: meta.modelContent,
      });

      return {
        id: tool.id,
        name: tool.name,
        result: {
          success: false,
          requiresConfirmation: true,
          platform,
          contactName: finalName,
          phoneNumber: finalPhone,
          messageDraft: messageBody,
          message: `Prepared ${platform} draft for ${finalName}. User confirmation is required before opening/sending.`,
        },
        record: {
          id: tool.id,
          name: 'send_message',
          status: 'awaiting_confirmation',
          summary: `Draft ready for ${finalName} via ${platform.toUpperCase()} — awaiting approval`,
        },
      };
    }

    case 'set_alarm': {
      const alarmType = String(args.type || 'alarm').toLowerCase() === 'timer' ? 'timer' : 'alarm';
      const label = String(args.label || (alarmType === 'timer' ? 'Countdown Timer' : 'Alarm'));
      const time = typeof args.time === 'string' ? args.time : undefined;
      const durationSeconds = typeof args.durationSeconds === 'number' ? args.durationSeconds : undefined;

      const newAlarm: AlarmItem = {
        id: `alm_${Date.now()}`,
        type: alarmType,
        label,
        time,
        durationSeconds,
        targetEpoch: alarmType === 'timer' && durationSeconds ? Date.now() + durationSeconds * 1000 : undefined,
        active: true,
        triggered: false,
      };
      ctx.setAlarms((prev) => [newAlarm, ...prev]);

      if (ctx.permissions.notifications) {
        void sendBrowserNotification(
          `${alarmType === 'timer' ? 'Timer' : 'Alarm'} Scheduled`,
          `${label}${time ? ` at ${time}` : durationSeconds ? ` (${durationSeconds}s)` : ''}`
        );
      }

      const summary =
        alarmType === 'timer'
          ? `Started timer "${label}" for ${durationSeconds ?? 60} seconds.`
          : `Set alarm "${label}" for ${time || '07:00'}.`;

      return {
        id: tool.id,
        name: tool.name,
        result: {success: true, alarm: newAlarm, message: summary},
        record: {id: tool.id, name: 'set_alarm', status: 'executed', summary},
      };
    }

    case 'create_reminder': {
      const title = String(args.title || 'Untitled reminder');
      const dueAt = String(args.dueAt || 'Today');
      const prioRaw = String(args.priority || 'medium').toLowerCase();
      const priority: 'low' | 'medium' | 'high' =
        prioRaw === 'high' || prioRaw === 'low' ? prioRaw : 'medium';

      const newReminder: ReminderItem = {
        id: `rem_${Date.now()}`,
        title,
        dueAt,
        priority,
        done: false,
        createdAt: new Date().toISOString(),
      };
      ctx.setReminders((prev) => [newReminder, ...prev]);
      const summary = `Reminder saved: "${title}" (${dueAt}).`;
      return {
        id: tool.id,
        name: tool.name,
        result: {success: true, reminder: newReminder, message: summary},
        record: {id: tool.id, name: 'create_reminder', status: 'executed', summary},
      };
    }

    case 'web_search': {
      const query = String(args.query || '');
      try {
        const res = await fetch('/api/assistant/search', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            query,
            model: ctx.geminiModel,
            autoFallbackModel: ctx.autoFallbackModel,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Search failed');
        }
        return {
          id: tool.id,
          name: tool.name,
          result: {success: true, summary: data.summary, sources: data.sources},
          record: {
            id: tool.id,
            name: 'web_search',
            status: 'executed',
            summary: `Searched web for "${query}" (${data.sources?.length || 0} sources)`,
          },
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Web search failed';
        return {
          id: tool.id,
          name: tool.name,
          result: {success: false, message: msg},
          record: {id: tool.id, name: 'web_search', status: 'failed', summary: msg},
        };
      }
    }

    case 'control_flashlight': {
      const desired = String(args.state || 'toggle').toLowerCase();
      const mode: 'on' | 'off' | 'toggle' =
        desired === 'on' || desired === 'off' ? desired : 'toggle';
      const outcome = await toggleDeviceFlashlight(mode);
      if (outcome.success) {
        ctx.setFlashlightOn(outcome.isOn);
      }
      return {
        id: tool.id,
        name: tool.name,
        result: outcome,
        record: {
          id: tool.id,
          name: 'control_flashlight',
          status: outcome.success ? 'executed' : 'failed',
          summary: outcome.message,
        },
      };
    }

    case 'get_battery_status': {
      const telemetry = await readBatteryTelemetry();
      if (!telemetry.supported || telemetry.level === null) {
        const msg = 'Battery API is restricted by this browser. Use Android Chrome or the Android APK for live battery telemetry.';
        return {
          id: tool.id,
          name: tool.name,
          result: {success: false, message: msg},
          record: {id: tool.id, name: 'get_battery_status', status: 'failed', summary: msg},
        };
      }
      const pct = Math.round(telemetry.level * 100);
      const msg = `Battery is at ${pct}% and currently ${telemetry.charging ? 'charging' : 'on battery power'}.`;
      return {
        id: tool.id,
        name: tool.name,
        result: {success: true, percentage: pct, charging: telemetry.charging, message: msg},
        record: {id: tool.id, name: 'get_battery_status', status: 'executed', summary: msg},
      };
    }

    case 'play_music': {
      const action = String(args.action || 'play').toLowerCase();
      let nextIdx = ctx.musicState.trackIndex;
      let playing = ctx.musicState.playing;

      if (action === 'pause') {
        stopAmbientMusic();
        playing = false;
      } else {
        if (action === 'next') nextIdx = (nextIdx + 1) % AMBIENT_TRACKS.length;
        if (action === 'previous') nextIdx = (nextIdx - 1 + AMBIENT_TRACKS.length) % AMBIENT_TRACKS.length;
        startAmbientMusic(nextIdx);
        playing = true;
      }

      const track = AMBIENT_TRACKS[nextIdx];
      ctx.setMusicState({
        playing,
        trackTitle: typeof args.query === 'string' && args.query ? `${args.query} · ${track.title}` : track.title,
        artist: track.artist,
        trackIndex: nextIdx,
      });

      const msg = playing ? `Playing "${track.title}".` : 'Music playback paused.';
      return {
        id: tool.id,
        name: tool.name,
        result: {success: true, playing, track: track.title, message: msg},
        record: {id: tool.id, name: 'play_music', status: 'executed', summary: msg},
      };
    }

    case 'create_note': {
      const title = String(args.title || 'Quick Note');
      const content = String(args.content || '');
      const tags = Array.isArray(args.tags) ? args.tags.map(String) : [];
      const note: NoteItem = {
        id: `note_${Date.now()}`,
        title,
        content,
        tags,
        createdAt: new Date().toISOString(),
      };
      ctx.setNotes((prev) => [note, ...prev]);
      const msg = `Saved note "${title}".`;
      return {
        id: tool.id,
        name: tool.name,
        result: {success: true, note, message: msg},
        record: {id: tool.id, name: 'create_note', status: 'executed', summary: msg},
      };
    }

    case 'manage_tasks': {
      const action = String(args.action || 'list').toLowerCase();
      const title = typeof args.title === 'string' ? args.title : '';
      if (action === 'add' && title) {
        const newTask: TaskItem = {
          id: `task_${Date.now()}`,
          title,
          completed: false,
          createdAt: new Date().toISOString(),
        };
        ctx.setTasks((prev) => [newTask, ...prev]);
        const msg = `Added task "${title}".`;
        return {
          id: tool.id,
          name: tool.name,
          result: {success: true, task: newTask, message: msg},
          record: {id: tool.id, name: 'manage_tasks', status: 'executed', summary: msg},
        };
      }
      if (action === 'complete') {
        let completedTitle = '';
        ctx.setTasks((prev) =>
          prev.map((t) => {
            if (
              (args.taskId && t.id === args.taskId) ||
              (title && t.title.toLowerCase().includes(title.toLowerCase()))
            ) {
              completedTitle = t.title;
              return {...t, completed: true};
            }
            return t;
          })
        );
        const msg = completedTitle ? `Marked "${completedTitle}" as completed.` : 'No matching task found to complete.';
        return {
          id: tool.id,
          name: tool.name,
          result: {success: Boolean(completedTitle), message: msg},
          record: {
            id: tool.id,
            name: 'manage_tasks',
            status: completedTitle ? 'executed' : 'failed',
            summary: msg,
          },
        };
      }
      if (action === 'delete') {
        let deleted = false;
        ctx.setTasks((prev) =>
          prev.filter((t) => {
            const match =
              (args.taskId && t.id === args.taskId) ||
              (title && t.title.toLowerCase().includes(title.toLowerCase()));
            if (match) deleted = true;
            return !match;
          })
        );
        const msg = deleted ? `Removed task "${title || args.taskId}".` : 'No matching task found.';
        return {
          id: tool.id,
          name: tool.name,
          result: {success: deleted, message: msg},
          record: {id: tool.id, name: 'manage_tasks', status: deleted ? 'executed' : 'failed', summary: msg},
        };
      }
      if (action === 'run_routine') {
        const routineName = String(args.routineName || '');
        const found = ctx.routines.find((r) => r.name.toLowerCase().includes(routineName.toLowerCase()));
        if (!found) {
          const msg = `Routine "${routineName}" not found.`;
          return {
            id: tool.id,
            name: tool.name,
            result: {success: false, message: msg},
            record: {id: tool.id, name: 'manage_tasks', status: 'failed', summary: msg},
          };
        }
        const msg = `Triggered routine "${found.name}" (${found.steps.join(' -> ')}).`;
        return {
          id: tool.id,
          name: tool.name,
          result: {success: true, routine: found, message: msg},
          record: {id: tool.id, name: 'manage_tasks', status: 'executed', summary: msg},
        };
      }

      const activeList = ctx.tasks.map((t) => `${t.completed ? '[Done]' : '[Todo]'} ${t.title}`);
      return {
        id: tool.id,
        name: tool.name,
        result: {success: true, tasks: ctx.tasks, message: activeList.join('; ') || 'No tasks yet.'},
        record: {
          id: tool.id,
          name: 'manage_tasks',
          status: 'executed',
          summary: `Listed ${ctx.tasks.length} task(s)`,
        },
      };
    }

    case 'save_memory': {
      if (!ctx.memoryEnabled) {
        const msg = 'Personal memory storage is turned off in Settings.';
        return {
          id: tool.id,
          name: tool.name,
          result: {success: false, message: msg},
          record: {id: tool.id, name: 'save_memory', status: 'blocked_permission', summary: msg},
        };
      }
      const key = String(args.key || 'preference').trim();
      const value = String(args.value || '').trim();
      const catRaw = String(args.category || 'preference').toLowerCase();
      const category: 'identity' | 'preference' | 'routine' =
        catRaw === 'identity' || catRaw === 'routine' ? catRaw : 'preference';

      if (key === 'preferred_name' && value) {
        ctx.setPreferredName(value);
      }

      const item: MemoryItem = {
        id: `mem_${Date.now()}`,
        key,
        value,
        category,
        updatedAt: new Date().toISOString(),
      };
      ctx.setMemories((prev) => {
        const withoutDup = prev.filter((m) => m.key.toLowerCase() !== key.toLowerCase());
        return [item, ...withoutDup];
      });
      const msg = `Remembered ${key}: ${value}`;
      return {
        id: tool.id,
        name: tool.name,
        result: {success: true, memory: item, message: msg},
        record: {id: tool.id, name: 'save_memory', status: 'executed', summary: msg},
      };
    }

    default:
      return {
        id: tool.id,
        name: tool.name,
        result: {success: false, message: `Unsupported tool "${tool.name}".`},
        record: {id: tool.id, name: tool.name, status: 'failed', summary: `Unsupported tool "${tool.name}"`},
      };
  }
}
