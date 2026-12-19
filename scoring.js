import { QUESTIONS, TYPES, TYPE_MAP } from './data.js';

export const PRIMARY_WEIGHT = 2;
export const SECONDARY_WEIGHT = 1;
export const SHARE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const EPSILON = 1e-12;

/**
 * 每系用「本次得分 / 该系在整套题中的可达最高分」做公平归一化。
 * 主系在 24 题中各占 8 个 +2 选项，次数相等；辅系次数并不相等，
 * 因此不能直接用裸分相加来比较十二系的相对落点。
 */
export const MAX_POSSIBLE = Object.fromEntries(
  TYPES.map((type) => {
    let max = 0;
    for (const question of QUESTIONS) {
      for (const option of question.options) {
        if (option.primary === type.key) max += PRIMARY_WEIGHT;
        if (option.secondary === type.key) max += SECONDARY_WEIGHT;
      }
    }
    return [type.key, max];
  }),
);

export function createEmptyAnswers() {
  return Array(QUESTIONS.length).fill(null);
}

export function normalizeAnswers(input) {
  const output = createEmptyAnswers();
  if (!Array.isArray(input)) return output;
  for (let i = 0; i < Math.min(input.length, output.length); i += 1) {
    const choice = input[i];
    output[i] = Number.isInteger(choice) && choice >= 0 && choice <= 3 ? choice : null;
  }
  return output;
}

export function isCompleteAnswers(answers) {
  return (
    Array.isArray(answers) &&
    answers.length === QUESTIONS.length &&
    answers.every((choice) => Number.isInteger(choice) && choice >= 0 && choice <= 3)
  );
}

export function completedCount(answers) {
  if (!Array.isArray(answers)) return 0;
  return answers.slice(0, QUESTIONS.length).filter((choice) => Number.isInteger(choice) && choice >= 0 && choice <= 3).length;
}

export function firstUnanswered(answers) {
  const normalized = normalizeAnswers(answers);
  const index = normalized.findIndex((choice) => choice === null);
  return index === -1 ? QUESTIONS.length : index;
}

/** 最大余数法：把浮点份额变成总和恰好为 100 的整数百分比。 */
export function distributePercentages(normalizedShares) {
  const total = normalizedShares.reduce((sum, value) => sum + Math.max(0, value), 0);
  if (!(total > 0)) throw new Error('没有可以分配的结果。');
  const exact = normalizedShares.map((value) => (Math.max(0, value) / total) * 100);
  const floors = exact.map((value) => Math.floor(value));
  let remaining = 100 - floors.reduce((sum, value) => sum + value, 0);
  const order = exact
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  const output = floors.slice();
  let cursor = 0;
  while (remaining > 0 && order.length > 0) {
    output[order[cursor % order.length].index] += 1;
    cursor += 1;
    remaining -= 1;
  }
  return output;
}

/** 传入 24 个 0..3 的选项索引，返回可展示、可测试的完整结果。 */
export function scoreAnswers(answers) {
  if (!isCompleteAnswers(answers)) {
    throw new Error('需要完成全部 24 道题才能生成情感星图。');
  }

  const scores = Object.fromEntries(TYPES.map((type) => [type.key, 0]));
  const primaryHits = Object.fromEntries(TYPES.map((type) => [type.key, 0]));

  answers.forEach((choice, index) => {
    const option = QUESTIONS[index].options[choice];
    scores[option.primary] += PRIMARY_WEIGHT;
    primaryHits[option.primary] += 1;
    scores[option.secondary] += SECONDARY_WEIGHT;
  });

  const normalizedShares = TYPES.map((type) => scores[type.key] / MAX_POSSIBLE[type.key]);
  const percentages = distributePercentages(normalizedShares);

  const rows = TYPES.map((type, index) => ({
    key: type.key,
    index: type.index,
    name: type.name,
    en: type.en,
    color: type.color,
    tint: type.tint,
    glyph: type.glyph,
    short: type.short,
    score: scores[type.key],
    max: MAX_POSSIBLE[type.key],
    normalized: normalizedShares[index],
    percent: percentages[index],
    primaryHits: primaryHits[type.key],
    order: index,
  }));

  rows.sort(
    (a, b) =>
      b.normalized - a.normalized ||
      b.primaryHits - a.primaryHits ||
      a.order - b.order,
  );

  rows.forEach((row, index) => {
    row.rank = index + 1;
  });

  const main = rows[0];
  const secondary = rows[1];
  const topTie = rows.filter((row) => Math.abs(row.normalized - main.normalized) < EPSILON);
  const nearTie = rows.length > 1 && !topTie.includes(rows[1]) && rows[1].percent === main.percent;

  return {
    ranked: rows,
    main,
    secondary,
    topTie: topTie.map((row) => row.key),
    nearTie,
    answers: answers.slice(),
    totalScore: rows.reduce((sum, row) => sum + row.score, 0),
  };
}

/**
 * 把 24 个 0..3 选项压进 48 bit，再编码为恰好 8 位的 URL-safe base64。
 * 不使用个人信息，只记录选项；分享码每次都能还原同一份结果。
 */
export function encodeAnswers(answers) {
  if (!isCompleteAnswers(answers)) throw new Error('分享码需要完整的 24 个作答。');
  let buffer = 0;
  let bits = 0;
  let output = '';
  for (const choice of answers) {
    buffer = (buffer << 2) | choice;
    bits += 2;
    while (bits >= 6) {
      bits -= 6;
      output += SHARE_ALPHABET[(buffer >> bits) & 63];
      buffer &= (1 << bits) - 1;
    }
  }
  if (bits !== 0 || output.length !== 8) throw new Error('分享码编码失败。');
  return output;
}

export function decodeAnswers(code) {
  if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{8}$/.test(code)) return null;
  const answers = [];
  let buffer = 0;
  let bits = 0;
  for (const char of code) {
    const value = SHARE_ALPHABET.indexOf(char);
    if (value < 0) return null;
    buffer = (buffer << 6) | value;
    bits += 6;
    while (bits >= 2) {
      bits -= 2;
      answers.push((buffer >> bits) & 3);
      buffer &= (1 << bits) - 1;
    }
  }
  if (answers.length !== QUESTIONS.length || bits !== 0) return null;
  return answers;
}

export function findType(key) {
  return TYPE_MAP[key] ?? null;
}
