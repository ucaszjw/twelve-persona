import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { QUESTIONS } from '../data.js';
import { scoreAnswers, encodeAnswers } from '../scoring.js';

const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4173/').replace(/\/?$/, '/');
const OUT = path.resolve('.shots');
fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log('•', ...a);
const shot = async (page, name, opts = {}) => page.screenshot({ path: path.join(OUT, name), ...opts });

try {
  const res = await fetch(BASE);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
} catch {
  console.error('先运行 npm start，并在另一个终端执行 npm run test:e2e。');
  process.exit(1);
}

const chromePath = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const launchOptions = { headless: true, args: ['--no-sandbox', '--font-render-hinting=none'] };
if (fs.existsSync(chromePath)) launchOptions.executablePath = chromePath;
else launchOptions.channel = 'chrome';
const browser = await chromium.launch(launchOptions);

const errors = { console: [], page: [], bad: [] };
const hook = (page) => {
  page.on('console', (m) => { if (m.type() === 'error') errors.console.push(m.text()); });
  page.on('pageerror', (e) => errors.page.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) errors.bad.push(`${r.status()} ${r.url()}`); });
};

const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin });
const page = await context.newPage();
hook(page);

let r = await page.goto(BASE, { waitUntil: 'networkidle' });
assert.equal(r.status(), 200);
assert.equal(await page.locator('body').getAttribute('data-view'), 'home');
assert.equal(await page.locator('.type-card').count(), 12);
assert.equal(await page.locator('.orbit__node').count(), 12);
assert.equal(await page.locator('.chapter-step').count(), 4);
assert.equal(await page.evaluate(() => document.fonts.check('16px "Noto Serif SC"')), true);
assert.equal(await page.evaluate(() => document.fonts.check('16px "Noto Sans SC"')), true);
await shot(page, 'home-1440-v2.png', { fullPage: true });
log('home OK, 12 type cards, 12 orbit nodes, fonts loaded');

// Every in-page hash link should point at a real element once rendered.
const dangling = await page.evaluate(() => [...document.querySelectorAll('a[href^="#"]')]
  .map((a) => a.getAttribute('href'))
  .filter((href) => href.length > 1 && !document.querySelector(href)));
assert.deepEqual(dangling, []);

// Type dialog from atlas.
await page.locator('.type-card').filter({ hasText: '电波系' }).first().click();
await page.locator('#type-dialog[open]').waitFor();
assert.match(await page.locator('#type-dialog').innerText(), /电波系/);
await shot(page, 'dialog-type-1440.png');
await page.keyboard.press('Escape');
await page.locator('#type-dialog').waitFor({ state: 'hidden' });
// About dialog via method band.
await page.locator('[data-open-dialog="about-dialog"]').first().click();
await page.locator('#about-dialog[open]').waitFor();
assert.match(await page.locator('#about-dialog').innerText(), /来源、方法与边界/);
await page.locator('#about-dialog .modal__close').click();
await page.locator('#about-dialog').waitFor({ state: 'hidden' });
log('dialogs OK');

// Start quiz.
await page.locator('#hero-cta').click();
await page.waitForFunction(() => location.hash === '#quiz');
await page.locator('#question-prompt').waitFor();
const q1 = await page.locator('#question-prompt').textContent();
assert.ok(q1 && q1.length > 5);
assert.equal((await page.locator('#question-no').textContent()).trim(), 'Q01');
assert.equal(await page.locator('.option').count(), 4);
assert.equal(await page.locator('#quiz-next').isDisabled(), true);
log('quiz Q01 OK:', q1);

// Select an answer -> auto-advance.
await page.locator('.option').nth(0).click();
await page.waitForFunction(() => document.querySelector('#question-no')?.textContent.trim() === 'Q02');
assert.equal(await page.locator('.option.is-selected').count(), 0);
// Previous keeps selection.
await page.locator('#quiz-prev').click();
await page.waitForFunction(() => document.querySelector('#question-no')?.textContent.trim() === 'Q01');
assert.equal(await page.locator('.option.is-selected .option__letter').innerText(), 'A');
await page.reload({ waitUntil: 'networkidle' });
await page.locator('#question-prompt').waitFor();
assert.equal((await page.locator('#question-no').textContent()).trim(), 'Q01');
assert.equal(await page.locator('.option.is-selected .option__letter').innerText(), 'A');
log('select / prev / reload persistence OK');

// Chapter jump goes to first question of chapter.
await page.locator('.chapter-step[data-chapter="02"]').click();
await page.waitForFunction(() => document.querySelector('#question-no')?.textContent.trim() === 'Q07');
assert.match(await page.locator('#question-chapter').innerText(), /相处/);
await page.locator('.chapter-step[data-chapter="01"]').click();
await page.waitForFunction(() => document.querySelector('#question-no')?.textContent.trim() === 'Q01');
log('chapter navigation OK');

// Fill remaining questions: cycle 0,1,2,3. Q01 is already 0.
const answers = Array.from({ length: 24 }, (_, i) => i % 4);
const expected = scoreAnswers(answers);
const code = encodeAnswers(answers);
for (let i = 0; i < 24; i += 1) {
  const want = `Q${String(i + 1).padStart(2, '0')}`;
  await page.waitForFunction((w) => document.querySelector('#question-no')?.textContent.trim() === w, want);
  const choice = answers[i];
  assert.equal(await page.locator(`.option[data-option="${choice}"]`).count(), 1);
  await page.locator(`.option[data-option="${choice}"]`).click();
  if (i < 23) {
    const next = `Q${String(i + 2).padStart(2, '0')}`;
    await page.waitForFunction((w) => document.querySelector('#question-no')?.textContent.trim() === w, next);
  } else {
    assert.equal(await page.locator('#quiz-next').isDisabled(), false);
    await page.waitForTimeout(80);
    assert.equal(await page.locator('.option.is-selected').count(), 1);
    await page.locator('#quiz-next').click();
  }
}
await page.waitForFunction(() => location.hash === '#result');
await page.locator('.result-hero__name').waitFor();
assert.equal(await page.evaluate(() => scrollY), 0, 'result route should reset scroll immediately');
const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('twelve-persona:v1')));
assert.deepEqual(stored.answers, answers);
log('completed 24 answers; stored state OK; result showing');

assert.equal((await page.locator('.result-hero__name').innerText()).trim(), expected.main.name);
assert.equal((await page.locator('.result').getAttribute('style')).includes(expected.main.color), true);
assert.equal(await page.locator('.spectrum-row').count(), 12);
assert.equal(await page.locator('.spectrum-row.is-main').count(), 1);
assert.match(await page.locator('.result-hero__en').innerText(), new RegExp(expected.main.en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
assert.equal(await page.locator('.radar-svg').count(), 1);
assert.equal(await page.locator('.read-card').count(), 6);
assert.match(await page.title(), new RegExp(`${expected.main.name} × ${expected.secondary.name}`));
assert.equal((await page.locator('.result-cta__code code').innerText()).trim(), code);
assert.equal(await page.locator('.result-tie').count(), expected.topTie.length > 1 || expected.nearTie ? 1 : 0);
const overflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
assert.ok(overflow.sw <= overflow.iw + 1, `desktop overflow ${JSON.stringify(overflow)}`);
log('result OK:', expected.main.name, expected.main.percent + '%', '×', expected.secondary.name, expected.secondary.percent + '%', 'code', code);
await shot(page, 'result-1440.png', { fullPage: true });

// Result type dialog from secondary CTA.
await page.locator('.secondary-card__more').click();
await page.locator('#type-dialog[open]').waitFor();
assert.match(await page.locator('#type-dialog h2').innerText(), new RegExp(expected.secondary.name));
await page.locator('#type-dialog .modal__close').click();
await page.locator('#type-dialog').waitFor({ state: 'hidden' });

// Copy result link.
await page.locator('[data-action="copy-link"]').click();
await page.locator('#toast.is-visible').waitFor();
const toastText = await page.locator('#toast').innerText();
assert.match(toastText, /已复制/);
const clip = await page.evaluate(() => navigator.clipboard.readText());
assert.ok(clip.includes(`?r=${encodeURIComponent(code)}`), clip);
assert.ok(clip.endsWith('#result'));
const shareUrl = clip;
log('copy share URL OK:', shareUrl.slice(0, 110) + '…');

// Download result card.
await page.locator('[data-action="download-card"]').scrollIntoViewIfNeeded();
const [download] = await Promise.all([
  page.waitForEvent('download', { timeout: 30000 }),
  page.locator('[data-action="download-card"]').click(),
]);
const cardPath = path.join(OUT, 'result-card.png');
await download.saveAs(cardPath);
assert.ok(fs.statSync(cardPath).size > 30000);
assert.equal(download.suggestedFilename(), `twelve-persona-${expected.main.key}-${expected.secondary.key}.png`);
await page.waitForFunction(() => !document.querySelector('[data-action="download-card"]').disabled, null, { timeout: 30000 });
log('result card downloaded:', download.suggestedFilename(), fs.statSync(cardPath).size, 'bytes');

// Share link in a clean browser context.
const shareContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const sharePage = await shareContext.newPage();
hook(sharePage);
await sharePage.goto(shareUrl, { waitUntil: 'networkidle' });
assert.equal(await sharePage.locator('.share-banner').count(), 1);
assert.equal((await sharePage.locator('.result-hero__name').innerText()).trim(), expected.main.name);
assert.match(await sharePage.locator('.share-banner').innerText(), /朋友分享/);
assert.equal(await sharePage.evaluate(() => localStorage.length), 0);
await shot(sharePage, 'shared-result-1440.png', { fullPage: true });
log('fresh-context share link OK; localStorage clean');
// shared -> take quiz clears ?r= and lands on Q01
await sharePage.locator('.share-banner__link').click();
await sharePage.waitForFunction(() => location.hash === '#quiz');
await sharePage.waitForFunction(() => location.search === '');
assert.equal(new URL(sharePage.url()).search, '');
assert.equal((await sharePage.locator('.question-no, #question-no').first().innerText()).trim(), 'Q01');
log('shared → own quiz clears query OK');
await shareContext.close();

// Invalid share + empty result.
const emptyContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const emptyPage = await emptyContext.newPage();
hook(emptyPage);
await emptyPage.goto(`${BASE}?r=zzzz#result`, { waitUntil: 'networkidle' });
assert.match(await emptyPage.locator('#result').innerText(), /分享链接不完整/);
assert.match(await emptyPage.locator('#toast').innerText(), /分享链接不完整/);
await emptyPage.goto(`${BASE}#result`, { waitUntil: 'networkidle' });
assert.match(await emptyPage.locator('#result').innerText(), /星图还没亮起/);
log('empty + invalid share result pages OK');
await emptyContext.close();

// Mobile layout review (result).
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(250);
let mob = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight }));
assert.ok(mob.sw <= mob.iw + 1, JSON.stringify(mob));
await shot(page, 'result-390.png', { fullPage: true });
log('mobile result OK', mob);
await page.locator('.result-hero__name').scrollIntoViewIfNeeded();
await shot(page, 'result-390-hero.png');

// Mobile quiz (will also test confirmation + restart).
await page.locator('[data-action="restart"]').click();
await page.locator('#confirm-dialog[open]').waitFor();
await shot(page, 'confirm-390.png');
await page.locator('#confirm-dialog button[value="confirm"]').click();
await page.waitForFunction(() => location.hash === '#quiz');
await page.locator('#question-prompt').waitFor();
assert.equal((await page.locator('#question-no').innerText()).trim(), 'Q01');
const afterReset = await page.evaluate(() => JSON.parse(localStorage.getItem('twelve-persona:v1')));
assert.ok(afterReset.answers.every((v) => v === null));
await shot(page, 'quiz-390.png', { fullPage: true });
mob = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight }));
assert.ok(mob.sw <= mob.iw + 1, JSON.stringify(mob));

// Keyboard interaction after restart: number key selects; arrows move.
await page.keyboard.press('2');
await page.waitForFunction(() => document.querySelector('#question-no')?.textContent.trim() === 'Q02');
await page.keyboard.press('ArrowLeft');
await page.waitForFunction(() => document.querySelector('#question-no')?.textContent.trim() === 'Q01');
assert.equal(await page.locator('.option.is-selected .option__letter').innerText(), 'B');
await page.keyboard.press('ArrowRight');
await page.waitForFunction(() => document.querySelector('#question-no')?.textContent.trim() === 'Q02');
log('restart + keyboard 1–4 / arrows OK');

// Home on mobile.
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForTimeout(200);
mob = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight }));
assert.ok(mob.sw <= mob.iw + 1, JSON.stringify(mob));
await shot(page, 'home-390.png', { fullPage: true });
log('mobile home OK', mob);

console.log('\nconsole errors:', JSON.stringify(errors.console, null, 2));
console.log('page errors:', JSON.stringify(errors.page, null, 2));
console.log('bad responses:', JSON.stringify(errors.bad, null, 2));
if (errors.console.length || errors.page.length || errors.bad.length) process.exitCode = 1;

await browser.close();
log('E2E PASS');
