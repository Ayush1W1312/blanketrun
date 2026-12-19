// Decorative snowfall on a <canvas>. Pauses when off-screen or the tab is hidden,
// and never runs for people who ask the OS for reduced motion.
import { useEffect, useRef, useState } from 'react';

const STORAGE_KEY = 'blanketrun.snow';

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Snow on/off, remembered per browser. Reduced-motion users start with it off. */
export function useSnowSetting() {
  const [on, setOn] = useState(() => {
    if (prefersReducedMotion()) return false;
    try { return localStorage.getItem(STORAGE_KEY) !== 'off'; } catch { return true; }
  });
  const toggle = () => setOn((v) => {
    const next = !v;
    try { localStorage.setItem(STORAGE_KEY, next ? 'on' : 'off'); } catch { /* private mode */ }
    return next;
  });
  return [on, toggle];
}

export default function Snowfall({ active = true, density = 1, className = '' }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !active) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    let width = 0;
    let height = 0;
    let flakes = [];
    let frame = 0;
    let visible = true;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const makeFlake = (anywhere) => {
      const depth = Math.random(); // 0 = far, 1 = near
      return {
        x: Math.random() * width,
        y: anywhere ? Math.random() * height : -10,
        r: 0.6 + depth * 2.2,
        speed: 0.25 + depth * 0.9,
        drift: (Math.random() - 0.5) * 0.4,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.35 + depth * 0.55,
      };
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(160, (width * height) / 9000) * density);
      flakes = Array.from({ length: count }, () => makeFlake(true));
    };

    const tick = (t) => {
      frame = requestAnimationFrame(tick);
      if (!visible) return;
      ctx.clearRect(0, 0, width, height);
      for (const f of flakes) {
        f.y += f.speed;
        f.x += f.drift + Math.sin(t / 1600 + f.phase) * 0.25;
        if (f.y > height + 6) Object.assign(f, makeFlake(false));
        if (f.x > width + 6) f.x = -6;
        if (f.x < -6) f.x = width + 6;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${f.alpha})`;
        ctx.fill();
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting && !document.hidden; });
    io.observe(canvas);
    const onVis = () => { visible = !document.hidden; };
    document.addEventListener('visibilitychange', onVis);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      ctx.clearRect(0, 0, width, height);
    };
  }, [active, density]);

  return <canvas ref={ref} aria-hidden className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} />;
}
