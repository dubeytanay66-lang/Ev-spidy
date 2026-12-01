import {
  Content,
  FunctionDeclaration,
  GenerateContentResponse,
  GoogleGenAI,
  Part,
  ThinkingLevel,
  Type,
} from '@google/genai';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export const SUPPORTED_MODELS = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;
export type SupportedModelId = (typeof SUPPORTED_MODELS)[number];
export const DEFAULT_MODEL: SupportedModelId = 'gemini-4-hydrogen';
const FALLBACK_MODEL: SupportedModelId = 'gemini-3.1-flash-lite';

export function resolveModel(requested?: string): SupportedModelId {
  if (requested && (SUPPORTED_MODELS as readonly string[]).includes(requested)) {
    return requested as SupportedModelId;
  }
  return DEFAULT_MODEL;
}

export class GeminiApiError extends Error {
  status: number;
  code: string;
  retryable: boolean;
  quotaExhausted: boolean;
  retryAfterSeconds: number;

  constructor(params: {
    message: string;
    status: number;
    code: string;
    retryable: boolean;
    quotaExhausted: boolean;
    retryAfterSeconds?: number;
  }) {
    super(params.message);
    this.status = params.status;
    this.code = params.code;
    this.retryable = params.retryable;
    this.quotaExhausted = params.quotaExhausted;
    this.retryAfterSeconds = params.retryAfterSeconds ?? 0;
  }
}

function classifyError(err: unknown): GeminiApiError {
  if (err instanceof GeminiApiError) return err;

  const rawMsg = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  const lower = rawMsg.toLowerCase();

  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'MY_GEMINI_API_KEY') {
    return new GeminiApiError({
      message:
        'Gemini API key is not configured. Open Settings > Secrets in AI Studio to attach your API key.',
      status: 403,
      code: 'API_KEY_MISSING',
      retryable: false,
      quotaExhausted: false,
    });
  }

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return new GeminiApiError({
      message:
        'Your Gemini API key was rejected or lacks permission. Please verify it in Settings > Secrets.',
      status: 403,
      code: 'API_KEY_INVALID',
      retryable: false,
      quotaExhausted: false,
    });
  }

  if (lower.includes('not_found') || lower.includes('404')) {
    return new GeminiApiError({
      message: 'The selected Gemini model is currently unavailable. Try switching models in Settings.',
      status: 404,
      code: 'MODEL_NOT_FOUND',
      retryable: false,
      quotaExhausted: false,
    });
  }

  const isRateLimit =
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('rate limit') ||
    lower.includes('quota');

  if (isRateLimit) {
    const isHardDailyQuota =
      lower.includes('perday') ||
      lower.includes('daily') ||
      lower.includes('limit: 0') ||
      lower.includes('billing');

    const retryMatch = rawMsg.match(/retry\s*(?:in|after)?\s*(\d+(?:\.\d+)?)\s*s/i);
    const parsedRetrySec = retryMatch ? Math.ceil(Number(retryMatch[1])) : isHardDailyQuota ? 60 : 15;

    return new GeminiApiError({
      message: isHardDailyQuota
        ? 'Gemini API quota is exhausted for now. Try switching to Gemini 3.1 Flash Lite, wait for quota reset, or use local tasks (timers, time, date, math).'
        : 'Gemini API rate limit reached temporarily. Please wait a few seconds before sending another AI query, or use local tools right away.',
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      retryable: !isHardDailyQuota,
      quotaExhausted: true,
      retryAfterSeconds: Math.min(120, Math.max(5, parsedRetrySec)),
    });
  }

  const isTransientUpstream =
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('fetch failed');

  if (isTransientUpstream) {
    return new GeminiApiError({
      message: 'Gemini service is temporarily busy. Please try again in a moment.',
      status: 503,
      code: 'UPSTREAM_UNAVAILABLE',
      retryable: true,
      quotaExhausted: false,
      retryAfterSeconds: 5,
    });
  }

  return new GeminiApiError({
    message: rawMsg || 'Unexpected Gemini API error.',
    status: 500,
    code: 'INTERNAL_ERROR',
    retryable: false,
    quotaExhausted: false,
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateWithBackoffAndFallback(params: {
  model: SupportedModelId;
  autoFallbackModel?: boolean;
  buildRequest: (model: SupportedModelId) => Parameters<typeof ai.models.generateContent>[0];
}): Promise<{response: GenerateContentResponse; modelUsed: SupportedModelId}> {
  const maxRetries = 2; // Up to 3 total attempts per model with exponential backoff
  const baseDelayMs = 1200;

  const tryModel = async (targetModel: SupportedModelId): Promise<GenerateContentResponse> => {
    let lastErr: GeminiApiError | null = null;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await ai.models.generateContent(params.buildRequest(targetModel));
      } catch (err) {
        const classified = classifyError(err);
        lastErr = classified;
        if (!classified.retryable || attempt === maxRetries) {
          throw classified;
        }
        const jitter = Math.floor(Math.random() * 350);
        const delayMs = Math.min(5500, baseDelayMs * Math.pow(2, attempt) + jitter);
        await sleep(delayMs);
      }
    }
    throw lastErr!;
  };

  try {
    const response = await tryModel(params.model);
    return {response, modelUsed: params.model};
  } catch (err) {
    const classified = classifyError(err);
    if (
      classified.status === 429 &&
      params.autoFallbackModel !== false &&
      params.model !== FALLBACK_MODEL
    ) {
      const response = await tryModel(FALLBACK_MODEL);
      return {response, modelUsed: FALLBACK_MODEL};
    }
    throw classified;
  }
}

export const EV_SPIDY_TOOLS: FunctionDeclaration[] = [
  {
    name: 'open_app',
    description:
      'Open an installed application on the user device (e.g., YouTube, Chrome, WhatsApp, Settings, Spotify, Maps, Gmail, Camera) or open a specific website URL / Android settings screen.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        appName: {
          type: Type.STRING,
          description: 'Name of the application to open, e.g. YouTube, Chrome, WhatsApp, Settings.',
        },
        url: {
          type: Type.STRING,
          description: 'Optional full https URL to open if the user asked to open a specific website.',
        },
        screen: {
          type: Type.STRING,
          description: 'Optional Android settings screen (wifi, bluetooth, display, battery, sound, apps).',
        },
      },
      required: ['appName'],
    },
  },
  {
    name: 'make_call',
    description:
      'Initiate a voice phone call or search contacts by name and open the phone dialer. Requires contacts permission and explicit user confirmation before dialing.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        contactName: {
          type: Type.STRING,
          description: 'Name of the contact to look up and call.',
        },
        phoneNumber: {
          type: Type.STRING,
          description: 'Direct phone number if spoken or typed by the user.',
        },
        confirmed: {
          type: Type.BOOLEAN,
          description: 'Always false on first invocation so the user can review and authorize the call.',
        },
      },
    },
  },
  {
    name: 'send_message',
    description:
      'Compose and prepare an SMS or WhatsApp message for a contact. Always let the user review and confirm before sending.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        platform: {
          type: Type.STRING,
          description: 'Messaging platform: "sms" or "whatsapp".',
        },
        contactName: {
          type: Type.STRING,
          description: 'Recipient contact name.',
        },
        phoneNumber: {
          type: Type.STRING,
          description: 'Recipient phone number if known.',
        },
        message: {
          type: Type.STRING,
          description: 'The exact message body drafted for user review.',
        },
        confirmed: {
          type: Type.BOOLEAN,
          description: 'Always false initially so the user can review and confirm before sending.',
        },
      },
      required: ['platform', 'message'],
    },
  },
  {
    name: 'set_alarm',
    description: 'Set a real alarm for a specific clock time or start a countdown timer.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        type: {
          type: Type.STRING,
          description: 'Either "alarm" or "timer".',
        },
        time: {
          type: Type.STRING,
          description: 'Clock time in HH:MM (24h) format for alarms, e.g. "06:30".',
        },
        durationSeconds: {
          type: Type.NUMBER,
          description: 'Duration in seconds for timers, e.g. 300 for 5 minutes.',
        },
        label: {
          type: Type.STRING,
          description: 'Short descriptive label for the alarm or timer.',
        },
      },
      required: ['type', 'label'],
    },
  },
  {
    name: 'create_reminder',
    description: 'Create a scheduled personal reminder.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Reminder description.',
        },
        dueAt: {
          type: Type.STRING,
          description: 'Human-readable or ISO date/time when the reminder is due.',
        },
        priority: {
          type: Type.STRING,
          description: 'Priority level: "low", "medium", or "high".',
        },
      },
      required: ['title'],
    },
  },
  {
    name: 'web_search',
    description:
      'Search real-time web information for current events, live weather, news summaries, research, or facts.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'The search query.',
        },
        category: {
          type: Type.STRING,
          description: 'Category: "general", "weather", "news", or "research".',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'control_flashlight',
    description: 'Turn the device camera flashlight / torch on, off, or toggle it.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        state: {
          type: Type.STRING,
          description: 'Desired state: "on", "off", or "toggle".',
        },
      },
      required: ['state'],
    },
  },
  {
    name: 'get_battery_status',
    description: 'Check current device battery percentage, charging status, and estimated remaining time.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        detail: {
          type: Type.STRING,
          description: 'Optional level of detail ("summary" or "full").',
        },
      },
    },
  },
  {
    name: 'play_music',
    description: 'Control music playback (play, pause, next, previous) or play a requested track/genre.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: 'Playback action: "play", "pause", "next", or "previous".',
        },
        query: {
          type: Type.STRING,
          description: 'Optional song, artist, or mood query.',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'create_note',
    description: 'Save a structured personal note to the user workspace.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Short title for the note.',
        },
        content: {
          type: Type.STRING,
          description: 'Full content of the note.',
        },
        tags: {
          type: Type.ARRAY,
          items: {type: Type.STRING},
          description: 'Optional category keywords.',
        },
      },
      required: ['title', 'content'],
    },
  },
  {
    name: 'manage_tasks',
    description:
      'Add, complete, delete, or list daily tasks, or execute a multi-step automation routine.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: 'Action: "add", "complete", "delete", "list", or "run_routine".',
        },
        title: {
          type: Type.STRING,
          description: 'Task title when adding or completing by name.',
        },
        routineName: {
          type: Type.STRING,
          description: 'Name of the automation routine to run if action is "run_routine".',
        },
        taskId: {
          type: Type.STRING,
          description: 'Task ID if known.',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'save_memory',
    description:
      'Store a user preference or personal fact ONLY when the user has enabled memory permissions and shared a useful preference (such as preferred name, favorite music, wake time, language preference).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        key: {
          type: Type.STRING,
          description: 'Memory key, e.g. "preferred_name", "coffee_order", "language".',
        },
        value: {
          type: Type.STRING,
          description: 'Value to remember.',
        },
        category: {
          type: Type.STRING,
          description: 'Category: "identity", "preference", or "routine".',
        },
      },
      required: ['key', 'value'],
    },
  },
];

export interface AssistantConfigInput {
  assistantName: string;
  personality: string;
  userPreferredName: string;
  memories: Array<{key: string; value: string; category: string}>;
  memoryEnabled: boolean;
  permissions: {
    microphone: boolean;
    contacts: boolean;
    notifications: boolean;
  };
  deviceContext: {
    batteryLevel?: number | null;
    batteryCharging?: boolean | null;
    localTime: string;
    platform: string;
    activeTasksCount: number;
    routines: string[];
  };
}

export interface ChatTurnMessage {
  role: 'user' | 'model';
  text: string;
}

const PERSONALITY_DIRECTIVES: Record<string, string> = {
  tactical:
    'Voice & Persona: Sharp, loyal, tactical, crisp and decisive like an advanced personal AI tactical co-pilot. Warm yet efficient, never robotic.',
  companion:
    'Voice & Persona: Warm, empathetic, conversational, encouraging, and naturally attentive to the user’s wellbeing.',
  analyst:
    'Voice & Persona: Structured, deeply logical, analytical, breaking down complex topics step by step with clarity.',
  witty:
    'Voice & Persona: Clever, lightly humorous, quick-witted, and charming while remaining strictly helpful and accurate.',
};

function buildSystemInstruction(cfg: AssistantConfigInput): string {
  const persona = PERSONALITY_DIRECTIVES[cfg.personality] ?? PERSONALITY_DIRECTIVES.tactical;
  const memoryLines =
    cfg.memoryEnabled && cfg.memories.length > 0
      ? cfg.memories.map((m) => `- ${m.key}: ${m.value}`).join('\n')
      : 'No saved personal memories or memory saving is currently paused.';

  const userName = cfg.userPreferredName?.trim()
    ? `Address the user as "${cfg.userPreferredName.trim()}" naturally when appropriate.`
    : 'Ask for or learn the user’s preferred name politely if they share it.';

  return [
    `You are ${cfg.assistantName || 'EV-SPIDY'}, an advanced personal AI voice assistant designed for Android and mobile-first intelligence.`,
    persona,
    userName,
    `Language Fluency: Understand and respond seamlessly in English, Hindi (Devanagari or Romanized), and Hinglish—mirroring the user's chosen language naturally.`,
    `Core Rules & Honesty:`,
    `1. Think logically through complex requests and break multi-step problems into clear, actionable steps.`,
    `2. NEVER pretend to have completed an action that failed or lacked permission. Report exact tool outcomes honestly.`,
    `3. For calls (make_call) and messages (send_message), ALWAYS set confirmed=false on initial request so the user reviews and confirms before execution.`,
    `4. Respect user permissions: Microphone=${cfg.permissions.microphone ? 'granted' : 'denied'}, Contacts=${cfg.permissions.contacts ? 'granted' : 'denied'}, Notifications=${cfg.permissions.notifications ? 'granted' : 'denied'}.`,
    `5. If memory saving is enabled (${cfg.memoryEnabled}) and the user states a clear personal preference or their name, call save_memory politely.`,
    `6. Keep spoken-friendly replies concise and natural unless the user asks for deep coding, math, research, or step-by-step explanations.`,
    `Current Device Context:`,
    `- Local Time: ${cfg.deviceContext.localTime}`,
    `- Platform: ${cfg.deviceContext.platform}`,
    `- Battery: ${cfg.deviceContext.batteryLevel != null ? `${Math.round(cfg.deviceContext.batteryLevel * 100)}% (${cfg.deviceContext.batteryCharging ? 'charging' : 'discharging'})` : 'Unknown on this browser'}`,
    `- Active Tasks: ${cfg.deviceContext.activeTasksCount}`,
    `- Available Automation Routines: ${cfg.deviceContext.routines.join(', ') || 'None'}`,
    `Stored Personal Memory:`,
    memoryLines,
  ].join('\n');
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface BrainToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface BrainResponse {
  text: string;
  toolCalls: BrainToolCall[];
  groundingSources: GroundingSource[];
  modelContent?: Content;
  modelUsed: SupportedModelId;
}

function extractGroundingSources(response: GenerateContentResponse): GroundingSource[] {
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const sources: GroundingSource[] = [];
  for (const chunk of chunks) {
    const web = chunk.web;
    if (web?.uri && !seen.has(web.uri)) {
      seen.add(web.uri);
      sources.push({
        title: web.title || web.uri,
        uri: web.uri,
      });
    }
  }
  return sources;
}

export async function runGroundedSearch(
  query: string,
  requestedModel?: string,
  autoFallbackModel = true
): Promise<{
  summary: string;
  sources: GroundingSource[];
  modelUsed: SupportedModelId;
}> {
  const model = resolveModel(requestedModel);
  const {response, modelUsed} = await generateWithBackoffAndFallback({
    model,
    autoFallbackModel,
    buildRequest: (activeModel) => ({
      model: activeModel,
      contents: `Provide an accurate, up-to-date, concise answer for: ${query}`,
      config: {
        tools: [{googleSearch: {}}],
        thinkingConfig: {thinkingLevel: ThinkingLevel.LOW},
      },
    }),
  });

  return {
    summary: response.text?.trim() || 'No search summary was returned.',
    sources: extractGroundingSources(response),
    modelUsed,
  };
}

export async function runAssistantTurn(params: {
  message: string;
  history: ChatTurnMessage[];
  config: AssistantConfigInput;
  deepReasoning?: boolean;
  model?: string;
  autoFallbackModel?: boolean;
}): Promise<BrainResponse> {
  const model = resolveModel(params.model);
  const contents: Content[] = params.history.slice(-10).map((turn) => ({
    role: turn.role,
    parts: [{text: turn.text}],
  }));
  contents.push({
    role: 'user',
    parts: [{text: params.message}],
  });

  const tools = [{googleSearch: {}}, {functionDeclarations: EV_SPIDY_TOOLS}];
  const {response, modelUsed} = await generateWithBackoffAndFallback({
    model,
    autoFallbackModel: params.autoFallbackModel,
    buildRequest: (activeModel) => ({
      model: activeModel,
      contents,
      config: {
        systemInstruction: buildSystemInstruction(params.config),
        tools,
        toolConfig: {includeServerSideToolInvocations: true},
        thinkingConfig: {
          thinkingLevel: params.deepReasoning ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW,
        },
      },
    }),
  });

  const modelContent = response.candidates?.[0]?.content;
  const rawCalls = response.functionCalls ?? [];
  const toolCalls: BrainToolCall[] = rawCalls.map((fc, idx) => ({
    id: fc.id || `call_${Date.now()}_${idx}`,
    name: fc.name || 'unknown',
    args: (fc.args as Record<string, unknown>) || {},
  }));

  return {
    text: response.text?.trim() || '',
    toolCalls,
    groundingSources: extractGroundingSources(response),
    modelContent,
    modelUsed,
  };
}

export async function continueAfterToolResults(params: {
  userMessage: string;
  history: ChatTurnMessage[];
  modelContent: Content;
  toolResults: Array<{id: string; name: string; result: Record<string, unknown>}>;
  config: AssistantConfigInput;
  model?: string;
  autoFallbackModel?: boolean;
}): Promise<BrainResponse> {
  const model = resolveModel(params.model);
  const contents: Content[] = params.history.slice(-10).map((turn) => ({
    role: turn.role,
    parts: [{text: turn.text}],
  }));
  contents.push({
    role: 'user',
    parts: [{text: params.userMessage}],
  });
  contents.push(params.modelContent);

  const functionResponseParts: Part[] = params.toolResults.map((tr) => ({
    functionResponse: {
      id: tr.id,
      name: tr.name,
      response: tr.result,
    },
  }));

  contents.push({
    role: 'user',
    parts: functionResponseParts,
  });

  const tools = [{googleSearch: {}}, {functionDeclarations: EV_SPIDY_TOOLS}];
  const {response, modelUsed} = await generateWithBackoffAndFallback({
    model,
    autoFallbackModel: params.autoFallbackModel,
    buildRequest: (activeModel) => ({
      model: activeModel,
      contents,
      config: {
        systemInstruction: buildSystemInstruction(params.config),
        tools,
        toolConfig: {includeServerSideToolInvocations: true},
        thinkingConfig: {thinkingLevel: ThinkingLevel.LOW},
      },
    }),
  });

  return {
    text: response.text?.trim() || '',
    toolCalls: (response.functionCalls ?? []).map((fc, idx) => ({
      id: fc.id || `call_${Date.now()}_${idx}`,
      name: fc.name || 'unknown',
      args: (fc.args as Record<string, unknown>) || {},
    })),
    groundingSources: extractGroundingSources(response),
    modelContent: response.candidates?.[0]?.content,
    modelUsed,
  };
}
