// Интерактивное обучение в первом матче: подсказка со стрелкой указывает на настоящий элемент
// (клетка поля, переключатель режима, слот колоды, «Волна сейчас»). Шаг переключается,
// когда игрок сделал нужное действие, или кнопкой «Дальше».
import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { CELL, GAP, GRID_X, GRID_Y, STAGE_W } from '../game/config';

interface Step {
  text: string;
  cell?: [number, number]; // клетка поля [строка, столбец]
  selector?: string; // элемент интерфейса
}

const STEPS: Step[] = [
  { cell: [2, 3], text: 'Нажмите шарик, затем соседний такой же. Оба выстрелят.' },
  {
    selector: '[data-mode-toggle]',
    text: 'Переключатель режимов. В «Накоплении» проведите пальцем по одинаковым соседям: они сольются в один сильнее. Шарик из трёх и больше остаётся на поле.',
  },
  {
    selector: '[data-deck-slot]',
    text: 'Нажмите шарик в колоде внизу — уровень его типа вырастет. Стоит 100 эссенции.',
  },
  { selector: '[data-wave-now]', text: '«Волна сейчас» запускает волну раньше таймера.' },
  { text: 'Обучение закончено.' },
];

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

// Положение цели на экране; null — цели нет (элемент не найден или шаг без цели)
function measure(step: Step): Box | null {
  if (step.cell) {
    const cv = document.querySelector<HTMLCanvasElement>('canvas[data-board]');
    if (!cv) return null;
    const r = cv.getBoundingClientRect();
    const s = r.width / STAGE_W;
    const [row, col] = step.cell;
    const cx = r.left + (GRID_X + col * (CELL + GAP) + CELL / 2) * s;
    const cy = r.top + (GRID_Y + row * (CELL + GAP) + CELL / 2) * s;
    const size = CELL * s;
    return { x: cx - size / 2, y: cy - size / 2, w: size, h: size };
  }
  if (step.selector) {
    const el = document.querySelector<HTMLElement>(step.selector);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  }
  return null;
}

function targetEl(step: Step): HTMLElement | null {
  if (step.cell) return document.querySelector<HTMLElement>('canvas[data-board]');
  if (step.selector) return document.querySelector<HTMLElement>(step.selector);
  return null;
}

export function CoachMarks({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;

  // шаг, у которого цели нет на экране, пропускаем (например, «Волна сейчас» во время волны)
  useEffect(() => {
    if (!step) return;
    const id = window.setInterval(() => {
      const b = measure(step);
      setBox(b);
      if (!b && !last && (step.cell || step.selector)) setI((k) => k + 1);
    }, 120);
    return () => window.clearInterval(id);
  }, [i, step, last]);

  // действие игрока по цели двигает шаг дальше
  useEffect(() => {
    if (!step) return;
    const el = targetEl(step);
    if (!el) return;
    const onAct = () => window.setTimeout(() => setI((k) => k + 1), 150);
    el.addEventListener('click', onAct);
    return () => el.removeEventListener('click', onAct);
  }, [i, step]);

  if (!step) {
    onDone();
    return null;
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const bw = Math.min(300, vw - 24);
  const next = () => (last ? onDone() : setI((k) => k + 1));

  let bubble: CSSProperties;
  let arrow: ReactNode = null;
  let ring: ReactNode = null;
  if (box) {
    const cx = box.x + box.w / 2;
    const left = Math.min(Math.max(cx - bw / 2, 12), vw - bw - 12);
    const above = box.y > 220;
    ring = (
      <>
        <div
          className="absolute rounded-xl border-2 border-amber-300 animate-ping"
          style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
        />
        <div
          className="absolute rounded-xl border-2 border-amber-300"
          style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
        />
      </>
    );
    if (above) {
      bubble = { left, width: bw, bottom: vh - (box.y - 44) };
      arrow = (
        <div className="absolute animate-bounce text-amber-300" style={{ left: cx - 12, top: box.y - 36 }}>
          <ArrowDown size={24} strokeWidth={3} />
        </div>
      );
    } else {
      bubble = { left, width: bw, top: box.y + box.h + 44 };
      arrow = (
        <div className="absolute animate-bounce text-amber-300" style={{ left: cx - 12, top: box.y + box.h + 10 }}>
          <ArrowUp size={24} strokeWidth={3} />
        </div>
      );
    }
  } else {
    bubble = { left: (vw - bw) / 2, width: bw, top: vh * 0.36 };
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-[70]">
      {ring}
      {arrow}
      <div
        className="pointer-events-auto absolute rounded-2xl border border-amber-300/50 bg-slate-950/95 p-4 text-left shadow-2xl shadow-black/60"
        style={bubble}
      >
        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
          <span>Обучение · {i + 1} из {STEPS.length}</span>
          <button onClick={onDone} className="text-slate-400 underline-offset-2 hover:text-white hover:underline">
            Пропустить
          </button>
        </div>
        <p className="mt-2 text-[14px] leading-snug text-slate-100">{step.text}</p>
        <div className="mt-3 flex justify-end">
          <button
            onClick={next}
            className="min-h-[40px] rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 px-5 text-[14px] font-extrabold text-slate-950 active:scale-95"
          >
            {last ? 'Завершить' : 'Дальше'}
          </button>
        </div>
      </div>
    </div>
  );
}
