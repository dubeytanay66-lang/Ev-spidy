import React, {useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  Check,
  ExternalLink,
  Loader2,
  MessageSquare,
  Mic,
  Phone,
  Send,
  ShieldAlert,
  Volume2,
  X,
} from 'lucide-react';
import {
  AccentTheme,
  AssistantStatus,
  ChatMessage,
  GeminiModelId,
  PendingConfirmation,
} from '../types/assistant';

interface ChatPanelProps {
  assistantName: string;
  messages: ChatMessage[];
  status: AssistantStatus;
  accentTheme: AccentTheme;
  selectedModel: GeminiModelId;
  cooldownSeconds: number;
  pendingConfirmation: PendingConfirmation | null;
  onSelectModel: (model: GeminiModelId) => void;
  onSendMessage: (text: string) => void;
  onStartVoice: () => void;
  onSpeakMessage: (text: string) => void;
  onConfirmAction: (pending: PendingConfirmation, editedMessage?: string) => void;
  onCancelAction: (pending: PendingConfirmation) => void;
}

const ACCENT_BTN: Record<AccentTheme, string> = {
  red: 'bg-red-600 hover:bg-red-500',
  blue: 'bg-blue-600 hover:bg-blue-500',
  purple: 'bg-violet-600 hover:bg-violet-500',
};

const QUICK_PROMPTS = [
  'Aaj ka weather aur top news batao',
  'Set a 5 minute timer for coffee',
  'Calculate 18% of 4500',
  'Call Mom',
];

export const ChatPanel: React.FC<ChatPanelProps> = ({
  assistantName,
  messages,
  status,
  accentTheme,
  selectedModel,
  cooldownSeconds,
  pendingConfirmation,
  onSelectModel,
  onSendMessage,
  onStartVoice,
  onSpeakMessage,
  onConfirmAction,
  onCancelAction,
}) => {
  const [input, setInput] = useState('');
  const [draftMsg, setDraftMsg] = useState('');
  const [thinkingElapsed, setThinkingElapsed] = useState(0);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (pendingConfirmation?.message !== undefined) {
      setDraftMsg(pendingConfirmation.message);
    }
  }, [pendingConfirmation]);

  useEffect(() => {
    if (status !== 'thinking') {
      setThinkingElapsed(0);
      return;
    }
    const timer = window.setInterval(() => {
      setThinkingElapsed((sec) => sec + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, pendingConfirmation, status]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || status === 'thinking') return;
    setInput('');
    onSendMessage(trimmed);
  };

  return (
    <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#101015] flex flex-col h-[520px] lg:h-[580px] overflow-hidden">
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800/80 flex items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Conversation & Command Stream
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Natural reasoning · Multi-step automation · Local offline fallback
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <label className="sr-only" htmlFor="chat-model-select">
            Gemini model
          </label>
          <select
            id="chat-model-select"
            value={selectedModel}
            onChange={(e) => onSelectModel(e.target.value as GeminiModelId)}
            className="min-h-[36px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#16161E] px-2.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-red-500/40"
          >
            <option value="gemini-4-hydrogen">Gemini 4 Hydrogen</option>
            <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash Lite</option>
          </select>

          <span className="text-xs font-mono-tabular text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
            {messages.length} turns
          </span>
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto py-8">
            <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              {assistantName} is ready
            </h3>
            <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Ask questions in English, Hindi, or Hinglish, automate phone actions, set timers locally, or search live information.
            </p>
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2 w-full">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSendMessage(prompt)}
                  className="text-left rounded-xl border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 text-xs text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition min-h-[44px]"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    isUser
                      ? `${ACCENT_BTN[accentTheme]} text-white`
                      : msg.isQuotaError
                      ? 'bg-amber-500/10 border border-amber-500/35 text-amber-800 dark:text-amber-200'
                      : msg.isError
                      ? 'bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300'
                      : 'bg-zinc-100 dark:bg-[#17171F] text-zinc-900 dark:text-zinc-100 border border-zinc-200/80 dark:border-zinc-800'
                  }`}
                >
                  {msg.text}

                  {msg.isQuotaError && (
                    <div className="mt-3 pt-2.5 border-t border-amber-500/25 flex flex-wrap gap-2">
                      {selectedModel !== 'gemini-3.1-flash-lite' && (
                        <button
                          type="button"
                          onClick={() => onSelectModel('gemini-3.1-flash-lite')}
                          className="min-h-[36px] px-3 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-medium transition"
                        >
                          Switch to Flash Lite
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onSendMessage('What is the time right now?')}
                        className="min-h-[36px] px-3 rounded-lg border border-amber-500/40 text-xs font-medium hover:bg-amber-500/15 transition"
                      >
                        Test Local Time
                      </button>
                      <button
                        type="button"
                        onClick={() => onSendMessage('Set a timer for 2 minutes')}
                        className="min-h-[36px] px-3 rounded-lg border border-amber-500/40 text-xs font-medium hover:bg-amber-500/15 transition"
                      >
                        Start Local Timer
                      </button>
                    </div>
                  )}

                  {/* Tool execution summary */}
                  {msg.tools && msg.tools.length > 0 && (
                    <div className="mt-2.5 pt-2.5 border-t border-zinc-300/60 dark:border-zinc-700/70 space-y-1.5">
                      {msg.tools.map((t) => (
                        <div
                          key={t.id}
                          className="text-xs flex items-start gap-2 text-zinc-600 dark:text-zinc-300"
                        >
                          <span className="font-mono-tabular font-medium shrink-0">
                            {t.name}:
                          </span>
                          <span>{t.summary}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Search Grounding Sources */}
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-2.5 pt-2.5 border-t border-zinc-300/60 dark:border-zinc-700/70 space-y-1">
                      <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        Verified web sources
                      </p>
                      <div className="flex flex-col gap-1">
                        {msg.sources.slice(0, 4).map((src) => (
                          <a
                            key={src.uri}
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400 hover:underline truncate"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            <span className="truncate">{src.title}</span>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-1 px-1 flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-500 font-mono-tabular">
                  <span>{isUser ? 'You' : assistantName}</span>
                  {msg.modelUsed && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{msg.modelUsed}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{msg.timestamp}</span>
                  {!isUser && !msg.isError && (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => onSpeakMessage(msg.text)}
                        className="inline-flex items-center gap-1 hover:text-zinc-800 dark:hover:text-zinc-200 transition"
                      >
                        <Volume2 className="w-3 h-3" />
                        Speak
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}

        {status === 'thinking' && (
          <div className="flex items-start">
            <div className="rounded-2xl bg-zinc-100 dark:bg-[#17171F] border border-zinc-200 dark:border-zinc-800 px-4 py-3 text-xs text-zinc-600 dark:text-zinc-300 inline-flex items-center gap-2.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-red-500 shrink-0" />
              <span>
                Waiting for Gemini ({selectedModel})…
                {thinkingElapsed >= 3 && (
                  <span className="ml-1.5 font-mono-tabular text-zinc-500">
                    {thinkingElapsed}s {thinkingElapsed >= 4 ? '· retrying if rate-limited' : ''}
                  </span>
                )}
              </span>
            </div>
          </div>
        )}

        {/* Sensitive Action Confirmation Card (Calls / Messages) */}
        {pendingConfirmation && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-semibold text-sm">
                {pendingConfirmation.toolName === 'make_call' ? (
                  <Phone className="w-4 h-4" />
                ) : (
                  <MessageSquare className="w-4 h-4" />
                )}
                <span>{pendingConfirmation.title}</span>
              </div>
              <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            </div>

            <div className="text-xs text-zinc-700 dark:text-zinc-300 space-y-1">
              <p>
                Recipient: <strong>{pendingConfirmation.contactName}</strong>{' '}
                {pendingConfirmation.phoneNumber ? `(${pendingConfirmation.phoneNumber})` : ''}
              </p>
              {pendingConfirmation.toolName === 'send_message' && (
                <div className="mt-2">
                  <label className="block text-[11px] text-zinc-500 dark:text-zinc-400 mb-1">
                    Review & edit message before sending via{' '}
                    {pendingConfirmation.platform === 'whatsapp' ? 'WhatsApp' : 'SMS'}:
                  </label>
                  <textarea
                    rows={2}
                    value={draftMsg}
                    onChange={(e) => setDraftMsg(e.target.value)}
                    className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0B0F] px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-red-500/50"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onConfirmAction(pendingConfirmation, draftMsg)}
                className={`min-h-[44px] flex-1 rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition ${ACCENT_BTN[accentTheme]}`}
              >
                <Check className="w-3.5 h-3.5" />
                {pendingConfirmation.toolName === 'make_call' ? 'Authorize & Open Dialer' : 'Confirm & Open App'}
              </button>
              <button
                type="button"
                onClick={() => onCancelAction(pendingConfirmation)}
                className="min-h-[44px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 flex items-center justify-center gap-1.5"
              >
                <X className="w-3.5 h-3.5" />
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Rate-Limit Cooldown Banner */}
      {cooldownSeconds > 0 && (
        <div className="px-4 py-2 border-t border-amber-500/30 bg-amber-500/10 flex items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-200">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              Gemini rate limit cooldown (<span className="font-mono-tabular font-semibold">{cooldownSeconds}s</span>) · Local timers, time, date & math still work immediately
            </span>
          </div>
          {selectedModel !== 'gemini-3.1-flash-lite' && (
            <button
              type="button"
              onClick={() => onSelectModel('gemini-3.1-flash-lite')}
              className="text-[11px] font-semibold underline whitespace-nowrap shrink-0"
            >
              Use Flash Lite
            </button>
          )}
        </div>
      )}

      {/* Input Dock */}
      <form
        onSubmit={handleSubmit}
        className="p-3.5 border-t border-zinc-200 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#0B0B0F] flex items-center gap-2"
      >
        <button
          type="button"
          onClick={onStartVoice}
          disabled={status === 'thinking'}
          aria-label="Speak voice command"
          className="min-h-[44px] min-w-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141B] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center transition shrink-0 disabled:opacity-50"
        >
          <Mic className="w-4 h-4" />
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={status === 'thinking'}
          placeholder={
            status === 'thinking'
              ? 'Waiting for Gemini response…'
              : `Ask ${assistantName} in English, Hindi, or Hinglish…`
          }
          className="flex-1 min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14141B] px-3.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-red-500/40 disabled:opacity-60"
        />

        <button
          type="submit"
          disabled={!input.trim() || status === 'thinking'}
          className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition shrink-0 ${
            !input.trim() || status === 'thinking'
              ? 'bg-zinc-400 dark:bg-zinc-800 cursor-not-allowed opacity-60'
              : ACCENT_BTN[accentTheme]
          }`}
        >
          {status === 'thinking' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Send className="w-3.5 h-3.5" />
          )}
          <span className="hidden sm:inline">{status === 'thinking' ? 'Thinking' : 'Send'}</span>
        </button>
      </form>
    </section>
  );
};
