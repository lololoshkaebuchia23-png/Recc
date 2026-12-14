import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type FeedbackCategory = 'bug' | 'balance' | 'idea' | 'other';

export interface FeedbackEntry {
  id: string;
  category: FeedbackCategory;
  author: string;
  message: string;
  chapter: number | null;
  createdAt: string;
}

export interface FeedbackInput {
  category?: unknown;
  author?: unknown;
  message?: unknown;
  chapter?: unknown;
}

export type FeedbackValidationResult =
  | {
      ok: true;
      category: FeedbackCategory;
      author: string;
      message: string;
      chapter: number | null;
    }
  | {
      ok: false;
      error: string;
    };

const VALID_CATEGORIES: ReadonlySet<string> = new Set<FeedbackCategory>([
  'bug',
  'balance',
  'idea',
  'other',
]);

const MAX_STORED_ENTRIES = 120;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 5;

function stripControlChars(raw: string, allowNewlines: boolean): string {
  const pattern = allowNewlines
    ? /[\u0000-\u0009\u000B-\u001F\u007F]/g
    : /[\u0000-\u001F\u007F]/g;
  return raw.replace(pattern, '');
}

export function validateFeedbackInput(input: FeedbackInput): FeedbackValidationResult {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Некорректный формат данных.' };
  }

  const rawCategory = typeof input.category === 'string' ? input.category.trim().toLowerCase() : 'other';
  if (!VALID_CATEGORIES.has(rawCategory)) {
    return { ok: false, error: 'Неизвестная категория сообщения.' };
  }
  const category = rawCategory as FeedbackCategory;

  const rawAuthor = typeof input.author === 'string' ? input.author : '';
  const cleanAuthor = stripControlChars(rawAuthor, false).replace(/\s+/g, ' ').trim();
  if (cleanAuthor.length > 40) {
    return { ok: false, error: 'Имя не должно превышать 40 символов.' };
  }
  const author = cleanAuthor || 'Игрок';

  if (typeof input.message !== 'string') {
    return { ok: false, error: 'Введите текст сообщения.' };
  }
  const cleanMessage = stripControlChars(input.message, true)
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (cleanMessage.length < 5) {
    return { ok: false, error: 'Сообщение слишком короткое (минимум 5 символов).' };
  }
  if (cleanMessage.length > 1000) {
    return { ok: false, error: 'Сообщение слишком длинное (максимум 1000 символов).' };
  }

  let chapter: number | null = null;
  if (input.chapter !== undefined && input.chapter !== null && input.chapter !== '') {
    const num = Number(input.chapter);
    if (!Number.isInteger(num) || num < 1 || num > 4) {
      return { ok: false, error: 'Номер ночи должен быть от 1 до 4.' };
    }
    chapter = num;
  }

  return {
    ok: true,
    category,
    author,
    message: cleanMessage,
    chapter,
  };
}

export class FeedbackStore {
  private readonly filePath: string | null;
  private entries: FeedbackEntry[] = [];
  private readonly rateHits = new Map<string, number[]>();

  constructor(storageDir?: string) {
    if (storageDir) {
      const resolvedBase = path.resolve(storageDir);
      const resolvedFile = path.resolve(resolvedBase, 'feedback.json');
      if (!resolvedFile.startsWith(resolvedBase + path.sep)) {
        throw new Error('Invalid feedback storage path');
      }
      this.filePath = resolvedFile;
      this.loadFromDisk();
    } else {
      this.filePath = null;
    }
  }

  private loadFromDisk(): void {
    if (!this.filePath) return;
    try {
      if (!fs.existsSync(this.filePath)) return;
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      const sanitized: FeedbackEntry[] = [];
      for (const item of parsed) {
        if (
          item &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.category === 'string' &&
          VALID_CATEGORIES.has(item.category) &&
          typeof item.author === 'string' &&
          typeof item.message === 'string' &&
          typeof item.createdAt === 'string'
        ) {
          sanitized.push({
            id: item.id.slice(0, 64),
            category: item.category as FeedbackCategory,
            author: item.author.slice(0, 40),
            message: item.message.slice(0, 1000),
            chapter:
              typeof item.chapter === 'number' && Number.isInteger(item.chapter)
                ? item.chapter
                : null,
            createdAt: item.createdAt,
          });
        }
      }
      this.entries = sanitized.slice(0, MAX_STORED_ENTRIES);
    } catch {
      this.entries = [];
    }
  }

  private saveToDisk(): void {
    if (!this.filePath) return;
    try {
      const dir = path.dirname(this.filePath);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.entries, null, 2), 'utf8');
    } catch {
      // Keep in-memory state intact if disk is read-only
    }
  }

  public checkRateLimit(clientKey: string, nowMs: number = Date.now()): boolean {
    const key = clientKey || 'unknown';
    const prev = this.rateHits.get(key) ?? [];
    const recent = prev.filter((ts) => nowMs - ts < RATE_WINDOW_MS);
    if (recent.length >= RATE_MAX_REQUESTS) {
      this.rateHits.set(key, recent);
      return false;
    }
    recent.push(nowMs);
    this.rateHits.set(key, recent);
    return true;
  }

  public submit(
    input: FeedbackInput,
    clientKey: string = 'local',
    nowMs: number = Date.now()
  ): { ok: true; entry: FeedbackEntry } | { ok: false; status: number; error: string } {
    if (!this.checkRateLimit(clientKey, nowMs)) {
      return {
        ok: false,
        status: 429,
        error: 'Слишком много отправок подряд. Подождите минуту и попробуйте снова.',
      };
    }

    const validated = validateFeedbackInput(input);
    if (!validated.ok) {
      return { ok: false, status: 400, error: validated.error };
    }

    const entry: FeedbackEntry = {
      id: crypto.randomUUID(),
      category: validated.category,
      author: validated.author,
      message: validated.message,
      chapter: validated.chapter,
      createdAt: new Date(nowMs).toISOString(),
    };

    this.entries.unshift(entry);
    if (this.entries.length > MAX_STORED_ENTRIES) {
      this.entries.length = MAX_STORED_ENTRIES;
    }
    this.saveToDisk();

    return { ok: true, entry };
  }

  public list(limit: number = 30): FeedbackEntry[] {
    const clamped = Math.max(1, Math.min(MAX_STORED_ENTRIES, Math.floor(limit)));
    return this.entries.slice(0, clamped).map((e) => ({ ...e }));
  }
}
