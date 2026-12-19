import { TYPES } from './data.js';

export function radarAxis(result) {
  const byKey = new Map(result.ranked.map((row) => [row.key, row]));
  return TYPES.map((type, index) => {
    const row = byKey.get(type.key);
    return {
      ...type,
      percent: row?.percent ?? 0,
      angle: -Math.PI / 2 + (index * Math.PI * 2) / TYPES.length,
    };
  });
}

export function radarScaleMax(result) {
  const top = Math.max(0, ...result.ranked.map((row) => row.percent));
  return Math.max(10, Math.ceil((top + Number.EPSILON) / 5) * 5);
}

export function polarPoint(cx, cy, radius, angle) {
  return [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius];
}

export function polygonPoints(points) {
  return points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
}

/** 结果页的矢量雷达。轴的次序固定，形状便于横向比较不同作答的倾向轮廓。 */
export function radarSvg(result) {
  const axis = radarAxis(result);
  const scaleMax = radarScaleMax(result);
  const cx = 280;
  const cy = 255;
  const radius = 140;
  const labelRadius = 190;

  const ringPolygons = [0.25, 0.5, 0.75, 1]
    .map((fraction) => {
      const points = axis.map((item) => polarPoint(cx, cy, radius * fraction, item.angle));
      return `<polygon class="radar-ring${fraction === 1 ? ' radar-ring--outer' : ''}" points="${polygonPoints(points)}" />`;
    })
    .join('');

  const spokes = axis
    .map((item) => {
      const [x, y] = polarPoint(cx, cy, radius, item.angle);
      return `<line class="radar-spoke" x1="${cx}" y1="${cy}" x2="${x.toFixed(2)}" y2="${y.toFixed(2)}" />`;
    })
    .join('');

  const valuePoints = axis.map((item) => {
    const frac = Math.min(1, item.percent / scaleMax);
    const point = polarPoint(cx, cy, radius * frac, item.angle);
    return { ...item, point, frac };
  });

  const shape = `<polygon class="radar-shape" points="${polygonPoints(valuePoints.map((item) => item.point))}" style="--c:${result.main.color}" stroke="${result.main.color}" fill="${result.main.color}" />`;

  const dots = valuePoints
    .filter((item) => item.percent > 0)
    .map((item) => {
      const [x, y] = item.point;
      return `<circle class="radar-dot" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="3.6" style="--dot:${item.color}" />`;
    })
    .join('');

  const labels = axis
    .map((item) => {
      const [x, y] = polarPoint(cx, cy, labelRadius, item.angle);
      const cos = Math.cos(item.angle);
      const sin = Math.sin(item.angle);
      const anchor = Math.abs(cos) < 0.14 ? 'middle' : cos > 0 ? 'start' : 'end';
      const yOffset = sin < -0.9 ? -2 : sin > 0.9 ? 10 : 4;
      const isMain = item.key === result.main.key;
      const isSecond = item.key === result.secondary.key;
      return [
        `<g class="radar-label${isMain ? ' is-main' : ''}${isSecond ? ' is-second' : ''}" data-key="${item.key}">`,
        `<text class="radar-label-name" x="${x.toFixed(1)}" y="${(y + yOffset).toFixed(1)}" text-anchor="${anchor}">${item.name}</text>`,
        `<text class="radar-label-value" x="${x.toFixed(1)}" y="${(y + yOffset + 16).toFixed(1)}" text-anchor="${anchor}" style="--c:${item.color}">${item.percent}%</text>`,
        '</g>',
      ].join('');
    })
    .join('');

  return [
    '<figure class="radar-figure">',
    `<svg class="radar-svg" viewBox="0 0 560 510" role="img" aria-label="你的十二系倾向雷达图。最高项为${result.main.name}，占 ${result.main.percent}%；其次是${result.secondary.name}，占 ${result.secondary.percent}%。完整数值见下方从高到低的列表。">`,
    '<circle class="radar-field" cx="280" cy="255" r="140" />',
    ringPolygons,
    spokes,
    shape,
    dots,
    labels,
    `<circle class="radar-center" cx="${cx}" cy="${cy}" r="2.4" />`,
    '</svg>',
    `<figcaption class="radar-caption">雷达以你的最高项（${scaleMax}%）为满格，用来看形状；准确份额见下方排序。</figcaption>`,
    '</figure>',
  ].join('');
}
