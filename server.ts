import 'dotenv/config';
import express, {Request, Response} from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {
  AssistantConfigInput,
  ChatTurnMessage,
  continueAfterToolResults,
  DEFAULT_MODEL,
  GeminiApiError,
  runAssistantTurn,
  runGroundedSearch,
  SUPPORTED_MODELS,
} from './server/geminiBrain.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

app.use(express.json({limit: '1mb'}));

function isNonEmptyString(val: unknown, maxLen = 4000): val is string {
  return typeof val === 'string' && val.trim().length > 0 && val.length <= maxLen;
}

function sanitizeHistory(raw: unknown): ChatTurnMessage[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is ChatTurnMessage =>
        Boolean(item) &&
        (item.role === 'user' || item.role === 'model') &&
        typeof item.text === 'string' &&
        item.text.length <= 8000
    )
    .slice(-10);
}

function sanitizeConfig(raw: unknown): AssistantConfigInput {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const perms = (obj.permissions && typeof obj.permissions === 'object' ? obj.permissions : {}) as Record<
    string,
    unknown
  >;
  const device = (obj.deviceContext && typeof obj.deviceContext === 'object' ? obj.deviceContext : {}) as Record<
    string,
    unknown
  >;
  const memories = Array.isArray(obj.memories)
    ? obj.memories
        .filter(
          (m): m is {key: string; value: string; category: string} =>
            Boolean(m) && typeof m.key === 'string' && typeof m.value === 'string'
        )
        .slice(0, 40)
    : [];

  return {
    assistantName: typeof obj.assistantName === 'string' ? obj.assistantName.slice(0, 40) : 'EV-SPIDY',
    personality: typeof obj.personality === 'string' ? obj.personality.slice(0, 32) : 'tactical',
    userPreferredName: typeof obj.userPreferredName === 'string' ? obj.userPreferredName.slice(0, 40) : '',
    memories,
    memoryEnabled: obj.memoryEnabled !== false,
    permissions: {
      microphone: Boolean(perms.microphone),
      contacts: Boolean(perms.contacts),
      notifications: Boolean(perms.notifications),
    },
    deviceContext: {
      batteryLevel: typeof device.batteryLevel === 'number' ? device.batteryLevel : null,
      batteryCharging: typeof device.batteryCharging === 'boolean' ? device.batteryCharging : null,
      localTime: typeof device.localTime === 'string' ? device.localTime.slice(0, 64) : new Date().toLocaleString(),
      platform: typeof device.platform === 'string' ? device.platform.slice(0, 64) : 'Web/Android',
      activeTasksCount: typeof device.activeTasksCount === 'number' ? device.activeTasksCount : 0,
      routines: Array.isArray(device.routines)
        ? device.routines.filter((r): r is string => typeof r === 'string').slice(0, 15)
        : [],
    },
  };
}

function sendGeminiError(res: Response, err: unknown): void {
  if (err instanceof GeminiApiError) {
    res.status(err.status).json({
      error: err.message,
      code: err.code,
      retryable: err.retryable,
      quotaExhausted: err.quotaExhausted,
      retryAfterSeconds: err.retryAfterSeconds,
    });
    return;
  }

  const msg = err instanceof Error ? err.message : 'Unexpected assistant error';
  res.status(500).json({
    error: msg,
    code: 'INTERNAL_ERROR',
    retryable: false,
    quotaExhausted: false,
    retryAfterSeconds: 0,
  });
}

app.get('/api/health', (_req: Request, res: Response) => {
  const rawKey = process.env.GEMINI_API_KEY;
  const geminiConfigured = Boolean(rawKey && rawKey !== 'MY_GEMINI_API_KEY' && rawKey.trim().length > 10);
  res.json({
    status: 'ok',
    assistant: 'EV-SPIDY',
    geminiConfigured,
    defaultModel: DEFAULT_MODEL,
    supportedModels: SUPPORTED_MODELS,
  });
});

app.post('/api/assistant/chat', async (req: Request, res: Response) => {
  try {
    const {message, history, config, deepReasoning, model, autoFallbackModel} = req.body ?? {};
    if (!isNonEmptyString(message)) {
      res.status(400).json({error: 'Message must be a non-empty string under 4000 characters.'});
      return;
    }

    const result = await runAssistantTurn({
      message: message.trim(),
      history: sanitizeHistory(history),
      config: sanitizeConfig(config),
      deepReasoning: Boolean(deepReasoning),
      model: typeof model === 'string' ? model : undefined,
      autoFallbackModel: autoFallbackModel !== false,
    });

    res.json(result);
  } catch (err) {
    sendGeminiError(res, err);
  }
});

app.post('/api/assistant/tool-result', async (req: Request, res: Response) => {
  try {
    const {userMessage, history, modelContent, toolResults, config, model, autoFallbackModel} = req.body ?? {};
    if (!isNonEmptyString(userMessage) || !modelContent || !Array.isArray(toolResults)) {
      res.status(400).json({error: 'Invalid tool result continuation payload.'});
      return;
    }

    const safeResults = toolResults
      .filter(
        (tr): tr is {id: string; name: string; result: Record<string, unknown>} =>
          Boolean(tr) && typeof tr.id === 'string' && typeof tr.name === 'string' && typeof tr.result === 'object'
      )
      .slice(0, 12);

    const result = await continueAfterToolResults({
      userMessage: userMessage.trim(),
      history: sanitizeHistory(history),
      modelContent,
      toolResults: safeResults,
      config: sanitizeConfig(config),
      model: typeof model === 'string' ? model : undefined,
      autoFallbackModel: autoFallbackModel !== false,
    });

    res.json(result);
  } catch (err) {
    sendGeminiError(res, err);
  }
});

app.post('/api/assistant/search', async (req: Request, res: Response) => {
  try {
    const {query, model, autoFallbackModel} = req.body ?? {};
    if (!isNonEmptyString(query, 500)) {
      res.status(400).json({error: 'Search query must be a non-empty string.'});
      return;
    }
    const result = await runGroundedSearch(
      query.trim(),
      typeof model === 'string' ? model : undefined,
      autoFallbackModel !== false
    );
    res.json(result);
  } catch (err) {
    sendGeminiError(res, err);
  }
});

async function startServer() {
  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EV-SPIDY server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start EV-SPIDY server:', err);
  process.exit(1);
});
