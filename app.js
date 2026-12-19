import { TYPES, QUESTIONS, CHAPTERS, TYPE_MAP, CHAPTER_MAP } from './data.js';
import {
  scoreAnswers,
  encodeAnswers,
  decodeAnswers,
  normalizeAnswers,
  createEmptyAnswers,
  isCompleteAnswers,
  completedCount,
  firstUnanswered,
} from './scoring.js';
import { glyphSvg } from './glyphs.js';
import { radarSvg } from './chart.js';
import { createPosterBlob } from './poster.js';

const STORAGE_KEY = 'twelve-persona:v1';
const DEFAULT_TITLE = '十二系情感人设测试 · 24 个瞬间，12 种情感引力';
const DEFAULT_READOUT = '点选任意一颗星，翻开这一系的说明书。';
const ROUTES = new Set(['home', 'quiz', 'result']);
const LETTER_KEYS = ['1', '2', '3', '4'];
const LETTER_NAMES = ['a', 'b', 'c', 'd'];
const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

const esc = (value) => String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
const pad2 = (value) => String(value).padStart(2, '0');
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const el = {
  home: document.getElementById('home'),
  quiz: document.getElementById('quiz'),
  result: document.getElementById('result'),
  mainContent: document.getElementById('main-content'),
  header: document.getElementById('site-header'),
  navCta: document.getElementById('nav-cta'),
  heroResume: document.getElementById('hero-resume'),
  orbit: document.getElementById('hero-orbit'),
  readout: document.getElementById('orbit-readout'),
  ticker: document.getElementById('home-ticker'),
  atlasGrid: document.getElementById('atlas-grid'),
  closingDots: document.getElementById('closing-dots'),
  resultRoot: document.getElementById('result-root'),
  chapterList: document.getElementById('chapter-list'),
  quizCount: document.getElementById('quiz-count'),
  quizPosition: document.getElementById('quiz-position'),
  quizChapterLabel: document.getElementById('quiz-chapter-label'),
  quizProgress: document.getElementById('quiz-progress'),
  quizProgressFill: document.getElementById('quiz-progress-fill'),
  quizBody: document.getElementById('quiz-body'),
  questionNo: document.getElementById('question-no'),
  questionChapter: document.getElementById('question-chapter'),
  questionPrompt: document.getElementById('question-prompt'),
  optionList: document.getElementById('option-list'),
  quizPrev: document.getElementById('quiz-prev'),
  quizNext: document.getElementById('quiz-next'),
  quizAnnouncer: document.getElementById('quiz-announcer'),
  quizComplete: document.getElementById('quiz-complete'),
  quizViewResult: document.getElementById('quiz-view-result'),
  quizRedo: document.getElementById('quiz-redo'),
  typeDialog: document.getElementById('type-dialog'),
  aboutDialog: document.getElementById('about-dialog'),
  confirmDialog: document.getElementById('confirm-dialog'),
  confirmCopy: document.getElementById('confirm-copy'),
  toast: document.getElementById('toast'),
};

let state = loadState();
let share = null;
let shareInvalid = false;
let currentRoute = 'home';
let displayed = null;
let pendingJump = null;
let advanceTimer = 0;
let toastTimer = 0;

/* ───────────────────────── 状态与本地存储 ───────────────────────── */

function freshState() {
  return { answers: createEmptyAnswers(), current: 0 };
}

function loadState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return freshState();
    const parsed = JSON.parse(raw);
    const answers = normalizeAnswers(parsed && parsed.answers);
    let current = parsed && Number.isInteger(parsed.current) ? parsed.current : 0;
    current = Math.max(0, Math.min(QUESTIONS.length - 1, current));
    return { answers, current };
  } catch (error) {
    return freshState();
  }
}

function saveState() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ answers: state.answers, current: state.current }));
  } catch (error) {
    /* Private modes or blocked storage should never break the quiz flow. */
  }
  syncHomeCta();
}

function syncHomeCta() {
  const complete = isCompleteAnswers(state.answers);
  const answered = completedCount(state.answers);
  const target = complete ? '#result' : '#quiz';
  const label = complete ? '查看我的结果' : answered > 0 ? '继续测试' : '开始测试';

  document.querySelectorAll('[data-home-cta]').forEach((link) => {
    link.setAttribute('href', target);
    const labelEl = link.querySelector('.cta-label');
    if (labelEl) labelEl.textContent = label;
    else link.textContent = label;
  });

  if (!el.heroResume) return;
  if (answered === 0) {
    el.heroResume.hidden = true;
    el.heroResume.textContent = '';
  } else if (complete) {
    el.heroResume.hidden = false;
    el.heroResume.textContent = '上一次的星图还在这里，随时可以回看。';
  } else {
    el.heroResume.hidden = false;
    el.heroResume.textContent = `上次停在第 ${pad2(Math.min(state.current + 1, QUESTIONS.length))} 题，答案还留在本机。`;
  }
}

/* ───────────────────────── 首页动态内容 ───────────────────────── */

function buildOrbit() {
  const radius = 39.35;
  const nodes = TYPES.map((type, index) => {
    const angle = -Math.PI / 2 + index * ((Math.PI * 2) / TYPES.length);
    const x = 50 + Math.cos(angle) * radius;
    const y = 50 + Math.sin(angle) * radius;
    return `<button type="button" class="orbit__node" data-type="${esc(type.key)}" style="--x:${x.toFixed(2)}%;--y:${y.toFixed(2)}%;--c:${type.color};--tint:${type.tint};" aria-haspopup="dialog" aria-label="${esc(type.name)}，${esc(type.en)}：${esc(type.tagline)}。查看这一系图鉴">
      <span class="orbit__dot" aria-hidden="true">${glyphSvg(type.glyph)}</span>
      <span class="orbit__name">${esc(type.name)}</span>
    </button>`;
  }).join('');

  el.orbit.innerHTML = `
    <svg class="orbit__lines" viewBox="0 0 640 640" aria-hidden="true" focusable="false">
      <circle class="orbit__line orbit__line--outer" cx="320" cy="320" r="252"></circle>
      <circle class="orbit__line orbit__line--dashed" cx="320" cy="320" r="205"></circle>
      <ellipse class="orbit__line orbit__line--ellipse" cx="320" cy="320" rx="300" ry="130" transform="rotate(-27 320 320)"></ellipse>
      <ellipse class="orbit__line orbit__line--ellipse" cx="320" cy="320" rx="300" ry="130" transform="rotate(37 320 320)"></ellipse>
      <circle class="orbit__line orbit__line--inner" cx="320" cy="320" r="118"></circle>
      <circle class="orbit__spark" cx="86" cy="154" r="4.2"></circle>
      <circle class="orbit__spark" cx="552" cy="482" r="3.3"></circle>
      <circle class="orbit__spark" cx="518" cy="98" r="2.7"></circle>
      <circle class="orbit__spark" cx="102" cy="520" r="2.1"></circle>
    </svg>
    <div class="orbit__core" aria-hidden="true">
      <span class="orbit__core-num">12</span>
      <span class="orbit__core-label">种情感引力</span>
      <span class="orbit__core-en">WAYS TO LOVE</span>
    </div>
    ${nodes}`;
}

function buildTicker() {
  const group = `<span class="ticker__group">${TYPES.map((type) => `<span class="ticker__item"><span class="ticker__dot" style="--c:${type.color};" aria-hidden="true"></span>${esc(type.name)}</span>`).join('<span class="ticker__star" aria-hidden="true">✦</span>')}</span>`;
  el.ticker.innerHTML = group + group;
}

function buildAtlas() {
  el.atlasGrid.innerHTML = TYPES.map((type) => `
    <button type="button" class="type-card" data-type="${esc(type.key)}" style="--c:${type.color};--tint:${type.tint};" aria-haspopup="dialog">
      <span class="type-card__top">
        <span class="type-card__index">No. ${esc(type.index)}</span>
        <span class="type-card__en">${esc(type.en)}</span>
      </span>
      <span class="type-card__glyph" aria-hidden="true">${glyphSvg(type.glyph)}</span>
      <span class="type-card__body">
        <span class="type-card__name">${esc(type.name)}</span>
        <span class="type-card__tagline">${esc(type.tagline)}</span>
      </span>
      <span class="type-card__more"><span>翻看这一系</span><span aria-hidden="true">→</span></span>
    </button>`).join('');
}

function buildClosingDots() {
  el.closingDots.innerHTML = TYPES.map((type) => `<span style="--c:${type.color};--tint:${type.tint};" aria-hidden="true"></span>`).join('');
}

function buildChapterList() {
  el.chapterList.innerHTML = CHAPTERS.map((chapter) => `
    <li>
      <button type="button" class="chapter-step" data-chapter="${esc(chapter.id)}">
        <span class="chapter-step__no">${esc(chapter.id)}</span>
        <span class="chapter-step__text">
          <span class="chapter-step__name">${esc(chapter.name)}</span>
          <span class="chapter-step__en">${esc(chapter.en)}</span>
        </span>
        <span class="chapter-step__status"><span class="chapter-step__count"></span><span class="chapter-step__dot" aria-hidden="true"></span></span>
      </button>
    </li>`).join('');
}

function setOrbitReadout(key) {
  const type = TYPE_MAP[key];
  if (!type) return;
  el.readout.textContent = `${type.index} / ${type.name} — ${type.tagline}`;
}

function resetOrbitReadout() {
  el.readout.textContent = DEFAULT_READOUT;
}

/* ───────────────────────── 路由 ───────────────────────── */

function getRoute() {
  const hash = window.location.hash.replace(/^#/, '');
  return ROUTES.has(hash) ? hash : 'home';
}

function hasShareParam() {
  return new URLSearchParams(window.location.search).has('r');
}

function readShare() {
  const raw = new URLSearchParams(window.location.search).get('r');
  if (!raw) {
    share = null;
    shareInvalid = false;
    return;
  }
  const answers = decodeAnswers(raw);
  if (!answers) {
    share = null;
    shareInvalid = true;
    return;
  }
  share = { code: raw, answers, result: scoreAnswers(answers) };
  shareInvalid = false;
}

function clearShareQuery() {
  const url = new URL(window.location.href);
  url.searchParams.delete('r');
  window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
}

function handleRoute() {
  clearAdvanceTimer();
  const route = getRoute();

  if (route === 'result') {
    readShare();
  } else if (hasShareParam()) {
    clearShareQuery();
    share = null;
    shareInvalid = false;
  } else if (route !== 'result') {
    share = null;
    shareInvalid = false;
  }

  currentRoute = route;
  document.body.dataset.view = route;
  for (const id of ['home', 'quiz', 'result']) {
    document.getElementById(id).hidden = id !== route;
  }

  if (route === 'home') {
    syncHomeCta();
    if (pendingJump) {
      const targetId = pendingJump;
      pendingJump = null;
      window.requestAnimationFrame(() => scrollToSection(targetId));
    } else {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
  } else if (route === 'quiz') {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    renderQuizRoute();
  } else {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    renderResultRoute();
  }

  updateDocTitle();
  handleScroll();
}

function scrollToSection(id) {
  const target = document.getElementById(id);
  if (!target) return;
  target.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
}

function jumpToSection(id) {
  if (!document.getElementById(id)) return;
  if (getRoute() !== 'home') {
    pendingJump = id;
    if (window.location.hash === '#home') handleRoute();
    else window.location.hash = '#home';
    return;
  }
  scrollToSection(id);
}

function updateDocTitle() {
  if (currentRoute === 'home') {
    document.title = DEFAULT_TITLE;
  } else if (currentRoute === 'quiz') {
    const count = completedCount(state.answers);
    document.title = count >= QUESTIONS.length
      ? '24 个瞬间都记下了 · 十二系情感人设测试'
      : count > 0
        ? `正在答题 ${count} / 24 · 十二系情感人设测试`
        : '开始答题 · 十二系情感人设测试';
  } else if (currentRoute === 'result') {
    document.title = displayed
      ? `${displayed.shared ? 'TA 的情感星图' : '我的情感星图'}：${displayed.result.main.name} × ${displayed.result.secondary.name} · 十二系情感人设测试`
      : '还没有情感星图 · 十二系情感人设测试';
  }
}

function handleScroll() {
  if (!el.header) return;
  el.header.classList.toggle('is-scrolled', window.scrollY > 16);
}

/* ───────────────────────── 测试流程 ───────────────────────── */

function clearAdvanceTimer() {
  if (advanceTimer) {
    window.clearTimeout(advanceTimer);
    advanceTimer = 0;
  }
}

function updateChapterList() {
  const gateVisible = !el.quizComplete.hidden;
  el.chapterList.querySelectorAll('.chapter-step').forEach((button) => {
    const chapter = CHAPTER_MAP[button.dataset.chapter];
    if (!chapter) return;
    const total = chapter.end - chapter.start + 1;
    let answered = 0;
    for (let i = chapter.start - 1; i < chapter.end; i += 1) {
      if (state.answers[i] !== null) answered += 1;
    }
    const active = state.current >= chapter.start - 1 && state.current < chapter.end;
    button.classList.toggle('is-current', active && !gateVisible);
    button.classList.toggle('is-done', answered === total);
    button.disabled = gateVisible;
    button.querySelector('.chapter-step__count').textContent = `${answered}/${total}`;
    if (active && !gateVisible) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
    button.setAttribute('aria-label', `第 ${Number(chapter.id)} 章：${chapter.name}，已完成 ${answered} / ${total}${active && !gateVisible ? '，当前章节' : ''}。点击前往这一章`);
  });
}

function updateQuizChrome() {
  const total = QUESTIONS.length;
  const count = completedCount(state.answers);
  const percent = Math.round((count / total) * 100);
  el.quizCount.textContent = String(count);
  el.quizProgress.setAttribute('aria-valuenow', String(count));
  el.quizProgress.setAttribute('aria-valuetext', `已完成 ${count} / ${total} 题`);
  el.quizProgressFill.style.width = `${percent}%`;
  const question = QUESTIONS[state.current] || QUESTIONS[0];
  el.quizPosition.textContent = `问题 ${pad2(state.current + 1)} / ${pad2(total)}`;
  el.quizChapterLabel.textContent = `${question.chapter} ${question.chapterName}`;
  updateChapterList();
  updateDocTitle();
}

function questionOptionMarkup(question, selected) {
  return question.options.map((option, index) => {
    const isSelected = selected === index;
    const tabindex = isSelected || (selected === null && index === 0) ? 0 : -1;
    return `<button type="button" class="option${isSelected ? ' is-selected' : ''}" role="radio" aria-checked="${isSelected}" tabindex="${tabindex}" data-option="${index}">
      <span class="option__letter" aria-hidden="true">${esc(option.label)}</span>
      <span class="option__text">${esc(option.text)}</span>
      <span class="option__mark" aria-hidden="true">✓</span>
    </button>`;
  }).join('');
}

function renderQuestion({ focus = false, animate = true } = {}) {
  const question = QUESTIONS[state.current];
  if (!question) return;
  const selected = state.answers[state.current];
  el.questionNo.textContent = `Q${pad2(question.id)}`;
  el.questionChapter.textContent = `${question.chapterName} / ${question.chapter}`;
  el.questionPrompt.textContent = question.prompt;
  el.optionList.innerHTML = questionOptionMarkup(question, selected);

  const isLast = state.current === QUESTIONS.length - 1;
  el.quizNext.innerHTML = `<span>${isLast ? '生成我的情感星图' : '下一题'}</span><span aria-hidden="true">→</span>`;
  el.quizNext.setAttribute('aria-label', isLast ? '生成我的情感星图' : '下一题');
  el.quizNext.disabled = selected === null;
  el.quizPrev.disabled = state.current === 0;
  el.quizAnnouncer.textContent = '';
  updateQuizChrome();

  if (animate) {
    el.quizBody.classList.remove('is-entering');
    void el.quizBody.offsetWidth;
    el.quizBody.classList.add('is-entering');
  }

  if (focus) {
    window.requestAnimationFrame(() => el.questionPrompt.focus({ preventScroll: true }));
  }
}

function renderQuizRoute() {
  clearAdvanceTimer();

  if (isCompleteAnswers(state.answers)) {
    showQuizGate();
    return;
  }

  el.quizComplete.hidden = true;
  el.quizBody.hidden = false;
  if (!Number.isInteger(state.current) || state.current < 0 || state.current >= QUESTIONS.length) {
    state.current = 0;
  }
  renderQuestion({ focus: true, animate: false });
}

function showQuizGate() {
  el.quizBody.hidden = true;
  el.quizComplete.hidden = false;
  updateQuizChrome();
  const heading = el.quizComplete.querySelector('h2');
  if (heading) {
    heading.setAttribute('tabindex', '-1');
    window.requestAnimationFrame(() => heading.focus({ preventScroll: true }));
  }
}

function selectOption(optionIndex) {
  const questionIndex = state.current;
  const question = QUESTIONS[questionIndex];
  if (!question || optionIndex < 0 || optionIndex >= question.options.length) return;

  clearAdvanceTimer();
  state.answers[questionIndex] = optionIndex;
  saveState();

  el.optionList.querySelectorAll('.option').forEach((button, index) => {
    const isSelected = index === optionIndex;
    button.classList.toggle('is-selected', isSelected);
    button.setAttribute('aria-checked', String(isSelected));
    button.tabIndex = isSelected ? 0 : -1;
  });
  el.quizNext.disabled = false;
  updateQuizChrome();

  const isLast = questionIndex === QUESTIONS.length - 1;
  el.quizAnnouncer.textContent = isLast
    ? `已选择 ${question.options[optionIndex].label}。这是最后一题，点击「生成我的情感星图」查看结果。`
    : `已选择 ${question.options[optionIndex].label}。正在进入下一题。`;

  if (!isLast) {
    advanceTimer = window.setTimeout(() => {
      advanceTimer = 0;
      if (currentRoute === 'quiz' && state.current === questionIndex && state.answers[questionIndex] === optionIndex) {
        state.current = questionIndex + 1;
        saveState();
        renderQuestion({ focus: true });
      }
    }, 320);
  }
}

function moveToQuestion(index) {
  if (currentRoute !== 'quiz' || el.quizBody.hidden) return;
  clearAdvanceTimer();
  const clamped = Math.max(0, Math.min(QUESTIONS.length - 1, index));
  state.current = clamped;
  saveState();
  renderQuestion({ focus: true });
}

function previousQuestion() {
  if (currentRoute !== 'quiz' || state.current === 0) return;
  moveToQuestion(state.current - 1);
}

function nextQuestion() {
  if (currentRoute !== 'quiz' || el.quizBody.hidden) return;
  if (state.answers[state.current] === null) {
    showToast('先选一个最像你的答案，再继续。');
    return;
  }
  if (state.current === QUESTIONS.length - 1) {
    finishQuiz();
    return;
  }
  moveToQuestion(state.current + 1);
}

function finishQuiz() {
  if (!isCompleteAnswers(state.answers)) {
    const missing = firstUnanswered(state.answers);
    if (missing < QUESTIONS.length) moveToQuestion(missing);
    showToast('还有题目没有作答。');
    return;
  }
  clearAdvanceTimer();
  saveState();
  if (getRoute() === 'result') handleRoute();
  else window.location.hash = '#result';
}

function startNewTest() {
  clearAdvanceTimer();
  state = freshState();
  saveState();
  if (getRoute() === 'quiz') handleRoute();
  else window.location.hash = '#quiz';
}

function requestRestart() {
  el.confirmCopy.textContent = completedCount(state.answers) > 0
    ? '重新开始会清空当前的作答与已生成的结果。已经分享出去的链接仍然有效。'
    : '重新开始会清空已作答的题目，无法恢复。';
  el.confirmDialog.returnValue = 'cancel';
  el.confirmDialog.showModal();
}

/* ───────────────────────── 结果页 ───────────────────────── */

function keywordList(type) {
  return `<ul class="keyword-list" aria-label="关键词">${type.keywords.map((keyword) => `<li>${esc(keyword)}</li>`).join('')}</ul>`;
}

function renderResult(result, { shared = false, code = '' } = {}) {
  const main = result.main;
  const second = result.secondary;
  const mainType = TYPE_MAP[main.key] || main;
  const secondType = TYPE_MAP[second.key] || second;

  const spectrum = result.ranked.map((row, index) => {
    const width = main.percent > 0 ? Math.max(0, Math.min(100, (row.percent / main.percent) * 100)) : 0;
    const tag = index === 0 ? '主系' : index === 1 ? '辅系' : '';
    return `<li class="spectrum-row${index === 0 ? ' is-main' : ''}${index === 1 ? ' is-second' : ''}" style="--c:${row.color};--tint:${row.tint};">
      <span class="spectrum-row__rank">${pad2(row.rank)}</span>
      <span class="spectrum-row__glyph" aria-hidden="true">${glyphSvg(row.glyph)}</span>
      <span class="spectrum-row__name">
        <span class="spectrum-row__cn">${esc(row.name)}</span>
        <small class="spectrum-row__en">${esc(row.en)}</small>
        ${tag ? `<span class="spectrum-tag">${tag}</span>` : ''}
      </span>
      <span class="spectrum-row__track" aria-hidden="true"><span style="width:${width.toFixed(1)}%"></span></span>
      <span class="spectrum-row__pct">${row.percent}<small>%</small></span>
    </li>`;
  }).join('');

  let tieNotice = '';
  if (Array.isArray(result.topTie) && result.topTie.length > 1) {
    const names = result.topTie.map((key) => esc((TYPE_MAP[key] && TYPE_MAP[key].name) || key)).join('、');
    tieNotice = `<p class="result-tie" role="note"><strong>并列提示</strong><span>${names} 的归一化倾向非常接近。星图按主系命中次数与固定顺序展示了一个主系，不妨把这几个系一起读。</span></p>`;
  } else if (result.nearTie) {
    tieNotice = `<p class="result-tie" role="note"><strong>势均力敌</strong><span>你的第一、第二名在四舍五入后的占比相同。我们把排名更靠前的一系写成了主系，另一系也值得你认真看。</span></p>`;
  }

  const sharedBanner = shared ? `<div class="share-banner">
    <span class="share-banner__label">SHARED CHART</span>
    <p>你正在看一份朋友分享的情感星图。</p>
    <a class="share-banner__link" href="#quiz">测一测我自己 <span aria-hidden="true">→</span></a>
  </div>` : '';

  const secondaryAction = shared
    ? `<a class="button button--outline" href="#quiz">测一测我自己 <span aria-hidden="true">→</span></a>`
    : `<button class="button button--outline" type="button" data-action="restart">重新测试</button>`;

  el.resultRoot.innerHTML = `
    <div class="result" style="--c:${main.color};--tint:${main.tint};--sc:${second.color};--stint:${second.tint};">
      ${sharedBanner}
      <header class="result-top">
        <p class="eyebrow"><span class="eyebrow__rule" aria-hidden="true"></span>YOUR EMOTIONAL CHART / 你的情感星图</p>
        <p class="result-top__meta">24 个瞬间 · 独立重制版</p>
      </header>

      <section class="result-hero" aria-labelledby="result-heading">
        <div class="result-hero__copy">
          <p class="result-hero__kicker">主系 · PRIMARY TYPE</p>
          <div class="result-hero__headline">
            <h1 class="result-hero__name" id="result-heading">${esc(main.name)}</h1>
            <span class="result-hero__glyph" aria-hidden="true">${glyphSvg(main.glyph)}</span>
          </div>
          <p class="result-hero__en">${esc(main.en)} <span aria-hidden="true">/</span> ${esc(main.index)} OF 12</p>
          <p class="result-hero__tagline">${esc(mainType.tagline)}</p>
          ${keywordList(mainType)}
        </div>

        <aside class="result-hero__duo" aria-label="你的双主色">
          <p class="result-hero__duo-label">YOUR TWO CURRENTS / 双主色</p>
          <div class="duo-row">
            <span class="duo-row__glyph" aria-hidden="true">${glyphSvg(main.glyph)}</span>
            <span class="duo-row__text"><span class="duo-row__role">主系 · PRIMARY</span><strong>${esc(main.name)}</strong></span>
            <span class="duo-row__pct">${main.percent}<small>%</small></span>
          </div>
          <div class="duo-row duo-row--second">
            <span class="duo-row__glyph" aria-hidden="true">${glyphSvg(second.glyph)}</span>
            <span class="duo-row__text"><span class="duo-row__role">辅系 · SECONDARY</span><strong>${esc(second.name)}</strong></span>
            <span class="duo-row__pct">${second.percent}<small>%</small></span>
          </div>
          <p class="result-hero__duo-note">${esc(second.name)}，${esc(secondType.accent)}。</p>
        </aside>
      </section>
      ${tieNotice}

      <section class="result-section result-section--spectrum">
        <div class="result-section__head">
          <div>
            <p class="eyebrow">THE SPECTRUM / 十二系光谱</p>
            <h2 class="display-title">不只是一系，<em>是一整个形状。</em></h2>
          </div>
          <p class="result-section__note">条形越长，代表这一系越常出现在你的选择里。图表以你的最高项 ${main.percent}% 为满格，用来看形状；绝对占比以数字为准。</p>
        </div>
        <div class="spectrum-layout">
          <ol class="spectrum-list" aria-label="十二系占比，从高到低">${spectrum}</ol>
          <div class="spectrum-visual">${radarSvg(result)}</div>
        </div>
      </section>

      <section class="result-section result-section--reading">
        <div class="result-section__head">
          <div>
            <p class="eyebrow">READING THE MAIN CURRENT / 主系说明书</p>
            <h2 class="display-title">你的底色，<em>${esc(main.name)}。</em></h2>
          </div>
        </div>
        <div class="read-grid">
          <article class="read-card read-card--statement">
            <span class="read-card__label">WHAT YOU BELIEVE / 你的底色</span>
            <p>${esc(mainType.summary)}</p>
          </article>
          <article class="read-card">
            <span class="read-card__label">WHAT YOU NEED / 你真正想要的</span>
            <p>${esc(mainType.need)}</p>
          </article>
          <article class="read-card">
            <span class="read-card__label">WHAT YOU GIVE / 你给爱的方式</span>
            <p>${esc(mainType.gift)}</p>
          </article>
          <article class="read-card">
            <span class="read-card__label">MISREAD / 别人可能误读成</span>
            <p>${esc(mainType.misread)}</p>
          </article>
          <article class="read-card">
            <span class="read-card__label">BLIND SPOT / 你的盲点</span>
            <p>${esc(mainType.blind)}</p>
          </article>
          <article class="read-card read-card--advice">
            <span class="read-card__label">A NOTE FOR YOU / 给你的提醒</span>
            <p>${esc(mainType.advice)}</p>
          </article>
        </div>
        <figure class="creed">
          <span class="creed__glyph" aria-hidden="true">${glyphSvg(main.glyph)}</span>
          <blockquote>${esc(mainType.creed)}</blockquote>
          <figcaption>${esc(main.name)} · 主系宣言</figcaption>
        </figure>
      </section>

      <section class="result-section result-section--secondary">
        <div class="secondary-card">
          <div class="secondary-card__side" aria-hidden="true">
            <span class="secondary-card__glyph">${glyphSvg(second.glyph)}</span>
            <span class="secondary-card__index">${esc(second.index)}</span>
          </div>
          <div class="secondary-card__body">
            <p class="eyebrow">THE SECOND CURRENT / 你的辅系</p>
            <div class="secondary-card__title-row"><h2>${esc(second.name)}</h2><span>${esc(second.en)} / ${second.percent}%</span></div>
            <p class="secondary-card__tagline">${esc(secondType.tagline)}</p>
            <p>${esc(secondType.summary)}</p>
            <p class="secondary-card__accent">${esc(second.name)}，${esc(secondType.accent)}。它不是另一个人格，而是主色旁边最常出现的那一层底色。</p>
            ${keywordList(secondType)}
            <button class="text-link secondary-card__more" type="button" data-type="${esc(second.key)}">翻开 ${esc(second.name)} 的完整图鉴 <span aria-hidden="true">→</span></button>
          </div>
        </div>
      </section>

      <section class="result-cta" aria-labelledby="result-cta-title">
        <div class="result-cta__copy">
          <p class="eyebrow">KEEP OR SHARE / 带走这份星图</p>
          <h2 class="display-title" id="result-cta-title">把这一刻，<em>留给以后。</em></h2>
          <p>复制结果链接，或保存一张 1080 × 1350 的结果卡。链接只编码你的 24 个选择，不包含任何身份信息。</p>
          <p class="result-cta__code">分享码 <code>${esc(code)}</code></p>
        </div>
        <div class="result-cta__actions">
          <button class="button button--ink" type="button" data-action="copy-link">复制结果链接 <span aria-hidden="true">→</span></button>
          <button class="button button--outline" type="button" data-action="download-card">保存结果卡 <span aria-hidden="true">↓</span></button>
          ${secondaryAction}
          <button class="text-link" type="button" data-open-dialog="about-dialog">查看计分与来源</button>
        </div>
      </section>

      <p class="result-disclaimer">结果供娱乐与自我观察，不构成心理测评或建议。题目、计分与解读为独立原创；概念与类型名称来自公开网络资料。</p>
    </div>`;

  displayed = { result, shared, code };
  updateDocTitle();
}

function renderEmptyResult(invalidShare = false) {
  displayed = null;
  const answered = completedCount(state.answers);
  const continueLabel = answered > 0 ? '继续未完成的测试' : '开始测试';
  const message = invalidShare
    ? '这条分享链接不完整，像是少了几位字符。你可以检查链接，或者自己来测一次。'
    : '先完成 24 个瞬间，再来看看你在爱里的引力。';
  el.resultRoot.innerHTML = `
    <div class="result-empty">
      <p class="eyebrow">NO CHART YET / 星图未亮</p>
      <div class="result-empty__mark" aria-hidden="true">✧</div>
      <h1 id="result-heading">星图还没亮起。</h1>
      <p>${message}</p>
      <a class="button button--ink" href="#quiz">${continueLabel} <span aria-hidden="true">→</span></a>
      <p class="result-empty__small">${answered > 0 ? `已作答 ${answered} / ${QUESTIONS.length} 题。` : '约 4 分钟 · 答案只留在本机'}</p>
    </div>`;
  updateDocTitle();
}

function renderResultRoute() {
  if (share) {
    renderResult(share.result, { shared: true, code: share.code });
    return;
  }
  if (isCompleteAnswers(state.answers)) {
    renderResult(scoreAnswers(state.answers), { shared: false, code: encodeAnswers(state.answers) });
    return;
  }
  renderEmptyResult(shareInvalid);
  if (shareInvalid) showToast('这条分享链接不完整。你可以检查链接，或自己测一次。');
}

/* ───────────────────────── 弹窗、复制与下载 ───────────────────────── */

function openTypeDialog(key) {
  const type = TYPE_MAP[key];
  if (!type) return;
  el.typeDialog.innerHTML = `
    <div class="modal__sheet type-dialog__sheet" style="--c:${type.color};--tint:${type.tint};">
      <button class="modal__close" type="button" data-close-dialog aria-label="关闭 ${esc(type.name)} 图鉴">×</button>
      <div class="type-dialog__scroll">
        <header class="type-dialog__head">
          <p class="eyebrow">TYPE ${esc(type.index)} / 12 · ${esc(type.en)}</p>
          <div class="type-dialog__glyph" aria-hidden="true">${glyphSvg(type.glyph)}</div>
          <h2 id="type-dialog-title">${esc(type.name)}<span>${esc(type.en)}</span></h2>
          <p class="type-dialog__tagline">${esc(type.tagline)}</p>
          ${keywordList(type)}
        </header>
        <div class="type-dialog__body">
          <p class="type-dialog__summary">${esc(type.summary)}</p>
          <div class="type-dialog__grid">
            <section><h3>你真正想要的</h3><p>${esc(type.need)}</p></section>
            <section><h3>你给爱的方式</h3><p>${esc(type.gift)}</p></section>
            <section><h3>别人可能误读成</h3><p>${esc(type.misread)}</p></section>
            <section><h3>需要留意</h3><p>${esc(type.blind)}</p></section>
          </div>
          <blockquote class="type-dialog__creed">${esc(type.creed)}</blockquote>
          <p class="type-dialog__advice">${esc(type.advice)}</p>
        </div>
        <div class="type-dialog__actions">
          <button class="button button--ink" type="button" data-go-quiz>用 24 道题找到我的主系 <span aria-hidden="true">→</span></button>
          <button class="button button--ghost" type="button" data-close-dialog>收起</button>
        </div>
      </div>
    </div>`;
  if (!el.typeDialog.open) el.typeDialog.showModal();
}

function showToast(message) {
  el.toast.textContent = message;
  el.toast.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.toast.classList.remove('is-visible'), 3400);
}

function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text).then(() => true, () => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text) {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.top = '-1000px';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch (error) {
    ok = false;
  }
  area.remove();
  return ok;
}

function resultShareUrl() {
  if (!displayed) return '';
  const url = new URL(window.location.href);
  url.search = `?r=${encodeURIComponent(displayed.code)}`;
  url.hash = '#result';
  return url.toString();
}

function copyShareLink() {
  copyText(resultShareUrl()).then((ok) => {
    showToast(ok ? '结果链接已复制。快发给那个最懂你的人。' : '复制失败，请手动复制地址栏里的链接。');
  }).catch(() => showToast('复制失败，请手动复制地址栏里的链接。'));
}

async function downloadResultCard(button) {
  if (!displayed) return;
  const snapshot = displayed;
  const original = button ? button.innerHTML : '';
  if (button) {
    button.disabled = true;
    button.textContent = '正在绘制结果卡…';
  }
  try {
    await document.fonts.ready;
    const blob = await createPosterBlob(snapshot.result);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `twelve-persona-${snapshot.result.main.key}-${snapshot.result.secondary.key}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    showToast('结果卡已生成，请查看下载。');
  } catch (error) {
    console.error(error);
    showToast('结果卡生成失败，请再试一次。');
  } finally {
    if (button) {
      button.disabled = false;
      button.innerHTML = original;
    }
  }
}

function handleResultAction(action, button) {
  if (!displayed) return;
  if (action === 'copy-link') copyShareLink();
  else if (action === 'download-card') downloadResultCard(button);
  else if (action === 'restart') requestRestart();
}

/* ───────────────────────── 事件绑定 ───────────────────────── */

function handleDocumentClick(event) {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;

  const skip = target.closest('.skip-link');
  if (skip) {
    event.preventDefault();
    el.mainContent.focus();
    return;
  }

  const openDialogButton = target.closest('[data-open-dialog]');
  if (openDialogButton) {
    const dialog = document.getElementById(openDialogButton.dataset.openDialog);
    if (dialog && !dialog.open) dialog.showModal();
    return;
  }

  const closeDialogButton = target.closest('[data-close-dialog]');
  if (closeDialogButton) {
    const dialog = closeDialogButton.closest('dialog');
    if (dialog) dialog.close();
    return;
  }

  const goQuizButton = target.closest('[data-go-quiz]');
  if (goQuizButton) {
    const dialog = goQuizButton.closest('dialog');
    if (dialog) dialog.close();
    if (getRoute() !== 'quiz') window.location.hash = '#quiz';
    else handleRoute();
    return;
  }

  const jumpControl = target.closest('[data-jump]');
  if (jumpControl) {
    jumpToSection(jumpControl.dataset.jump);
    return;
  }

  const typeControl = target.closest('[data-type]');
  if (typeControl) {
    openTypeDialog(typeControl.dataset.type);
    return;
  }

  const actionControl = target.closest('[data-action]');
  if (actionControl) {
    handleResultAction(actionControl.dataset.action, actionControl);
    return;
  }

  const homeLink = target.closest('a[href="#home"]');
  if (homeLink && getRoute() === 'home') {
    event.preventDefault();
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }
}

function handleKeydown(event) {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
  if (document.querySelector('dialog[open]')) return;
  if (currentRoute !== 'quiz' || el.quizBody.hidden) return;

  const key = event.key.toLowerCase();
  const numericIndex = LETTER_KEYS.indexOf(key);
  const alphaIndex = LETTER_NAMES.indexOf(key);
  const optionIndex = numericIndex >= 0 ? numericIndex : alphaIndex;

  if (optionIndex >= 0) {
    const question = QUESTIONS[state.current];
    if (!question || optionIndex >= question.options.length) return;
    event.preventDefault();
    selectOption(optionIndex);
    return;
  }

  if (key === 'arrowleft') {
    event.preventDefault();
    previousQuestion();
    return;
  }
  if (key === 'arrowright') {
    if (state.answers[state.current] === null) return;
    event.preventDefault();
    nextQuestion();
  }
}

function handleChapterClick(event) {
  const button = event.target instanceof Element ? event.target.closest('.chapter-step') : null;
  if (!button) return;
  if (isCompleteAnswers(state.answers)) {
    showToast('24 题已经答完，点击「查看我的结果」继续。');
    return;
  }
  const chapter = CHAPTER_MAP[button.dataset.chapter];
  if (!chapter) return;
  clearAdvanceTimer();
  state.current = chapter.start - 1;
  saveState();
  renderQuestion({ focus: true });
}

function handleCompleteClose() {
  if (el.confirmDialog.returnValue === 'confirm') startNewTest();
}

function bindEvents() {
  window.addEventListener('hashchange', handleRoute);
  window.addEventListener('keydown', handleKeydown);
  window.addEventListener('scroll', handleScroll, { passive: true });
  document.addEventListener('click', handleDocumentClick);

  document.querySelectorAll('dialog').forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
  });

  el.chapterList.addEventListener('click', handleChapterClick);
  el.quizPrev.addEventListener('click', previousQuestion);
  el.quizNext.addEventListener('click', nextQuestion);
  el.quizViewResult.addEventListener('click', finishQuiz);
  el.quizRedo.addEventListener('click', requestRestart);
  el.confirmDialog.addEventListener('close', handleCompleteClose);

  el.optionList.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('.option') : null;
    if (button) selectOption(Number(button.dataset.option));
  });

  el.orbit.addEventListener('pointerover', (event) => {
    const node = event.target instanceof Element ? event.target.closest('.orbit__node') : null;
    if (node) setOrbitReadout(node.dataset.type);
  });
  el.orbit.addEventListener('pointerout', (event) => {
    const node = event.target instanceof Element ? event.target.closest('.orbit__node') : null;
    if (node && (!event.relatedTarget || !node.contains(event.relatedTarget))) resetOrbitReadout();
  });
  el.orbit.addEventListener('focusin', (event) => {
    const node = event.target instanceof Element ? event.target.closest('.orbit__node') : null;
    if (node) setOrbitReadout(node.dataset.type);
  });
  el.orbit.addEventListener('focusout', (event) => {
    const next = event.relatedTarget;
    if (!next || !(next instanceof Element) || !next.closest('.orbit__node')) resetOrbitReadout();
  });
}

/* ───────────────────────── 启动 ───────────────────────── */

function init() {
  if (hasShareParam() && !window.location.hash) {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#result`);
  }

  buildOrbit();
  buildTicker();
  buildAtlas();
  buildClosingDots();
  buildChapterList();
  bindEvents();
  syncHomeCta();
  handleRoute();
}

init();
