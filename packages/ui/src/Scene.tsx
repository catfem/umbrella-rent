import type { WeatherView } from '@ckasa/core';

export type Sky = 'rain' | 'cloud' | 'clear' | 'night';

export function skyFor(w: WeatherView | null, now = Date.now()): { sky: Sky; raining: boolean } {
  const hour = new Date(now + 8 * 3600_000).getUTCHours();
  const raining = w?.rainNow ?? false;
  if (hour >= 18 || hour < 5) return { sky: 'night', raining };
  return { sky: raining ? 'rain' : w && w.rainChance < 40 ? 'clear' : 'cloud', raining };
}

const SKY: Record<Sky, [string, string]> = {
  rain: ['#24464f', '#86a5a8'],
  cloud: ['#3f6b75', '#b9cccb'],
  clear: ['#2f7f94', '#c4dfdf'],
  night: ['#0c2027', '#2c535c'],
};

const arches = (x: number, y: number, n: number, step: number, w: number, h: number) =>
  Array.from({ length: n }, (_, i) => {
    const cx = x + i * step;
    return `M${cx} ${y + h}v${-(h - w / 2)}a${w / 2} ${w / 2} 0 0 1 ${w} 0v${h - w / 2}z`;
  }).join('');

/** The Red House behind the rain. The sky follows the real weather and the hour. */
export function Scene({ sky, raining, className }: { sky: Sky; raining: boolean; className?: string }) {
  const [top, low] = SKY[sky];
  const night = sky === 'night';
  const pane = night ? '#f3c46b' : '#33525a';
  const brick = night ? '#7a2c22' : '#a63d2f';
  const shadow = night ? '#5a1f18' : '#852f24';
  const stone = night ? '#a8a196' : '#ece4d8';
  const id = `sky-${sky}`;
  return (
    <div className={`scene ${className ?? ''}`} style={{ background: top }} aria-hidden="true">
      <svg viewBox="-620 0 2440 560" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            {/* flat at the top, so the page can carry the sky on upwards without a seam */}
            <stop offset=".22" stopColor={top} />
            <stop offset="1" stopColor={low} />
          </linearGradient>
        </defs>
        <rect x="-620" width="2440" height="560" fill={`url(#${id})`} />
        {/* the city, far off */}
        <g fill={night ? '#173740' : '#5d7f86'} opacity={night ? 1 : 0.45}>
          {[[0, 322, 74], [74, 286, 56], [130, 336, 60], [206, 262, 48], [254, 318, 96], [350, 290, 66], [416, 330, 60], [718, 312, 76], [794, 268, 58], [852, 326, 64], [930, 246, 54], [984, 300, 90], [1074, 276, 62], [1136, 318, 64], [1200, 340, 82], [1282, 290, 60], [1342, 326, 90], [1432, 270, 56], [1488, 316, 110], [1598, 296, 62], [1660, 336, 160], [-620, 330, 120], [-500, 290, 66], [-434, 320, 90], [-344, 262, 54], [-290, 308, 96], [-194, 338, 70], [-124, 296, 58], [-66, 326, 66]].map(([x, y, w]) => <path key={x} d={`M${x} ${y}h${w}V482h-${w}z`} />)}
          <path d="M938 246l12-26h14l12 26zM955 190h4v32h-4z" />
        </g>
        {/* trees either side */}
        <g fill={night ? '#12343a' : '#2d5f5c'}>
          <path d="M0 470V372c22-22 52-24 70-4 30-22 66 0 66 34 26 6 30 34 14 50v26z" />
          <path d="M1200 470V356c-26-20-60-14-72 10-34-12-62 14-56 42-24 8-28 34-10 48v22z" />
          <path d="M1190 470V350c26-24 66-16 78 12 30-20 72-2 72 36 30-4 52 18 44 44 40-26 88 0 84 28zM1500 470c-12-46 36-78 72-58 14-40 72-44 90-8 34-10 60 16 54 42l104-20v44z" />
          <path d="M10 470V366c-24-20-58-14-70 12-34-14-66 8-62 40-28 4-36 30-22 52zM-190 470c14-44-34-74-66-54-18-36-72-36-86 4-32-12-62 14-54 50zM-620 470v-66c30-22 72-8 78 26 24-8 46 14 40 40z" />
        </g>
        {/* the wings */}
        <path d="M130 300h940v182H130z" fill={brick} />
        <path d="M118 290h964l-22-26H140z" fill={night ? '#20383e' : '#4d6468'} />
        <path d="M118 288h964v10H118zM130 384h940v8H130zM130 470h940v12H130z" fill={stone} />
        <path d="M130 298h940v12H130zM130 392h940v9H130z" fill={shadow} />
        <path d={arches(158, 318, 7, 46, 28, 58) + arches(738, 318, 7, 46, 28, 58)} fill={pane} />
        <path d={arches(158, 412, 7, 46, 30, 58) + arches(738, 412, 7, 46, 30, 58)} fill={night ? '#c9913f' : '#27434a'} />
        <path d={Array.from({ length: 14 }, (_, i) => `M${(i < 7 ? 158 : 738 - 322) + i * 46 - 4} 377h36v5h-36z`).join('')} fill={stone} />
        {/* the porch in the middle */}
        <path d="M486 482V262l24-14V226c0-50 40-84 90-84s90 34 90 84v22l24 14v220z" fill={brick} />
        <path d="M640 482V160c30 14 50 38 50 66v22l24 14v220z" fill={shadow} />
        <path d="M498 226c0-58 46-96 102-96s102 38 102 96h-14c0-48-38-82-88-82s-88 34-88 82zM478 256h244v11H478zM478 378h244v10H478z" fill={stone} />
        <circle cx="600" cy="204" r="25" fill={stone} />
        <circle cx="600" cy="204" r="19" fill={night ? '#ffe2a6' : '#f7f4ee'} />
        <path d="M600 190v14l9 6" fill="none" stroke="#17262b" strokeWidth="3.500" strokeLinecap="round" />
        <path d={arches(516, 284, 3, 60, 48, 84)} fill={pane} />
        <path d="M556 482v-46a44 44 0 0 1 88 0v46z" fill={stone} />
        <path d="M564 482v-45a36 36 0 0 1 72 0v45z" fill={night ? '#f3c46b' : '#1b3238'} />
        <path d="M504 482v-58a18 18 0 0 1 36 0v58zM660 482v-58a18 18 0 0 1 36 0v58z" fill={night ? '#c9913f' : '#27434a'} />
        {/* wet ground with the building in it */}
        <path d="M-620 482h2440v78H-620z" fill={night ? '#10262c' : raining ? '#46656b' : '#7d9698'} />
        <path d="M150 488h900l-24 26H174zM500 488h200l-10 46H510z" fill={brick} opacity={raining || night ? 0.38 : 0.14} />
        <path d="M564 488h72l-4 40h-64z" fill={night ? '#f3c46b' : stone} opacity=".35" />
      </svg>
      {raining && <i className="rain" />}
      {raining && <i className="rain near" />}
    </div>
  );
}
