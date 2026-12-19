import test from 'node:test';
import assert from 'node:assert/strict';
import { TYPES, QUESTIONS, CHAPTERS, TYPE_MAP } from '../data.js';
import {
  MAX_POSSIBLE,
  PRIMARY_WEIGHT,
  SECONDARY_WEIGHT,
  completedCount,
  createEmptyAnswers,
  decodeAnswers,
  distributePercentages,
  encodeAnswers,
  firstUnanswered,
  isCompleteAnswers,
  normalizeAnswers,
  scoreAnswers,
} from '../scoring.js';

function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test('data: 12 系文案完整且唯一', () => {
  assert.equal(TYPES.length, 12);
  const keys = new Set();
  const names = new Set();
  for (const type of TYPES) {
    assert.match(type.index, /^\d{2}$/);
    assert.ok(!keys.has(type.key), `duplicate key ${type.key}`);
    assert.ok(!names.has(type.name), `duplicate name ${type.name}`);
    keys.add(type.key);
    names.add(type.name);
    for (const field of ['tagline', 'summary', 'need', 'gift', 'misread', 'blind', 'advice', 'creed', 'accent']) {
      assert.equal(typeof type[field], 'string');
      assert.ok(type[field].length > 8, `${type.key}.${field} too short`);
    }
    assert.equal(type.keywords.length, 3);
    assert.match(type.color, /^#[0-9A-F]{6}$/i);
    assert.match(type.tint, /^#[0-9A-F]{6}$/i);
  }
  assert.equal(TYPE_MAP.gravity.name, '重力系');
  assert.equal(TYPE_MAP.flirt.name, '轻浮系');
});

test('data: 24 题、四章、四个选项，主系严格各出现 8 次', () => {
  assert.equal(QUESTIONS.length, 24);
  assert.equal(CHAPTERS.length, 4);
  assert.deepEqual(CHAPTERS.map((chapter) => chapter.name), ['靠近', '相处', '暗流', '远方']);
  const counts = Object.fromEntries(TYPES.map((type) => [type.key, 0]));
  const promptSeen = new Set();
  QUESTIONS.forEach((question, index) => {
    assert.equal(question.id, index + 1);
    assert.equal(question.options.length, 4);
    assert.deepEqual(question.options.map((option) => option.label), ['A', 'B', 'C', 'D']);
    assert.ok(question.prompt.length >= 8);
    assert.ok(!promptSeen.has(question.prompt), 'prompt duplicated');
    promptSeen.add(question.prompt);
    for (const option of question.options) {
      assert.ok(option.text.length >= 4);
      assert.ok(TYPE_MAP[option.primary]);
      assert.ok(TYPE_MAP[option.secondary]);
      assert.notEqual(option.primary, option.secondary);
      counts[option.primary] += 1;
    }
  });
  for (const type of TYPES) assert.equal(counts[type.key], 8, `${type.key} primary count`);
  for (const chapter of CHAPTERS) assert.equal(chapter.end - chapter.start + 1, 6);
});

test('weighted scoring: 每题 primary +2、secondary +1', () => {
  // 第 1 题 A：gravity(primary) + clear(secondary)；其余全选 B。
  const answers = Array(24).fill(1);
  answers[0] = 0;
  const result = scoreAnswers(answers);
  const before = scoreAnswers(Array(24).fill(1));
  const row = (r, key) => r.ranked.find((item) => item.key === key);
  assert.equal(row(result, 'gravity').score - row(before, 'gravity').score, PRIMARY_WEIGHT);
  assert.equal(row(result, 'clear').score - row(before, 'clear').score, SECONDARY_WEIGHT);
  assert.equal(row(result, 'denpa').score - row(before, 'denpa').score, -PRIMARY_WEIGHT);
  assert.equal(row(result, 'deep').score - row(before, 'deep').score, -SECONDARY_WEIGHT);
  assert.equal(row(result, 'jirai').score, row(before, 'jirai').score);
  assert.equal(PRIMARY_WEIGHT, 2);
  assert.equal(SECONDARY_WEIGHT, 1);
});

test('max possible: 与选项权重和一致', () => {
  for (const type of TYPES) {
    let expected = 0;
    for (const q of QUESTIONS) for (const o of q.options) {
      if (o.primary === type.key) expected += 2;
      if (o.secondary === type.key) expected += 1;
    }
    assert.equal(MAX_POSSIBLE[type.key], expected);
    assert.equal(MAX_POSSIBLE[type.key], 16 + QUESTIONS.flatMap((q) => q.options).filter((o) => o.secondary === type.key).length);
  }
});

test('distribution: 最大余数法恰好加总 100', () => {
  assert.deepEqual(distributePercentages([1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(distributePercentages([0, 0, 1]), [0, 0, 100]);
  assert.equal(distributePercentages([1, 1, 1, 1, 1, 1]).reduce((a, b) => a + b, 0), 100);
  assert.equal(distributePercentages([3, 1, 1, 1, 1, 1, 1, 1]).reduce((a, b) => a + b, 0), 100);
  assert.throws(() => distributePercentages([0, 0]));
});

test('score: 随机作答结果满足不变量，排序与主辅系一致', () => {
  const rand = seeded(20261219);
  for (let round = 0; round < 2000; round += 1) {
    const answers = Array.from({ length: 24 }, () => Math.floor(rand() * 4));
    const result = scoreAnswers(answers);
    assert.equal(result.ranked.length, 12);
    assert.equal(result.ranked.reduce((sum, row) => sum + row.percent, 0), 100);
    const totalNormalized = result.ranked.reduce((sum, row) => sum + row.normalized, 0);
    for (const row of result.ranked) {
      assert.ok(row.percent >= 0 && row.percent <= 100);
      assert.ok(Math.abs(row.percent - (row.normalized / totalNormalized) * 100) < 1);
      assert.equal(row.percent % 1, 0);
    }
    for (let i = 1; i < result.ranked.length; i += 1) {
      const prev = result.ranked[i - 1];
      const curr = result.ranked[i];
      assert.ok(prev.normalized >= curr.normalized);
      if (prev.normalized === curr.normalized) assert.ok(prev.primaryHits >= curr.primaryHits);
    }
    assert.equal(result.main.key, result.ranked[0].key);
    assert.equal(result.secondary.key, result.ranked[1].key);
    assert.ok(result.topTie.includes(result.main.key));
    assert.equal(result.answers.length, 24);
    assert.equal(result.totalScore, answers.reduce((sum, choice, i) => {
      const o = QUESTIONS[i].options[choice];
      return sum + PRIMARY_WEIGHT + SECONDARY_WEIGHT;
    }, 0));
  }
});

test('score: 固定样例的完整排序不受随机影响', () => {
  const answers = Array(24).fill(0);
  const result = scoreAnswers(answers);
  assert.deepEqual(result.ranked.slice(0, 4).map((row) => row.key), ['gravity', 'moon', 'guard', 'depend']);
  assert.equal(result.ranked.reduce((sum, row) => sum + row.percent, 0), 100);
  assert.equal(result.main.percent, 23);
  assert.equal(result.ranked.find((row) => row.key === 'gravity').score, 12);
  assert.equal(result.ranked.find((row) => row.key === 'jirai').score, 0);
  assert.deepEqual(result.topTie, ['gravity']);
});

test('errors: 不完整/非法答案被拒绝', () => {
  assert.throws(() => scoreAnswers(Array(23).fill(0)), /24/);
  assert.throws(() => scoreAnswers(Array(24).fill(null)), /24/);
  assert.throws(() => scoreAnswers(Array(24).fill(4)), /24/);
  assert.throws(() => scoreAnswers(Array(24).fill('0')), /24/);
  assert.deepEqual(createEmptyAnswers(), Array(24).fill(null));
  assert.equal(completedCount([0, 1, null, 3]), 3);
  assert.equal(firstUnanswered([0, 1, null, 3]), 2);
  assert.equal(firstUnanswered(Array(24).fill(0)), 24);
  assert.deepEqual(normalizeAnswers([0, '1', 9, 2, null]), [0, null, null, 2, null, ...Array(19).fill(null)]);
  assert.equal(isCompleteAnswers([0, 1]), false);
});

test('share code: 全部边界值和随机样本无损往返', () => {
  assert.equal(decodeAnswers(encodeAnswers(Array(24).fill(0))).join(''), '0'.repeat(24));
  assert.equal(decodeAnswers(encodeAnswers(Array(24).fill(3))).join(''), '3'.repeat(24));
  for (let offset = 0; offset < 4; offset += 1) {
    const choice = Array.from({ length: 24 }, (_, i) => (i + offset) % 4);
    const code = encodeAnswers(choice);
    assert.equal(code.length, 8);
    assert.match(code, /^[A-Za-z0-9_-]{8}$/);
    assert.deepEqual(decodeAnswers(code), choice);
  }
  const rand = seeded(42);
  for (let round = 0; round < 4000; round += 1) {
    const answers = Array.from({ length: 24 }, () => Math.floor(rand() * 4));
    const code = encodeAnswers(answers);
    assert.equal(code.length, 8);
    assert.deepEqual(decodeAnswers(code), answers);
    assert.equal(encodeAnswers(decodeAnswers(code)), code);
  }
});

test('share code: 非法输入返回 null', () => {
  for (const bad of [null, undefined, '', 'short', '1234567', '123456789', '!!!!!!!!', 'AAAAAAAA!', 'AAAA AAAA']) {
    assert.equal(decodeAnswers(bad), null, String(bad));
  }
  assert.throws(() => encodeAnswers([0, 1]));
});
