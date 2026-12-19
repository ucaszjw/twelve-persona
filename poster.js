import { TYPES, TYPE_MAP } from './data.js';
import { loadGlyphImage } from './glyphs.js';
import { radarAxis, radarScaleMax, polarPoint } from './chart.js';

const W = 1080;
const H = 1350;
const PAPER = '#F4EFE4';
const INK = '#1E1C17';
const MUTED = '#6C6558';
const SERIF = '"Noto Serif SC", "Songti SC", serif';
const SANS = '"Noto Sans SC", "PingFang SC", sans-serif';
const SITE_SHORT = 'ucaszjw.github.io/twelve-persona';

function line(ctx, x1, y1, x2, y2, color = 'rgba(30,28,23,0.18)', width = 1.5) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function drawTracked(ctx, text, x, y, tracking = 0, align = 'left') {
  const chars = Array.from(text);
  const widths = chars.map((char) => ctx.measureText(char).width);
  const total = widths.reduce((sum, width) => sum + width, 0) + Math.max(0, chars.length - 1) * tracking;
  let cursor = x;
  if (align === 'right') cursor = x - total;
  if (align === 'center') cursor = x - total / 2;
  const previous = ctx.textAlign;
  ctx.textAlign = 'left';
  chars.forEach((char, index) => {
    ctx.fillText(char, cursor, y);
    cursor += widths[index] + tracking;
  });
  ctx.textAlign = previous;
  return total;
}

function setFont(ctx, weight, size, family) {
  ctx.font = `${weight} ${size}px ${family}`;
}

function fitFont(ctx, text, maxWidth, size, weight, family, minSize = 16) {
  let current = size;
  setFont(ctx, weight, current, family);
  while (ctx.measureText(text).width > maxWidth && current > minSize) {
    current -= 1;
    setFont(ctx, weight, current, family);
  }
  return current;
}

function wrapText(ctx, text, maxWidth) {
  const lines = [];
  let current = '';
  for (const char of Array.from(text)) {
    if (ctx.measureText(current + char).width > maxWidth && current) {
      lines.push(current);
      current = char;
    } else {
      current += char;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawPaperNoise(ctx) {
  let seed = 12032026;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  ctx.save();
  for (let i = 0; i < 2400; i += 1) {
    const x = random() * W;
    const y = random() * H;
    const alpha = 0.035 + random() * 0.045;
    ctx.fillStyle = `rgba(72,54,32,${alpha.toFixed(3)})`;
    ctx.fillRect(x, y, random() > 0.8 ? 2 : 1, 1);
  }
  ctx.restore();
}

function drawMiniRadar(ctx, result, cx, cy, radius, labelRadius) {
  const axis = radarAxis(result);
  const scaleMax = radarScaleMax(result);
  const pointFor = (item, fraction) => polarPoint(cx, cy, radius * fraction, item.angle);

  ctx.save();

  // 底网
  for (const fraction of [0.25, 0.5, 0.75, 1]) {
    ctx.beginPath();
    axis.forEach((item, index) => {
      const [x, y] = pointFor(item, fraction);
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = fraction === 1 ? 'rgba(30,28,23,0.24)' : 'rgba(30,28,23,0.11)';
    ctx.lineWidth = fraction === 1 ? 1.5 : 1;
    ctx.stroke();
  }

  for (const item of axis) {
    const [x, y] = pointFor(item, 1);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x, y);
    ctx.strokeStyle = 'rgba(30,28,23,0.10)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // 数据形
  ctx.beginPath();
  axis.forEach((item, index) => {
    const [x, y] = pointFor(item, Math.min(1, item.percent / scaleMax));
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = result.main.color;
  ctx.globalAlpha = 0.18;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = result.main.color;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // 数据点
  for (const item of axis) {
    if (item.percent <= 0) continue;
    const [x, y] = pointFor(item, Math.min(1, item.percent / scaleMax));
    ctx.beginPath();
    ctx.arc(x, y, 3.7, 0, Math.PI * 2);
    ctx.fillStyle = item.color;
    ctx.fill();
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  // 标签
  for (const item of axis) {
    const [x, y] = polarPoint(cx, cy, labelRadius, item.angle);
    const cos = Math.cos(item.angle);
    const anchor = Math.abs(cos) < 0.14 ? 'center' : cos > 0 ? 'left' : 'right';
    const isMain = item.key === result.main.key;
    ctx.textAlign = anchor;
    ctx.textBaseline = 'middle';
    setFont(ctx, isMain ? 700 : 500, 15.5, SANS);
    ctx.fillStyle = isMain ? item.color : MUTED;
    ctx.fillText(item.name, x, y);
  }

  ctx.restore();
}

/**
 * 生成 1080 × 1350 的分享结果卡。
 * 不遮挡真人头像、不需要远程资源；所有内容都来自已加载的数据与字体。
 */
export async function createPosterBlob(result) {
  const main = result.main;
  const secondary = result.secondary;
  const mainType = TYPE_MAP[main.key];
  if (!mainType) throw new Error('未知的主系类型。');

  if (document.fonts?.ready) await document.fonts.ready;
  if (document.fonts?.load) {
    await Promise.all([
      document.fonts.load(`800 168px ${SERIF}`, `你是${result.main.name}`),
      document.fonts.load(`600 46px ${SERIF}`, `${mainType.creed}“”`),
      document.fonts.load(`500 28px ${SANS}`, '主系辅系情感星图'),
      document.fonts.load(`500 22px ${SANS}`, '十二系情感人设测试'),
    ]).catch(() => {});
  }

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('浏览器无法创建画布。');

  const mainGlyph = await loadGlyphImage(main.glyph, main.color, 480).catch(() => null);

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  // 主色晕染与纸张颗粒
  ctx.save();
  ctx.globalAlpha = 0.58;
  ctx.fillStyle = main.tint;
  ctx.beginPath();
  ctx.arc(975, 285, 360, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  drawPaperNoise(ctx);

  // 外框与页眉
  ctx.save();
  ctx.strokeStyle = 'rgba(30,28,23,0.24)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(26, 26, W - 52, H - 52);
  ctx.restore();

  ctx.fillStyle = INK;
  roundRect(ctx, 68, 62, 48, 48, 3);
  ctx.fill();
  ctx.fillStyle = PAPER;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  setFont(ctx, 700, 19, SERIF);
  ctx.fillText('十二', 92, 88);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;
  setFont(ctx, 700, 27, SERIF);
  ctx.fillText('十二系情感人设测试', 132, 86);
  ctx.fillStyle = MUTED;
  setFont(ctx, 500, 12, SANS);
  drawTracked(ctx, 'TWELVE EMOTIONAL ARCHETYPES', 134, 108, 2.4);

  ctx.textAlign = 'right';
  ctx.fillStyle = MUTED;
  setFont(ctx, 500, 12, SANS);
  drawTracked(ctx, 'YOUR EMOTIONAL CHART', 1006, 82, 2.4, 'right');
  drawTracked(ctx, 'FIELD REPORT / 24 SCENARIOS', 1006, 106, 1.7, 'right');
  line(ctx, 68, 140, 1006, 140, 'rgba(30,28,23,0.55)', 1.5);

  // 主系标题
  ctx.textAlign = 'left';
  ctx.fillStyle = MUTED;
  setFont(ctx, 600, 15, SANS);
  drawTracked(ctx, 'YOUR EMOTIONAL ARCHETYPE / 你的情感星图', 68, 188, 1.8);

  ctx.fillStyle = INK;
  setFont(ctx, 500, 29, SERIF);
  ctx.fillText('你是', 70, 252);

  setFont(ctx, 800, 168, SERIF);
  ctx.fillText(main.name, 64, 420);

  ctx.fillStyle = MUTED;
  setFont(ctx, 600, 20, SANS);
  drawTracked(ctx, main.en, 74, 462, 5.4);

  ctx.fillStyle = main.color;
  setFont(ctx, 600, 59, SERIF);
  ctx.fillText(`× ${secondary.name}`, 69, 540);

  ctx.fillStyle = '#403B32';
  fitFont(ctx, mainType.tagline, 710, 31, 500, SERIF, 23);
  ctx.fillText(mainType.tagline, 70, 601);

  // 主系符号与十二色环
  const cx = 900;
  const cy = 312;
  ctx.save();
  for (let i = 0; i < TYPES.length; i += 1) {
    const type = TYPES[i];
    const start = -Math.PI / 2 + (i * Math.PI * 2) / TYPES.length + 0.05;
    const end = -Math.PI / 2 + ((i + 1) * Math.PI * 2) / TYPES.length - 0.05;
    ctx.beginPath();
    ctx.arc(cx, cy, 142, start, end);
    ctx.strokeStyle = type.color;
    ctx.lineWidth = 6;
    ctx.lineCap = 'butt';
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, 121, 0, Math.PI * 2);
  ctx.fillStyle = main.tint;
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,28,23,0.24)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (mainGlyph) ctx.drawImage(mainGlyph, cx - 86, cy - 86, 172, 172);
  ctx.restore();

  line(ctx, 68, 646, 1006, 646, 'rgba(30,28,23,0.24)', 1.2);

  // 左栏：前五名光谱
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  setFont(ctx, 600, 15, SANS);
  drawTracked(ctx, 'THE SPECTRUM / 你的十二系光谱', 68, 684, 1.5);
  ctx.textAlign = 'right';
  ctx.fillStyle = MUTED;
  setFont(ctx, 500, 13, SANS);
  ctx.fillText('按相对占比排序 · TOP 5', 1006, 684);

  const top = result.ranked.slice(0, 5);
  const maxPercent = result.main.percent;
  top.forEach((row, index) => {
    const rowTop = 708 + index * 62;
    const baseline = rowTop + 25;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = MUTED;
    setFont(ctx, 600, 15, SANS);
    ctx.fillText(String(index + 1).padStart(2, '0'), 68, baseline);

    ctx.fillStyle = INK;
    setFont(ctx, 700, 28, SERIF);
    ctx.fillText(row.name, 113, baseline);

    if (index < 2) {
      const label = index === 0 ? '主系' : '辅系';
      const nameWidth = ctx.measureText(row.name).width;
      const chipX = 113 + nameWidth + 12;
      setFont(ctx, 600, 13, SANS);
      const chipWidth = ctx.measureText(label).width + 16;
      ctx.fillStyle = row.tint;
      roundRect(ctx, chipX, baseline - 19, chipWidth, 24, 12);
      ctx.fill();
      ctx.fillStyle = row.color;
      ctx.fillText(label, chipX + 8, baseline - 2);
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = row.color;
    setFont(ctx, 700, 31, SERIF);
    ctx.fillText(`${row.percent}%`, 558, baseline);

    ctx.fillStyle = 'rgba(30,28,23,0.10)';
    roundRect(ctx, 113, rowTop + 40, 445, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = row.color;
    roundRect(ctx, 113, rowTop + 40, Math.max(2, 445 * (row.percent / maxPercent)), 5, 2.5);
    ctx.fill();
  });

  // 右栏：雷达
  drawMiniRadar(ctx, result, 815, 846, 101, 139);

  ctx.textAlign = 'left';
  ctx.fillStyle = MUTED;
  setFont(ctx, 500, 16, SANS);
  ctx.fillText('条长与雷达均以你的最高项为满格；准确份额以数字为准。', 68, 1023);
  ctx.textAlign = 'right';
  ctx.fillText('完整十二系见网页结果页', 1006, 1023);

  line(ctx, 68, 1048, 1006, 1048, 'rgba(30,28,23,0.24)', 1.2);

  // 主系的一句宣言
  ctx.textAlign = 'left';
  ctx.fillStyle = MUTED;
  setFont(ctx, 600, 14, SANS);
  drawTracked(ctx, 'A NOTE TO KEEP / 带走这一句', 68, 1080, 1.8);

  const quote = `“${mainType.creed}”`;
  let quoteSize = 44;
  setFont(ctx, 600, quoteSize, SERIF);
  let quoteLines = wrapText(ctx, quote, 870);
  while (quoteLines.length > 2 && quoteSize > 30) {
    quoteSize -= 2;
    setFont(ctx, 600, quoteSize, SERIF);
    quoteLines = wrapText(ctx, quote, 870);
  }
  quoteLines.forEach((textLine, index) => {
    ctx.fillStyle = INK;
    setFont(ctx, 600, quoteSize, SERIF);
    ctx.fillText(textLine, 68, 1134 + index * (quoteSize + 14));
  });
  const quoteBottom = 1134 + (quoteLines.length - 1) * (quoteSize + 14);
  ctx.fillStyle = MUTED;
  setFont(ctx, 500, 18, SANS);
  ctx.fillText(`— ${main.name} · 你给爱的方式`, 70, quoteBottom + 35);

  // 十二色带
  const ribbonY = 1228;
  const ribbonWidth = 938 / TYPES.length;
  TYPES.forEach((type, index) => {
    ctx.fillStyle = type.color;
    ctx.fillRect(68 + index * ribbonWidth, ribbonY, ribbonWidth + 0.6, 14);
    ctx.fillStyle = MUTED;
    ctx.textAlign = 'left';
    setFont(ctx, 500, 10.5, SANS);
    ctx.fillText(type.index, 68 + index * ribbonWidth, ribbonY + 30);
  });

  line(ctx, 68, 1272, 1006, 1272, 'rgba(30,28,23,0.16)', 1);

  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  setFont(ctx, 600, 19, SERIF);
  ctx.fillText('24 个亲密关系瞬间，12 种情感引力。', 68, 1303);
  ctx.fillStyle = MUTED;
  setFont(ctx, 500, 14, SANS);
  ctx.fillText('仅供娱乐与自我观察 · 独立重制版 · 非官方 · 不构成心理测评', 68, 1328);

  ctx.textAlign = 'right';
  ctx.fillStyle = MUTED;
  setFont(ctx, 500, 13, SANS);
  ctx.fillText(SITE_SHORT, 1006, 1303);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('结果卡生成失败。'));
    }, 'image/png');
  });
}
