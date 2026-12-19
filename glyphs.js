// 十二系的手绘感线性符号。所有图形均为这个项目原创绘制。

function star(cx, cy, outer, inner, points, rotation = -Math.PI / 2) {
  const pts = [];
  for (let i = 0; i < points * 2; i += 1) {
    const angle = rotation + (i * Math.PI) / points;
    const radius = i % 2 === 0 ? outer : inner;
    pts.push(`${(cx + Math.cos(angle) * radius).toFixed(2)} ${(cy + Math.sin(angle) * radius).toFixed(2)}`);
  }
  return `M${pts.join(' L')} Z`;
}

export const GLYPH_SHAPES = {
  orbit: `
    <circle cx="24" cy="24" r="5.1"/>
    <ellipse cx="24" cy="24" rx="19.4" ry="8" transform="rotate(-31 24 24)"/>
    <path d="M6.8 29.8c4 7.2 12.5 12 21.8 12.8" opacity=".35"/>
    <circle cx="39.7" cy="13.5" r="2.25" fill="currentColor" stroke="none"/>
  `,
  float: `
    <circle cx="24" cy="12.3" r="4.6"/>
    <path d="M4 26.4c4-4 8-4 12 0s8 4 12 0 8-4 12 0 4 4 4 0"/>
    <path d="M4 35c4-4 8-4 12 0s8 4 12 0 8-4 12 0 4 4 4 0" opacity=".52"/>
    <path d="M15.5 19.5c2.8-2.9 5.6-2.9 8.5 0s5.6 2.9 8.5 0" opacity=".68"/>
  `,
  signal: `
    <circle cx="8.2" cy="24" r="2.8" fill="currentColor" stroke="none"/>
    <path d="M15.2 16.4a12.2 12.2 0 0 1 0 15.2"/>
    <path d="M22.7 9.7a22.8 22.8 0 0 1 0 28.6"/>
    <path d="M30.5 2.6a34 34 0 0 1 0 42.8"/>
    <circle cx="8.2" cy="24" r="5.6" opacity=".22"/>
  `,
  tide: `
    <circle cx="24" cy="7.7" r="2.8" fill="currentColor" stroke="none"/>
    <path d="M4 21.5c4-4 8-4 12 0s8 4 12 0 8-4 12 0 4 4 4 0"/>
    <path d="M4 29.5c4-4 8-4 12 0s8 4 12 0 8-4 12 0 4 4 4 0" opacity=".7"/>
    <path d="M4 37.5c4-4 8-4 12 0s8 4 12 0 8-4 12 0 4 4 4 0" opacity=".42"/>
  `,
  crescent: `
    <path d="M31 5.5A18.5 18.5 0 1 0 43.1 27.6 15 15 0 0 1 31 5.5Z"/>
    <path d="M37 9.5l1.4 4.2 4.2 1.4-4.2 1.4L37 20.7l-1.4-4.2-4.2-1.4 4.2-1.4Z" fill="currentColor" stroke="none"/>
    <circle cx="10.3" cy="13" r="1.1" fill="currentColor" stroke="none"/>
  `,
  burst: `
    <path d="${star(24, 24, 21.5, 8.8, 8)}"/>
    <circle cx="24" cy="24" r="2.1" fill="currentColor" stroke="none"/>
    <path d="M5.5 5.5 9 9M42.5 5.5 39 9M5.5 42.5 9 39M42.5 42.5 39 39" opacity=".42"/>
  `,
  cloud: `
    <path d="M13.3 31a6.7 6.7 0 0 1-1.3-13.2A10 10 0 0 1 31.2 16a8 8 0 0 1 4.3 15H13.3Z"/>
    <path d="M17.5 35.2 16 40.3"/>
    <path d="M24 35.2 22.5 40.3"/>
    <path d="M30.5 35.2 29 40.3"/>
    <path d="M14 22.8c1.4-3 4-4.3 7-3.8" opacity=".45"/>
  `,
  chevron: `
    <path d="M17.5 9.5 6.5 24l11 14.5"/>
    <path d="M30.5 9.5 41.5 24l-11 14.5"/>
    <path d="M24 17v4.5M24 27v4.5" opacity=".55"/>
    <circle cx="24" cy="24" r="1.35" fill="currentColor" stroke="none"/>
  `,
  compass: `
    <circle cx="24" cy="24" r="18.7"/>
    <path d="M24 6.5 28.1 19.9 41.5 24 28.1 28.1 24 41.5 19.9 28.1 6.5 24 19.9 19.9Z"/>
    <path d="M24 17.7 27.4 24 24 30.3 20.6 24Z" fill="currentColor" stroke="none"/>
    <circle cx="24" cy="6.5" r="1.3" fill="currentColor" stroke="none"/>
  `,
  shield: `
    <path d="M24 4.5 38.5 9.7v12.7c0 8.7-5.7 15.4-14.5 19.6-8.8-4.2-14.5-10.9-14.5-19.6V9.7Z"/>
    <path d="M16.8 23.3 22 28.5 31.5 17.8"/>
    <path d="M10.3 13.8 24 9.1l13.7 4.7" opacity=".35"/>
  `,
  rings: `
    <circle cx="17.4" cy="24" r="10.2"/>
    <circle cx="30.6" cy="24" r="10.2"/>
    <path d="M24 18.2 26.2 22l4.3 2-4.3 2L24 29.8 21.8 26l-4.3-2 4.3-2Z" fill="currentColor" stroke="none"/>
  `,
  sparkle: `
    <path d="M21.5 4.6c1.7 11 5.5 14.8 16.5 16.5-11 1.7-14.8 5.5-16.5 16.5-1.7-11-5.5-14.8-16.5-16.5 11-1.7 14.8-5.5 16.5-16.5Z"/>
    <path d="M38.2 7.5c.8 5.4 2.5 7.1 7.9 7.9-5.4.8-7.1 2.5-7.9 7.9-.8-5.4-2.5-7.1-7.9-7.9 5.4-.8 7.1-2.5 7.9-7.9Z" fill="currentColor" stroke="none"/>
    <circle cx="10.2" cy="38.1" r="1.8" fill="currentColor" stroke="none"/>
  `,
};

/**
 * 在页面中嵌入一枚矢量符号。
 * `label` 为空时由相邻文字承担语义；不为空时作为独立图像朗读。
 */
export function glyphSvg(name, { className = 'glyph', label = '' } = {}) {
  const shape = GLYPH_SHAPES[name] ?? GLYPH_SHAPES.orbit;
  const accessibility = label
    ? `role="img" aria-label="${String(label).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')}"`
    : 'aria-hidden="true"';
  return `<svg class="${className}" viewBox="0 0 48 48" ${accessibility} focusable="false">${shape}</svg>`;
}

/** 供画布绘制使用：把符号变成带确定颜色的 SVG 图片。 */
export function glyphDataUrl(name, color, size = 480) {
  const shape = (GLYPH_SHAPES[name] ?? GLYPH_SHAPES.orbit).replaceAll('currentColor', color);
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">`,
    shape,
    '</svg>',
  ].join('');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function loadGlyphImage(name, color, size = 480) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('符号加载失败'));
    image.src = glyphDataUrl(name, color, size);
  });
}
