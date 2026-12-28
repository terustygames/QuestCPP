// Фон главного меню: янтарные светящиеся шары с лицами живут по своим орбитам.
// Алгоритм: у каждого шарика собственный радиус орбиты (пружина к нему), касательный «ветер»
// закручивает движение, попарные столкновения раздвигают шарики и обмениваются импульсом,
// курсор притягивает шарики в радиусе, клик — взрыв с искрами, глаза смотрят на курсор,
// шарики моргают в случайные моменты, рядом летающие шарики соединяются тонкими линиями.
import { useEffect, useRef } from 'react';
// Янтарная палитра: светлое ядро, тёплый край, тёмная кромка
const PALETTE = [
  { color: '#fbbf24', dark: '#8a4b0b' },
  { color: '#fde68a', dark: '#a16207' },
  { color: '#f59e0b', dark: '#78350f' },
];

interface Orb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number; // радиус тела
  R: number; // радиус своей орбиты
  color: string;
  dark: string;
  blinkAt: number;
  blinkUntil: number;
  phase: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

const PULL_RANGE = 240; // радиус притяжения курсора
const BURST_RANGE = 300; // радиус взрыва по клику
const MAX_SPEED = 360;

export function MenuBackground({ animated = true }: { animated?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let w = 0;
    let h = 0;
    let dpr = 1;
    let orbs: Orb[] = [];
    let sparks: Spark[] = [];
    const ptr = { x: 0, y: 0, on: false };
    let raf = 0;
    let last = performance.now();
    let clock = 0;

    const seed = () => {
      const n = Math.min(30, Math.max(12, Math.round((w * h) / 30000)));
      const minSide = Math.min(w, h);
      orbs = Array.from({ length: n }, (_, i) => {
        const pal = PALETTE[i % PALETTE.length];
        const R = minSide * (0.18 + Math.random() * 0.36);
        return {
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 80,
          vy: (Math.random() - 0.5) * 80,
          r: 14 + Math.random() * 12,
          R,
          color: pal.color,
          dark: pal.dark,
          blinkAt: 1 + Math.random() * 3,
          blinkUntil: 0,
          phase: Math.random() * Math.PI * 2,
        };
      });
    };

    const resize = () => {
      const box = cv.parentElement?.getBoundingClientRect();
      w = box?.width ?? window.innerWidth;
      h = box?.height ?? window.innerHeight;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      cv.style.width = `${w}px`;
      cv.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (orbs.length === 0) seed();
      for (const o of orbs) {
        o.x = Math.min(Math.max(o.x, o.r), w - o.r);
        o.y = Math.min(Math.max(o.y, o.r), h - o.r);
      }
    };

    const localPoint = (e: PointerEvent) => {
      const rect = cv.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const onMove = (e: PointerEvent) => {
      const p = localPoint(e);
      ptr.x = p.x;
      ptr.y = p.y;
      ptr.on = true;
    };

    const onLeave = (e: PointerEvent) => {
      if (e.relatedTarget === null) ptr.on = false;
    };

    const onDown = (e: PointerEvent) => {
      const p = localPoint(e);
      // взрыв: шарики в радиусе отлетают от точки клика, вокруг появляются искры
      for (const o of orbs) {
        const dx = o.x - p.x;
        const dy = o.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d > BURST_RANGE || d === 0) continue;
        const k = (1 - d / BURST_RANGE) * 620;
        o.vx += (dx / d) * k;
        o.vy += (dy / d) * k;
      }
      const near = orbs.find((o) => Math.hypot(o.x - p.x, o.y - p.y) < BURST_RANGE) ?? orbs[0];
      const color = near ? near.color : '#fde68a';
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + Math.random() * 0.3;
        const s = 140 + Math.random() * 220;
        sparks.push({ x: p.x, y: p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.6 + Math.random() * 0.4, color });
      }
    };

    const step = (dt: number) => {
      clock += dt;
      const t = clock;
      // центры орбит медленно дрейфуют, поэтому движение не повторяется
      const cx0 = w / 2 + Math.sin(t * 0.21) * w * 0.18;
      const cy0 = h * 0.42 + Math.cos(t * 0.27) * h * 0.1;

      for (const o of orbs) {
        const dx = cx0 - o.x;
        const dy = cy0 - o.y;
        const d = Math.hypot(dx, dy) + 0.001;
        // пружина к своей орбите и касательный ветер, который закручивает движение
        const radial = 1.2 * (d - o.R);
        let ax = (dx / d) * radial - (dy / d) * 26;
        let ay = (dy / d) * radial + (dx / d) * 26;
        if (ptr.on) {
          const px = ptr.x - o.x;
          const py = ptr.y - o.y;
          const pd = Math.hypot(px, py);
          if (pd < PULL_RANGE && pd > 0.001) {
            const k = 900 * (1 - pd / PULL_RANGE) ** 2;
            ax += (px / pd) * k;
            ay += (py / pd) * k;
          }
        }
        o.vx += ax * dt;
        o.vy += ay * dt;
        o.vx *= 1 - 0.5 * dt;
        o.vy *= 1 - 0.5 * dt;
        const sp = Math.hypot(o.vx, o.vy);
        if (sp > MAX_SPEED) {
          o.vx = (o.vx / sp) * MAX_SPEED;
          o.vy = (o.vy / sp) * MAX_SPEED;
        }
        o.x += o.vx * dt;
        o.y += o.vy * dt;
        if (o.x < o.r) {
          o.x = o.r;
          o.vx = Math.abs(o.vx) * 0.8;
        } else if (o.x > w - o.r) {
          o.x = w - o.r;
          o.vx = -Math.abs(o.vx) * 0.8;
        }
        if (o.y < o.r) {
          o.y = o.r;
          o.vy = Math.abs(o.vy) * 0.8;
        } else if (o.y > h - o.r) {
          o.y = h - o.r;
          o.vy = -Math.abs(o.vy) * 0.8;
        }
        if (t >= o.blinkAt) {
          o.blinkUntil = t + 0.12;
          o.blinkAt = t + 2 + Math.random() * 3;
        }
      }

      // столкновения: раздвигаем и обмениваемся импульсом вдоль линии центров
      for (let i = 0; i < orbs.length; i++) {
        for (let j = i + 1; j < orbs.length; j++) {
          const a = orbs[i];
          const b = orbs[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 0.001;
          const min = a.r + b.r + 2;
          if (d >= min) continue;
          const nx = dx / d;
          const ny = dy / d;
          const overlap = (min - d) / 2;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
          const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (rel < 0) {
            a.vx += nx * rel * 0.5;
            a.vy += ny * rel * 0.5;
            b.vx -= nx * rel * 0.5;
            b.vy -= ny * rel * 0.5;
          }
        }
      }

      sparks = sparks.filter((s) => s.life > 0);
      for (const s of sparks) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= 0.92;
        s.vy *= 0.92;
        s.life -= dt;
      }
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);

      // тонкие линии между близкими шариками
      ctx.lineWidth = 1;
      for (let i = 0; i < orbs.length; i++) {
        for (let j = i + 1; j < orbs.length; j++) {
          const a = orbs[i];
          const b = orbs[j];
          const d = Math.hypot(b.x - a.x, b.y - a.y);
          if (d > 130) continue;
          ctx.strokeStyle = `rgba(251,191,36,${(1 - d / 130) * 0.22})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }

      for (const o of orbs) {
        // свечение
        const glow = ctx.createRadialGradient(o.x, o.y, o.r * 0.6, o.x, o.y, o.r * 2.4);
        glow.addColorStop(0, o.color + '55');
        glow.addColorStop(1, o.color + '00');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r * 2.4, 0, Math.PI * 2);
        ctx.fill();

        // тело с бликом
        const body = ctx.createRadialGradient(o.x - o.r * 0.35, o.y - o.r * 0.4, o.r * 0.1, o.x, o.y, o.r);
        body.addColorStop(0, '#ffffff');
        body.addColorStop(0.25, o.color);
        body.addColorStop(1, o.dark);
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
        ctx.fill();

        // глаза: зрачки смотрят на курсор, а без курсора — по направлению движения
        const lookX = ptr.on ? ptr.x - o.x : o.vx;
        const lookY = ptr.on ? ptr.y - o.y : o.vy;
        const ld = Math.hypot(lookX, lookY) || 1;
        const px = (lookX / ld) * o.r * 0.1;
        const py = (lookY / ld) * o.r * 0.1;
        const blink = clock < o.blinkUntil;
        for (const sx of [-0.36, 0.36]) {
          const ex = o.x + sx * o.r;
          const ey = o.y - 0.08 * o.r;
          if (blink) {
            ctx.strokeStyle = 'rgba(15,23,42,0.9)';
            ctx.lineWidth = Math.max(1.5, o.r * 0.1);
            ctx.beginPath();
            ctx.moveTo(ex - o.r * 0.14, ey);
            ctx.lineTo(ex + o.r * 0.14, ey);
            ctx.stroke();
          } else {
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(ex, ey, o.r * 0.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(15,23,42,0.95)';
            ctx.beginPath();
            ctx.arc(ex + px, ey + py, o.r * 0.1, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        // улыбка
        ctx.strokeStyle = 'rgba(15,23,42,0.85)';
        ctx.lineWidth = Math.max(1.5, o.r * 0.09);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(o.x, o.y + o.r * 0.12, o.r * 0.34, 0.2 * Math.PI, 0.8 * Math.PI);
        ctx.stroke();
      }

      for (const s of sparks) {
        ctx.globalAlpha = Math.max(0, s.life);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    const frame = (now: number) => {
      const dt = Math.min(1 / 30, (now - last) / 1000);
      last = now;
      step(dt);
      draw();
      raf = requestAnimationFrame(frame);
    };

    resize();
    const ro = new ResizeObserver(resize);
    if (cv.parentElement) ro.observe(cv.parentElement);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerout', onLeave);

    if (reduce || !animated) {
      // без движения: один кадр, фон статичный
      step(0);
      draw();
    } else {
      raf = requestAnimationFrame(frame);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerout', onLeave);
    };
  }, [animated]);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 z-[1]" />;
}
