// Указатели на главном меню при первом входе: что где находится и куда нажимать.
// Меню полностью работает под подсказками (пропускают нажатия). Шаг без найденной кнопки пропускается.
import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';

const KEY = 'orbital_menu_tour_v1';

export function isMenuTourDone(): boolean {
  try {
    return window.localStorage.getItem(KEY) === '1';
  } catch {
    return true;
  }
}

export function markMenuTourDone(): void {
  try {
    window.localStorage.setItem(KEY, '1');
  } catch {
    // хранилище недоступно — подсказки могут показаться ещё раз
  }
}

interface Step {
  label: string; // подпись кнопки в меню (aria-label), для которой указатель
  text: string;
}

// без label — вводный шаг по центру экрана
const STEPS: Step[] = [
  { label: '', text: 'Это главное меню. Сейчас покажу, где что находится.' },
  { label: 'Играть', text: 'Играть. Запускает первый забег. Подсказки проведут по полю.' },
  { label: 'Магазин', text: 'Магазин. Каждый день 6 предложений: очки прокачки за монеты и иногда закрытый шарик за 1000 монет.' },
  { label: 'Инвентарь', text: 'Инвентарь. Здесь собирают колоду из шести шариков и прокачивают их.' },
  { label: 'Кооперация', text: 'Кооперация. Игра вдвоём по сети. Вход по коду, нужен аккаунт.' },
  { label: 'Рулетка', text: 'Рулетка слева вверху. Крутит множители, билеты и монеты.' },
  { label: 'Меню', text: 'Меню в правом верхнем углу. Аккаунт, обучение, звук и настройки.' },
];

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

function measure(label: string): Box | null {
  const el = document.querySelector<HTMLElement>(`button[aria-label="${label}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return null;
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}

export function MenuTour({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;

  // шаг, у которого кнопки нет в меню, пропускаем
  useEffect(() => {
    if (!step) return;
    const id = window.setInterval(() => {
      const b = step.label ? measure(step.label) : null;
      setBox(b);
      if (step.label && !b && !last) setI((k) => k + 1);
    }, 150);
    return () => window.clearInterval(id);
  }, [i, step, last]);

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
    const above = box.y > vh / 2;
    ring = (
      <>
        <div
          className="absolute rounded-2xl border-2 border-amber-300 animate-ping"
          style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
        />
        <div
          className="absolute rounded-2xl border-2 border-amber-300"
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
          <span>Подсказка · {i + 1} из {STEPS.length}</span>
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
            {last ? 'Готово' : 'Дальше'}
          </button>
        </div>
      </div>
    </div>
  );
}
