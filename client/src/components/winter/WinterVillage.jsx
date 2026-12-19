// Original illustration: a floating snowy village at night, drawn in SVG (no image files).
// Decorative only (aria-hidden). Animations are CSS classes from index.css and stop under
// prefers-reduced-motion; the moving van is only rendered when `animate` is true.
import { useRef, useState } from 'react';

const K = 1.25; // object scale on the island

export const ROAD = 'M300,212 C284,246 332,266 316,296 S244,330 264,370 S302,420 286,452';

function Cabin({ x, y, s = 1, wall = '#8A5530', side = '#6B3F22', smoke = true, sign }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s * K})`}>
      <ellipse cx="0" cy="8" rx="34" ry="9" fill="#C9D6E6" opacity="0.7" />
      <path d="M-26,-4 L0,8 L0,-18 L-26,-30 Z" fill={wall} />
      <path d="M0,8 L24,-4 L24,-30 L12,-42 L0,-18 Z" fill={side} />
      {/* windows and door glow warm */}
      <path className="window-glow" d="M-21,-11 L-14,-7.5 L-14,-16.5 L-21,-20 Z" fill="#FFC56B" />
      <path className="window-glow" d="M-10,-6 L-4,-3 L-4,-12 L-10,-15 Z" fill="#FFB347" style={{ animationDelay: '1.3s' }} />
      <path d="M8,4 L15,0.5 L15,-12 L8,-8.5 Z" fill="#3B2314" />
      <path d="M9.5,1.5 L13.5,-0.5 L13.5,-9 L9.5,-7 Z" fill="#FFB347" opacity="0.55" />
      <circle className="window-glow" cx="12" cy="-27" r="3.2" fill="#FFD27F" style={{ animationDelay: '0.6s' }} />
      {/* chimney */}
      <rect x="-12" y="-60" width="7" height="14" fill={side} />
      <rect x="-13.5" y="-62" width="10" height="4" rx="1.5" fill="#F4F8FC" />
      {/* snowy roof */}
      <path d="M12,-44 L26,-29 L0,-41 L-14,-56 Z" fill="#DCE6F1" />
      <path d="M-1,-16 L12,-44 L-14,-56 L-30,-29 Z" fill="#F7FAFD" />
      <path d="M-30,-29 L-1,-16 L-1,-13 L-30,-26 Z" fill="#C7D3E3" />
      {smoke && (
        <g fill="#E9EEF6">
          <circle className="smoke" cx="-8.5" cy="-68" r="3.5" />
          <circle className="smoke" cx="-8.5" cy="-68" r="3" style={{ animationDelay: '1.4s' }} />
          <circle className="smoke" cx="-8.5" cy="-68" r="2.6" style={{ animationDelay: '2.8s' }} />
        </g>
      )}
      {sign && (
        <g transform="translate(-40 -2)">
          <rect x="-1" y="-14" width="2" height="16" fill="#4A2E1C" />
          <rect x="-11" y="-24" width="22" height="11" rx="2" fill="#E08E3B" />
          <path d="M-5,-18.5 l3,3 l6,-6" stroke="#0B1426" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </g>
      )}
    </g>
  );
}

function Tree({ x, y, s = 1, lights = false }) {
  const bulbs = ['#F6C453', '#E5604A', '#9AD8C8', '#F7E7B4', '#E08E3B'];
  return (
    <g transform={`translate(${x} ${y}) scale(${s * K})`}>
      <ellipse cx="0" cy="2" rx="14" ry="4" fill="#B9C7D9" opacity="0.6" />
      <rect x="-2.5" y="-8" width="5" height="10" fill="#4A2E1C" />
      <path d="M0,-58 L-13,-34 L13,-34 Z" fill="#1E4A3D" />
      <path d="M0,-46 L-17,-20 L17,-20 Z" fill="#1A4236" />
      <path d="M0,-32 L-21,-6 L21,-6 Z" fill="#163A30" />
      <path d="M0,-58 L-7,-45 L-2,-47 L0,-43 L3,-47 L7,-45 Z" fill="#F4F8FC" />
      <path d="M-17,-20 L-10,-24 L-4,-21 L3,-25 L10,-21 L17,-20 L12,-27 L0,-30 L-12,-27 Z" fill="#EEF3F9" opacity="0.9" />
      <path d="M-21,-6 L-13,-10 L-5,-7 L4,-11 L12,-7 L21,-6 L15,-13 L0,-16 L-15,-13 Z" fill="#EEF3F9" opacity="0.85" />
      {lights && (
        <>
          {[[-8, -38], [6, -32], [-12, -24], [10, -16], [-4, -14], [14, -9], [-16, -9], [2, -26], [-6, -48], [5, -44]].map(([bx, by], i) => (
            <circle key={i} className="twinkle" cx={bx} cy={by} r="1.9" fill={bulbs[i % bulbs.length]} style={{ animationDelay: `${(i * 0.43) % 2.2}s` }} />
          ))}
          <path className="twinkle" d="M0,-68 l2.2,4.6 5,0.7 -3.6,3.5 0.9,5 -4.5,-2.4 -4.5,2.4 0.9,-5 -3.6,-3.5 5,-0.7 Z" fill="#F6C453" />
        </>
      )}
    </g>
  );
}

function Lamp({ x, y, delay = 0 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(1.15)`}>
      <circle className="lamp-glow" cx="0" cy="-30" r="14" fill="url(#wv-lamp)" style={{ animationDelay: `${delay}s` }} />
      <rect x="-1" y="-28" width="2" height="28" fill="#2B3550" />
      <rect x="-3.5" y="-34" width="7" height="7" rx="1.5" fill="#FFD27F" />
      <path d="M-4.5,-34 L0,-38 L4.5,-34 Z" fill="#2B3550" />
    </g>
  );
}

function Campfire({ x, y }) {
  return (
    <g transform={`translate(${x} ${y}) scale(1.2)`}>
      <circle cx="0" cy="-4" r="34" fill="url(#wv-fire)" className="lamp-glow" />
      <rect x="-30" y="-6" width="16" height="4" rx="1" fill="#5A3A24" transform="rotate(18 -22 -4)" />
      <rect x="14" y="-6" width="16" height="4" rx="1" fill="#5A3A24" transform="rotate(-18 22 -4)" />
      <path d="M-8,2 L8,-2 M-8,-2 L8,2" stroke="#4A2E1C" strokeWidth="3" strokeLinecap="round" />
      <path className="flame" d="M0,-18 C5,-11 7,-6 4,-1 C2,1 -2,1 -4,-1 C-7,-6 -4,-11 0,-18 Z" fill="#F6A13A" />
      <path className="flame" d="M0,-11 C3,-7 3,-4 1.5,-1.5 C0.5,-0.5 -0.5,-0.5 -1.5,-1.5 C-3,-4 -2,-7 0,-11 Z" fill="#FFE08A" style={{ animationDelay: '0.2s' }} />
    </g>
  );
}

function Van() {
  return (
    <g>
      <ellipse cx="0" cy="5" rx="17" ry="4" fill="#0B1426" opacity="0.25" />
      <path d="M-15,2 L-15,-12 L4,-12 L10,-6 L15,-5 L15,2 Z" fill="#EADBC3" />
      <path d="M5,-11 L9,-6.5 L5,-6.5 Z" fill="#7FA6C9" />
      <rect x="-12" y="-9.5" width="13" height="5" rx="1" fill="#E08E3B" />
      <circle cx="-9" cy="2.5" r="3" fill="#1B2338" />
      <circle cx="9" cy="2.5" r="3" fill="#1B2338" />
      <circle cx="15" cy="-2" r="1.6" fill="#FFF1C2" />
      <path d="M16,-3 L34,-9 L34,5 Z" fill="#FFF1C2" opacity="0.16" />
    </g>
  );
}

const TREES = [
  [110, 300, 0.9], [135, 352, 1], [160, 250, 0.8], [95, 335, 0.7], [250, 252, 0.72], [372, 236, 0.75],
  [540, 282, 0.85], [565, 322, 0.7], [560, 380, 0.95], [520, 422, 0.8], [150, 418, 0.85], [342, 440, 0.75],
  [395, 440, 0.7], [240, 432, 0.7], [205, 236, 0.65], [438, 236, 0.62],
];

export default function WinterVillage({ animate = true, className = '' }) {
  const wrap = useRef(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const onMove = (e) => {
    if (!animate || !wrap.current) return;
    const r = wrap.current.getBoundingClientRect();
    setTilt({ x: ((e.clientY - r.top) / r.height - 0.5) * -6, y: ((e.clientX - r.left) / r.width - 0.5) * 8 });
  };

  // Painter's order: everything sorted by its base y so nearer objects overlap farther ones.
  const items = [
    ...TREES.map(([x, y, s]) => ({ y, el: <Tree key={`t${x}-${y}`} x={x} y={y} s={s} /> })),
    { y: 290, el: <Cabin key="c1" x={190} y={290} s={0.95} /> },
    { y: 252, el: <Cabin key="c2" x={482} y={252} s={0.8} wall="#94603A" side="#73472A" /> },
    { y: 346, el: <Cabin key="c3" x={520} y={346} s={0.9} /> },
    { y: 396, el: <Cabin key="c4" x={200} y={396} s={1} wall="#9A6238" /> },
    { y: 410, el: <Cabin key="c5" x={452} y={410} s={1} /> },
    { y: 306, el: <Cabin key="shelter" x={412} y={306} s={1.45} wall="#A06A3E" side="#7B4C2B" sign /> },
    { y: 344, el: <Tree key="xmas" x={348} y={344} s={1.15} lights /> },
    { y: 392, el: <Campfire key="fire" x={372} y={392} /> },
    { y: 262, el: <Lamp key="l1" x={330} y={262} /> },
    { y: 352, el: <Lamp key="l2" x={250} y={352} delay={0.8} /> },
    { y: 430, el: <Lamp key="l3" x={308} y={430} delay={1.6} /> },
    { y: 330, el: <Lamp key="l4" x={470} y={330} delay={0.4} /> },
  ].sort((a, b) => a.y - b.y);

  return (
    <div
      ref={wrap}
      onMouseMove={onMove}
      onMouseLeave={() => setTilt({ x: 0, y: 0 })}
      className={`relative [perspective:1200px] ${className}`}
    >
      <div className="transition-transform duration-300 ease-out" style={{ transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }}>
        <svg viewBox="24 40 592 520" aria-hidden className="h-auto w-full overflow-visible">
          <defs>
            <linearGradient id="wv-rock" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#5A6A92" />
              <stop offset="0.55" stopColor="#36446A" />
              <stop offset="1" stopColor="#1E2842" />
            </linearGradient>
            <linearGradient id="wv-snow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#F5F8FC" />
              <stop offset="1" stopColor="#D5E0EE" />
            </linearGradient>
            <radialGradient id="wv-lamp">
              <stop offset="0" stopColor="#FFD27F" stopOpacity="0.75" />
              <stop offset="1" stopColor="#FFD27F" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="wv-fire">
              <stop offset="0" stopColor="#F6A13A" stopOpacity="0.55" />
              <stop offset="1" stopColor="#F6A13A" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="wv-under">
              <stop offset="0" stopColor="#E08E3B" stopOpacity="0.55" />
              <stop offset="1" stopColor="#E08E3B" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="wv-aurora-a" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#3DDC97" stopOpacity="0" />
              <stop offset="0.5" stopColor="#3DDC97" stopOpacity="0.55" />
              <stop offset="1" stopColor="#7C5CFF" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="wv-aurora-b" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#7C5CFF" stopOpacity="0" />
              <stop offset="0.55" stopColor="#A78BFA" stopOpacity="0.45" />
              <stop offset="1" stopColor="#3DDC97" stopOpacity="0" />
            </linearGradient>
            <filter id="wv-blur" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="14" /></filter>
            <filter id="wv-soft" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="6" /></filter>
          </defs>

          {/* sky: aurora, stars, clouds */}
          <g filter="url(#wv-blur)">
            <path className="aurora" d="M80,120 C200,40 320,150 440,70 S600,90 640,50 L640,110 C560,150 470,120 420,150 S220,120 80,170 Z" fill="url(#wv-aurora-a)" />
            <path className="aurora" style={{ animationDelay: '3s' }} d="M140,60 C260,10 360,90 470,30 S600,40 640,10 L640,60 C560,90 480,70 420,100 S260,80 140,110 Z" fill="url(#wv-aurora-b)" />
          </g>
          {[[60, 60], [120, 30], [210, 90], [520, 40], [590, 120], [470, 140], [30, 180], [610, 220], [160, 150], [380, 20]].map(([sx, sy], i) => (
            <circle key={i} className="twinkle" cx={sx} cy={sy} r={i % 3 ? 1.1 : 1.6} fill="#fff" style={{ animationDelay: `${i * 0.5}s` }} />
          ))}
          <g fill="#5B6B8C" opacity="0.55" filter="url(#wv-soft)">
            <ellipse cx="110" cy="200" rx="60" ry="16" />
            <ellipse cx="560" cy="185" rx="70" ry="18" />
          </g>

          {/* island underside */}
          <ellipse cx="320" cy="470" rx="230" ry="80" fill="url(#wv-under)" />
          <path d="M40,322 C60,400 150,440 230,470 C270,500 300,540 330,548 C360,536 380,500 420,476 C500,444 590,400 602,322 Z" fill="url(#wv-rock)" />
          <path d="M80,370 C160,410 260,430 330,436 C420,430 510,404 570,368" fill="none" stroke="#4A5A80" strokeWidth="2" opacity="0.5" />
          <path d="M150,428 C230,456 300,470 340,472 C400,468 460,452 510,424" fill="none" stroke="#4A5A80" strokeWidth="2" opacity="0.4" />
          <path d="M260,482 C300,500 340,504 380,496" fill="none" stroke="#4A5A80" strokeWidth="2" opacity="0.35" />
          {[[120, 392], [470, 452], [215, 448], [540, 392]].map(([ix, iy], i) => (
            <path key={i} d={`M${ix - 6},${iy} L${ix},${iy + 16} L${ix + 6},${iy} Z`} fill="#CFE0F0" opacity="0.6" />
          ))}

          {/* snowy top */}
          <ellipse cx="320" cy="330" rx="284" ry="130" fill="#C3D0E2" />
          <ellipse cx="320" cy="320" rx="282" ry="128" fill="url(#wv-snow)" />

          {/* mountains at the back */}
          <path d="M200,232 L262,150 L300,190 L338,118 L398,196 L430,170 L478,232 Z" fill="#7F92B4" />
          <path d="M262,150 L248,170 L262,166 L274,176 L284,170 Z M338,118 L320,148 L336,142 L350,156 L362,146 Z M430,170 L420,184 L432,182 L442,188 Z" fill="#F4F8FC" />
          <path d="M200,232 C260,214 400,212 478,232 C420,246 270,246 200,232 Z" fill="#E8EEF6" />

          {/* road with tyre tracks */}
          <path d={ROAD} fill="none" stroke="#C3CFDF" strokeWidth="26" strokeLinecap="round" />
          <path d={ROAD} fill="none" stroke="#A9B8CC" strokeWidth="1.5" strokeDasharray="5 7" transform="translate(-5 0)" />
          <path d={ROAD} fill="none" stroke="#A9B8CC" strokeWidth="1.5" strokeDasharray="5 7" transform="translate(5 0)" />

          {/* fence and parcels */}
          <g stroke="#6B4A33" strokeWidth="2.2" strokeLinecap="round">
            <path d="M150,440 L210,456" />
            {[150, 162, 174, 186, 198, 210].map((fx, i) => <path key={fx} d={`M${fx},${440 + i * 3.2 - 8} L${fx},${440 + i * 3.2 + 4}`} />)}
          </g>
          <g>
            <rect x="232" y="404" width="12" height="10" fill="#B8865A" /><path d="M232,404 L244,404 L248,401 L236,401 Z" fill="#D2A272" />
            <rect x="476" y="420" width="10" height="9" fill="#B8865A" /><rect x="486" y="423" width="8" height="6" fill="#A0744D" />
          </g>

          {items.map((i) => i.el)}

          {animate ? (
            <g transform="scale(1)">
              <g transform="scale(1.25)"><Van /></g>
              <animateMotion dur="16s" repeatCount="indefinite" path={ROAD} keyPoints="0;1" keyTimes="0;1" calcMode="linear" />
              <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.08;0.9;1" dur="16s" repeatCount="indefinite" />
            </g>
          ) : (
            <g transform="translate(266 372) scale(1.25)"><Van /></g>
          )}
        </svg>
      </div>
    </div>
  );
}
