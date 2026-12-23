/** Mixes a hex colour towards black (k < 0) or white (k > 0). */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const to = k < 0 ? 0 : 255;
  const f = Math.abs(k);
  const c = [16, 8, 0].map((s) => Math.round(((n >> s) & 255) * (1 - f) + to * f));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export interface UmbrellaProps {
  color: string;
  /** Bigger, with the second canopy of the storm model */
  storm?: boolean;
  /** Shows the locator pod under the collar */
  beacon?: boolean;
  className?: string;
}

/** Open, seen from the front: the dome over somebody's head. */
export function OpenUmbrella({ color, className }: { color: string; className?: string }) {
  const dark = shade(color, -0.22);
  return (
    <svg viewBox="0 0 640 420" className={className} aria-hidden="true">
      <path d="M320 214v176a30 30 0 0 1-60 0v-8" fill="none" stroke="#3b2c24" strokeWidth="15" strokeLinecap="round" />
      <path d="M320 214v96" stroke="#9aa7aa" strokeWidth="9" />
      <path d="M316 14h8l3 26h-14z" fill="#9aa7aa" />
      <path d="M20 252C36 124 160 36 320 34s284 90 300 218c-30-28-78-28-104-2-28-26-72-26-98 0-26-26-72-26-98 0-26-26-72-26-98 0-26-26-70-26-98 0-26-26-74-26-104 2z" fill={color} />
      <path d="M320 34c160 2 284 90 300 218-30-28-78-28-104-2C500 150 420 60 320 34z" fill={shade(color, -0.36)} />
      <path d="M320 34c100 26 180 116 196 216-28-26-72-26-98 0C412 150 380 70 320 34zM320 34c-60 36-92 116-98 216 26-26 72-26 98 0z" fill={dark} />
      <path d="M58 208C88 128 170 70 262 54" fill="none" stroke={shade(color, 0.35)} strokeWidth="7" strokeLinecap="round" />
    </svg>
  );
}

/** A folded umbrella hanging by its collar, exactly as it hangs in the station. Light comes from the left. */
export function Umbrella({ color, storm = false, beacon = false, className }: UmbrellaProps) {
  const dark = shade(color, -0.28);
  const deep = shade(color, -0.45);
  const lit = shade(color, 0.22);
  const w = storm ? 21 : 16;
  return (
    <svg viewBox="0 0 80 300" className={className} aria-hidden="true">
      {/* handle and shaft */}
      <path d="M40 74V26a13 13 0 0 1 26 0v7" fill="none" stroke="#3b2c24" strokeWidth="8.5" strokeLinecap="round" />
      <path d="M38 70V26a15 15 0 0 1 15-15" fill="none" stroke="#7d6353" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M40 60v38" stroke="#8d9a9d" strokeWidth="4" />
      {/* collar: the part the station holds */}
      <rect x="31" y="66" width="18" height="4" rx="1.5" fill={deep} />
      <rect x="26" y="69" width="28" height="19" rx="4" fill={color} />
      <path d="M43 69h7a4 4 0 0 1 4 4v11a4 4 0 0 1-4 4h-7z" fill={dark} />
      <circle cx="35" cy="78.5" r="5" fill="none" stroke={lit} strokeWidth="1.6" />
      {beacon && (
        <g>
          <rect x="30" y="91" width="20" height="9" rx="4.5" fill={deep} />
          <circle cx="40" cy="95.5" r="1.9" fill="#8ff0c0" />
        </g>
      )}
      {/* folded canopy: narrow at the collar, full below it, running down to the tip */}
      <path d={`M37 103h6C${46 + w * 0.5} 112 ${40 + w} 122 ${40 + w} 142C${40 + w} 176 47 232 43 266h-6C33 232 ${40 - w} 176 ${40 - w} 142C${40 - w} 122 ${34 - w * 0.5} 112 37 103z`} fill={color} />
      <path d={`M41 103h2C${46 + w * 0.5} 112 ${40 + w} 122 ${40 + w} 142C${40 + w} 176 47 232 43 266h-2C46 224 ${43 + w * 0.3} 176 ${43 + w * 0.3} 142C${43 + w * 0.3} 124 45 112 41 103z`} fill={dark} />
      <path d={`M${36 - w * 0.25} 116C${40 - w * 0.62} 128 ${40 - w * 0.62} 138 ${40 - w * 0.6} 148C${40 - w * 0.55} 186 35 226 38 258`} fill="none" stroke={lit} strokeWidth="1.8" strokeLinecap="round" opacity=".8" />
      {storm && (
        <g>
          <path d={`M37 103h6C${48 + w * 0.5} 109 ${44 + w} 118 ${45 + w} 130C${40 + w * 0.7} 137 ${40 - w * 0.7} 137 ${35 - w} 130C${36 - w} 118 ${32 - w * 0.5} 109 37 103z`} fill={shade(color, 0.1)} />
          <path d={`M41 103h2C${48 + w * 0.5} 109 ${44 + w} 118 ${45 + w} 130C${40 + w * 0.7} 134 ${44 + w * 0.3} 135 ${42 + w * 0.3} 135C${44 + w * 0.3} 120 45 110 41 103z`} fill={dark} />
        </g>
      )}
      {/* strap */}
      <path d={`M${40 - w * 0.93} 168C${40 - w * 0.4} 174 ${40 + w * 0.4} 174 ${40 + w * 0.93} 168l-1 8C${40 + w * 0.4} 181 ${40 - w * 0.4} 181 ${41 - w * 0.93} 176z`} fill={deep} />
      <path d="M39 262h2.6l-.6 24h-1.6z" fill="#8d9a9d" />
    </svg>
  );
}
