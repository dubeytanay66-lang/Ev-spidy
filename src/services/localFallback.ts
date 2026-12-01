import {ToolExecutionRecord} from '../types/assistant';

export interface LocalFallbackResult {
  handled: boolean;
  reply?: string;
  isError?: boolean;
  tools?: ToolExecutionRecord[];
  alarmToCreate?: {
    type: 'alarm' | 'timer';
    label: string;
    time?: string;
    durationSeconds?: number;
  };
  deviceAction?:
    | {kind: 'flashlight'; state: 'on' | 'off' | 'toggle'}
    | {kind: 'battery'}
    | {kind: 'music'; action: 'play' | 'pause' | 'next' | 'previous'}
    | {kind: 'open_app'; appName: string};
}

/**
 * Safe recursive-descent arithmetic evaluator (supports +, -, *, /, %, ^, parentheses).
 * Never uses eval() or Function().
 */
function safeEvaluateMath(expr: string): number | null {
  const cleaned = expr.replace(/\s+/g, '');
  if (!cleaned || !/^[0-9+\-*/().%^]+$/.test(cleaned)) return null;

  let pos = 0;

  function peek(): string {
    return cleaned[pos] || '';
  }

  function consume(): string {
    return cleaned[pos++] || '';
  }

  function parseExpression(): number {
    let val = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      val = op === '+' ? val + right : val - right;
    }
    return val;
  }

  function parseTerm(): number {
    let val = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const right = parsePower();
      if (op === '*') val *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('Division by zero');
        val /= right;
      } else {
        if (right === 0) throw new Error('Modulo by zero');
        val %= right;
      }
    }
    return val;
  }

  function parsePower(): number {
    const base = parseFactor();
    if (peek() === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseFactor(): number {
    if (peek() === '+') {
      consume();
      return parseFactor();
    }
    if (peek() === '-') {
      consume();
      return -parseFactor();
    }
    if (peek() === '(') {
      consume();
      const inner = parseExpression();
      if (peek() !== ')') throw new Error('Mismatched parenthesis');
      consume();
      return inner;
    }
    const start = pos;
    let dotCount = 0;
    while (/[0-9.]/.test(peek())) {
      if (peek() === '.') dotCount++;
      if (dotCount > 1) throw new Error('Invalid decimal');
      consume();
    }
    if (pos === start) throw new Error('Unexpected token');
    return Number(cleaned.slice(start, pos));
  }

  try {
    const result = parseExpression();
    if (pos !== cleaned.length || !Number.isFinite(result)) return null;
    return Number.isInteger(result) ? result : Number(result.toFixed(6));
  } catch {
    return null;
  }
}

function tryParseMathQuery(input: string): string | null {
  const lower = input.toLowerCase().trim();

  // Percentage pattern: "15% of 2400" or "20 percent of 500"
  const pctMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s*(?:of|ka)\s*(\d+(?:\.\d+)?)/i);
  if (pctMatch) {
    const pct = Number(pctMatch[1]);
    const base = Number(pctMatch[2]);
    const ans = Number(((pct / 100) * base).toFixed(6));
    return `${pct}% of ${base} = ${ans}`;
  }

  // Strip natural wrappers around pure math expressions
  const stripped = lower
    .replace(/^(?:calculate|compute|solve|what is|whats|what's|kitna hota hai|batao)\s+/i, '')
    .replace(/\s+(?:kitna hota hai|equals|hota hai)\??$/i, '')
    .replace(/[?=]+$/g, '')
    .replace(/\bx\b/g, '*')
    .trim();

  // Only treat as math if it contains at least one operator and only math characters
  if (/[+\-*/%^]/.test(stripped) && /^[0-9+\-*/().%^\s]+$/.test(stripped)) {
    const res = safeEvaluateMath(stripped);
    if (res !== null) {
      return `${stripped} = ${res}`;
    }
  }
  return null;
}

export function tryLocalFallback(rawInput: string): LocalFallbackResult {
  const input = rawInput.trim();
  const lower = input.toLowerCase();

  if (!input) return {handled: false};

  // 1. Current Time
  const asksTime =
    /^(?:what(?:'s| is)? the time|current time|time kya hua|kitne baje|abhi kya time|tell me the time)\??$/i.test(
      lower
    ) ||
    (/\b(time|baje)\b/.test(lower) &&
      /\b(what|current|now|kya|kitne|tell|abhi|batao)\b/.test(lower) &&
      !/\b(timer|alarm|reminder|weather|flight|schedule|meeting)\b/.test(lower));

  if (asksTime) {
    const now = new Date();
    const formatted = now.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    return {
      handled: true,
      reply: `It is currently ${formatted}. (Handled locally)`,
    };
  }

  // 2. Current Date / Day
  const asksDate =
    /^(?:what(?:'s| is)? (?:the )?(?:date|day)(?: today)?|today'?s date|aaj (?:ki )?(?:date|tarikh|din) kya hai)\??$/i.test(
      lower
    ) ||
    (/\b(date|tarikh|day today)\b/.test(lower) &&
      /\b(what|today|aaj|kya|tell|batao)\b/.test(lower) &&
      !/\b(reminder|task|meeting|update|release)\b/.test(lower));

  if (asksDate) {
    const now = new Date();
    const formatted = now.toLocaleDateString([], {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    return {
      handled: true,
      reply: `Today is ${formatted}. (Handled locally)`,
    };
  }

  // 3. Countdown Timer
  const timerMatch = lower.match(
    /(?:set|start|create|lagao)?\s*(?:a\s+)?timer\s*(?:for|of|ka)?\s*(\d+)\s*(sec|secs|second|seconds|min|mins|minute|minutes|hr|hrs|hour|hours)/i
  ) || lower.match(
    /(\d+)\s*(sec|secs|second|seconds|min|mins|minute|minutes|hr|hrs|hour|hours)\s*(?:ka\s+)?timer/i
  );

  if (timerMatch) {
    const amount = Number(timerMatch[1]);
    const unit = timerMatch[2].toLowerCase();
    if (Number.isFinite(amount) && amount > 0 && amount <= 86400) {
      let durationSeconds = amount;
      if (unit.startsWith('min')) durationSeconds = amount * 60;
      else if (unit.startsWith('h')) durationSeconds = amount * 3600;

      const label = `${amount} ${unit.startsWith('min') ? 'min' : unit.startsWith('h') ? 'hr' : 'sec'} timer`;
      return {
        handled: true,
        alarmToCreate: {
          type: 'timer',
          label,
          durationSeconds,
        },
        reply: `Started a ${label} locally.`,
        tools: [
          {
            id: `local_timer_${Date.now()}`,
            name: 'set_alarm',
            status: 'executed',
            summary: `Started local countdown timer (${label})`,
          },
        ],
      };
    }
  }

  // 4. Clock Alarm (e.g. "set alarm for 07:30" or "alarm 6:15 am")
  const alarmMatch = lower.match(
    /(?:set|create)?\s*(?:an?\s+)?alarm\s*(?:for|at|ka)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i
  );
  if (alarmMatch) {
    let hour = Number(alarmMatch[1]);
    const minute = alarmMatch[2] ? Number(alarmMatch[2]) : 0;
    const meridiem = alarmMatch[3]?.toLowerCase();
    if (meridiem === 'pm' && hour < 12) hour += 12;
    if (meridiem === 'am' && hour === 12) hour = 0;

    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      const hhmm = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
      return {
        handled: true,
        alarmToCreate: {
          type: 'alarm',
          label: `Alarm (${hhmm})`,
          time: hhmm,
        },
        reply: `Alarm set locally for ${hhmm}.`,
        tools: [
          {
            id: `local_alarm_${Date.now()}`,
            name: 'set_alarm',
            status: 'executed',
            summary: `Set local alarm for ${hhmm}`,
          },
        ],
      };
    }
  }

  // 5. Simple Calculations
  const mathAnswer = tryParseMathQuery(input);
  if (mathAnswer !== null) {
    return {
      handled: true,
      reply: `${mathAnswer} (Calculated locally)`,
    };
  }

  // 6. Direct Hardware / Quick Local Actions (never need an LLM round-trip)
  if (/^(?:turn\s+)?(?:on\s+)?flashlight(?:\s+on)?$/i.test(lower) || /^torch\s+on$/i.test(lower)) {
    return {handled: true, deviceAction: {kind: 'flashlight', state: 'on'}};
  }
  if (/^(?:turn\s+)?(?:off\s+)?flashlight(?:\s+off)?$/i.test(lower) || /^torch\s+off$/i.test(lower)) {
    return {handled: true, deviceAction: {kind: 'flashlight', state: 'off'}};
  }
  if (/^(?:check\s+)?battery(?:\s+status)?$/i.test(lower) || /^battery\s+kitni\s+hai\??$/i.test(lower)) {
    return {handled: true, deviceAction: {kind: 'battery'}};
  }
  if (/^(?:play|start)\s+music$/i.test(lower)) {
    return {handled: true, deviceAction: {kind: 'music', action: 'play'}};
  }
  if (/^(?:pause|stop)\s+music$/i.test(lower)) {
    return {handled: true, deviceAction: {kind: 'music', action: 'pause'}};
  }
  const openAppMatch = lower.match(/^open\s+(youtube|chrome|whatsapp|settings|maps|gmail|spotify|calendar)$/i);
  if (openAppMatch) {
    return {handled: true, deviceAction: {kind: 'open_app', appName: openAppMatch[1]}};
  }

  return {handled: false};
}
