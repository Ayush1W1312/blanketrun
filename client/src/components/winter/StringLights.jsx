// A drooping string of warm fairy lights. Purely decorative; twinkle stops under reduced motion (CSS).
const COLORS = ['#F6C453', '#E08E3B', '#F7E7B4', '#E5604A', '#9AD8C8'];

export default function StringLights({ count = 22, className = '' }) {
  const step = 1000 / (count - 1);
  const sag = (x) => 14 + 12 * Math.sin((x / 1000) * Math.PI * 3) ** 2; // three gentle loops
  const points = Array.from({ length: count }, (_, i) => {
    const x = i * step;
    return { x, y: sag(x) };
  });
  const wire = points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${(p.y - 4).toFixed(1)}`).join(' ');
  return (
    <svg aria-hidden viewBox="0 0 1000 44" preserveAspectRatio="none" className={`pointer-events-none h-10 w-full ${className}`}>
      <path d={wire} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
      {points.map((p, i) => {
        const c = COLORS[i % COLORS.length];
        return (
          <g key={i} className="string-light" style={{ animationDelay: `${(i * 0.37) % 2.4}s`, color: c }}>
            <ellipse cx={p.x} cy={p.y + 3} rx="7" ry="9" fill={c} opacity="0.22" />
            <ellipse cx={p.x} cy={p.y + 3} rx="3" ry="4.4" fill={c} />
          </g>
        );
      })}
    </svg>
  );
}
