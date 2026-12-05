import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import dns from 'node:dns';
import { mentalLessons } from '../data/mental-lessons.js';

// Запускать через PowerShell на хосте: из песочницы сеть к Yandex часто недоступна.
dns.setDefaultResultOrder('ipv4first');

// Подхватываем school-next/.env, как генератор рисования.
(() => {
  try {
    const envPath = new URL('../.env', import.meta.url);
    const raw = fsSync.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m || line.trim().startsWith('#')) continue;
      const key = m[1];
      const val = m[2].replace(/^["']|["']$/g, '');
      if (process.env[key] === undefined) process.env[key] = val;
    }
  } catch {
    // .env нет — значит переменные передают вручную.
  }
})();

const outRoot = path.join(process.cwd(), 'public', 'audio', 'mental');

function usage() {
  console.log(`Генерация озвучки уроков ментальной арифметики через Yandex SpeechKit.

Пример:
  node scripts/generate-mental-audio.mjs --slug ma-m0-d00-cifry-1-3

По умолчанию голос: marina, emotion: good, speed: 0.95.

Опции:
  --slug <slug>       сгенерировать один урок или список через запятую
  --clip <файл>       озвучить выбранные файлы, например intro.mp3,step-1.mp3
  --from-day <день>   сгенерировать уроки, начиная с указанного дня
  --jobs <число>      число одновременных запросов (по умолчанию 4)
  --force             перезаписать существующие mp3
  --prune             убрать лишние step-N.mp3 у выбранных уроков после генерации
  --dry-run           только показать, что будет сгенерировано

Пути файлов:
  public/audio/mental/{slug}/intro.mp3
  public/audio/mental/{slug}/step-1.mp3
  public/audio/mental/{slug}/parent.mp3`);
}

function arg(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : null;
}

const slugArg = arg('--slug');
const slugList = slugArg ? slugArg.split(',').map((s) => s.trim()).filter(Boolean) : [];
const clipArg = arg('--clip');
const clips = new Set(clipArg ? clipArg.split(',').map((value) => value.trim()) : []);
const fromDay = Number(arg('--from-day') ?? 0);
const jobs = Number(arg('--jobs') ?? 4);
const force = process.argv.includes('--force');
const dryRun = process.argv.includes('--dry-run');
const prune = process.argv.includes('--prune');

if (process.argv.includes('--help')) {
  usage();
  process.exit(0);
}

if (!Number.isInteger(fromDay) || fromDay < 0 || !Number.isInteger(jobs) || jobs < 1 || jobs > 8) {
  throw new Error('Укажите неотрицательный день и от 1 до 8 запросов (--jobs).');
}
if (process.argv.includes('--clip') && (!clips.size || [...clips].some((name) => !/^(?:intro|parent|step-[1-9]\d*)\.mp3$/.test(name)))) {
  throw new Error('Укажите имена файлов, например --clip intro.mp3,step-1.mp3.');
}

function voiceText(text) {
  const normalized = String(text || '')
    .replace(/^Шаг (\d+) — /, 'Шаг $1. ')
    .replace(/\s+/g, ' ')
    .trim();

  return normalized.replace(/^(Шаг \d+\. )([а-яё])/, (_, prefix, letter) => prefix + letter.toUpperCase());
}

function lessonItems(lesson) {
  const items = [];
  if (lesson.intro) items.push({ name: 'intro.mp3', text: voiceText(lesson.intro) });
  for (const [i, step] of (lesson.steps ?? []).entries()) {
    const text = step.say ?? step.text;
    if (text) items.push({ name: `step-${i + 1}.mp3`, text: voiceText(text) });
  }
  if (lesson.parentNote) items.push({ name: 'parent.mp3', text: voiceText(lesson.parentNote) });
  return items;
}

async function exists(file) {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

async function synthesizeYandex(text) {
  const apiKey = process.env.YANDEX_API_KEY;
  const folderId = process.env.YANDEX_FOLDER_ID;
  if (!apiKey || !folderId) throw new Error('Нужны YANDEX_API_KEY и YANDEX_FOLDER_ID');

  const body = new URLSearchParams({
    text,
    lang: process.env.YANDEX_TTS_LANG || 'ru-RU',
    voice: process.env.YANDEX_TTS_VOICE || 'marina',
    speed: process.env.YANDEX_TTS_SPEED || '0.95',
    emotion: process.env.YANDEX_TTS_EMOTION || 'good',
    folderId,
    format: 'mp3',
  });

  const maxAttempts = 6;
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch('https://tts.api.cloud.yandex.net/speech/v1/tts:synthesize', {
        method: 'POST',
        headers: { Authorization: `Api-Key ${apiKey}` },
        body,
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) {
        if ([429, 500, 502, 503, 504].includes(res.status)) throw new Error(`Временная ошибка SpeechKit: ${res.status}`);
        throw new Error(`Yandex TTS ${res.status}: ${await res.text()}`);
      }
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      if (String(err.message).startsWith('Yandex TTS')) throw err;
      lastErr = err;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 800 * attempt));
      }
    }
  }
  throw lastErr;
}

const lessons = mentalLessons.filter((lesson) => lesson.day >= fromDay && (!slugList.length || slugList.includes(lesson.slug)));
if (!lessons.length) throw new Error(slugList.length ? `Уроки не найдены: ${slugList.join(', ')}` : 'Нет уроков для генерации');

let skipped = 0;
const phrases = new Map();
for (const lesson of lessons) {
  const dir = path.join(outRoot, lesson.slug);
  if (!dryRun) await fs.mkdir(dir, { recursive: true });

  for (const item of lessonItems(lesson)) {
    if (clips.size && !clips.has(item.name)) continue;
    const file = path.join(dir, item.name);
    if (!force && await exists(file)) {
      skipped += 1;
      continue;
    }

    if (dryRun) console.log(`dry ${lesson.slug}/${item.name}: ${item.text}`);
    if (!phrases.has(item.text)) phrases.set(item.text, []);
    phrases.get(item.text).push(file);
  }
}

let made = 0;
const queue = phrases.entries();
if (dryRun) {
  made = [...phrases.values()].reduce((total, files) => total + files.length, 0);
} else {
  await Promise.all(Array.from({ length: jobs }, async () => {
    for (const [phrase, files] of queue) {
      const audio = await synthesizeYandex(phrase);
      if (!audio.length) throw new Error('SpeechKit вернул пустой файл');
      await Promise.all(files.map((file) => fs.writeFile(file, audio)));
      made += files.length;
    }
  }));
}

let pruned = 0;
if (prune && !dryRun) {
  for (const lesson of lessons) {
    const dir = path.join(outRoot, lesson.slug);
    const expected = new Set(lessonItems(lesson).map(({ name }) => name));
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      if (!entry.isFile() || !/^step-\d+\.mp3$/.test(entry.name) || expected.has(entry.name)) continue;
      await fs.unlink(path.join(dir, entry.name));
      pruned += 1;
    }
  }
}

console.log(`Готово. Создано: ${made}, пропущено: ${skipped}, удалено лишних: ${pruned}. Провайдер: Yandex SpeechKit, голос: ${process.env.YANDEX_TTS_VOICE || 'marina'}.`);
