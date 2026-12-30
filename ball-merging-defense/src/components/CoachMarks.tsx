// Интерактивное обучение в первом матче: подсказка со стрелкой указывает на настоящий элемент
// (клетка поля, переключатель режима, слот колоды, «Волна сейчас»). Поле фиксированное
// (Engine.startTutorial), волна не начинается, пока обучение идёт. Шаг переключается,
// когда игрок сделал нужное действие (проверяется по состоянию движка или клику), или кнопкой «Дальше».
import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { CELL, GAP, GRID_X, GRID_Y, STAGE_W } from '../game/config';
import type { Engine } from '../game/engine';

interface Step {
  text: string;
  stage: number; // какой интерфейс уже виден: 0 — только стол, 1 — + режим и «Волна», 2 — + колода, 3 — + шапка
  cell?: [number, number]; // клетка поля [строка, столбец]
  selector?: string; // элемент интерфейса
  done?: (g: Engine) => boolean; // действие игрока, после которого шаг закрывается сам
  startWave?: boolean; // шаг начинает бой: таймер первой волны запускается здесь
}

// Первая пара фиксированного поля: клетки [2,3] и [2,4] (см. Engine.startTutorial)
const PAIR_CELL = 2 * 5 + 3;

export const COACH_STAGES = 4;

const STEPS: Step[] = [
  {
    stage: 0,
    text: 'Обучение. Сейчас виден только стол. Остальное появится по шагам.',
  },
  {
    stage: 0,
    cell: [2, 3],
    text: 'Два одинаковых шарика рядом. Нажмите один, затем второй. Оба выстрелят и уйдут на перезарядку.',
    done: (g) => {
      const o = g.grid[PAIR_CELL];
      return !!o && o.cdUntil > g.now;
    },
  },
  {
    stage: 1,
    selector: '[data-mode-toggle]',
    text: 'Переключатель режима. Совмещение: соседи стреляют. Накопление: проведите пальцем через одинаковых соседей, они сольются в один с зарядом. Заряженный шарик остаётся на поле при возврате в «Совмещение».',
    done: (g) => g.mode === 'accumulate',
  },
  {
    stage: 2,
    selector: '[data-deck-slot]',
    text: 'Колода внизу. Нажмите шарик в колоде, его уровень вырастет. Стоит 100 эссенции.',
  },
  {
    stage: 2,
    selector: '[data-wave-now]',
    text: '«Волна сейчас» запускает волну раньше таймера. В обучении волна не запускается. Нажмите «Дальше».',
  },
  {
    stage: 3,
    selector: 'button[title="Пауза"]',
    text: 'Вверху пауза, скорость, звук и справка. Пауза останавливает бой. Дальше объясню сам бой.',
  },
  {
    stage: 3,
    startWave: true,
    text: 'Сейчас начнётся первая волна. Враги идут по дороге вокруг стола к красному выходу. Каждый, кто дойдёт до выхода, забирает одну жизнь.',
  },
  {
    stage: 3,
    text: 'Шарики стреляют парами: выберите два одинаковых рядом, и они выпустят снаряды по врагам на дороге.',
  },
  {
    stage: 3,
    text: 'Заряд. В «Накоплении» соедините одинаковые шарики в один. Заряженный шарик в паре выпускает больше снарядов и бьёт сильнее: каждый уровень заряда сверх первого добавляет снаряд и +25% урона.',
  },
  {
    stage: 3,
    text: 'Каждая пятая волна — босс. Перед ней крутится рулетка. Босс крупный, с большим здоровьем. Если он дойдёт до выхода, забирает пять жизней.',
  },
  {
    stage: 3,
    text: 'Стратегия: заряжайте шарики, которые стреляют по врагам у выхода, и держите заряд на них до сложной волны. Перед боссом проверяйте колоду в «Инвентаре».',
  },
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
  if (step.selector) return document.querySelector<HTMLElement>(step.selector);
  return null;
}

export function CoachMarks({
  game,
  onDone,
  onStage,
}: {
  game: Engine;
  onDone: () => void;
  onStage?: (stage: number) => void;
}) {
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;

  // интерфейс открывается по шагам: родитель показывает элементы до ступени текущего шага
  useEffect(() => {
    if (!step) return;
    onStage?.(step.stage);
    // бой начинается на шаге с флагом startWave: таймер первой волны запускается здесь
    if (step.startWave) game.endTutorial();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i]);

  // шаг, у которого цели нет на экране, пропускаем; шаг с действием закрываем, когда оно сделано
  useEffect(() => {
    if (!step) return;
    const id = window.setInterval(() => {
      if (step.done && step.done(game)) {
        setI((k) => k + 1);
        return;
      }
      const b = measure(step);
      setBox(b);
      if (!b && !last && (step.cell || step.selector)) setI((k) => k + 1);
    }, 120);
    return () => window.clearInterval(id);
  }, [i, step, last, game]);

  // клик по элементу интерфейса двигает шаг дальше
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
