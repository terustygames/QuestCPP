// Обучение при первом входе на сайт. Пошаговый экран поверх игры; можно пропустить.
// Отметка «пройдено» хранится в localStorage, поэтому показывается один раз на браузер.
import { useState } from 'react';
import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Coins, GitMerge, Hand, Backpack, MousePointerClick, Target, TrendingUp, Timer, Users } from 'lucide-react';

const KEY = 'orbital_tutorial_v1';

export function isTutorialDone(): boolean {
  try {
    return window.localStorage.getItem(KEY) === '1';
  } catch {
    return true; // без localStorage не показываем, чтобы не мешать игре
  }
}

export function markTutorialDone(): void {
  try {
    window.localStorage.setItem(KEY, '1');
  } catch {
    // хранилище недоступно — обучение может показаться ещё раз, это не критично
  }
}

interface Step {
  icon: ReactNode;
  title: string;
  text: string;
}

const STEPS: Step[] = [
  {
    icon: <Target size={30} className="text-rose-400" />,
    title: 'Цель',
    text: 'Пройти как можно больше волн и не дать врагам дойти до красного выхода справа. Каждый, кто дойдёт, забирает одну жизнь. Когда жизни кончаются, забег окончен.',
  },
  {
    icon: <Backpack size={30} className="text-sky-300" />,
    title: 'Колода',
    text: 'Перед забегом соберите колоду из шести шариков в «Инвентаре». Поле заполняется только шариками колоды.',
  },
  {
    icon: <Hand size={30} className="text-emerald-300" />,
    title: 'Пустые клетки',
    text: 'Пустые клетки заполняются сами каждые две секунды. Коротким тапом по пустой клетке можно поставить шарик сразу.',
  },
  {
    icon: <MousePointerClick size={30} className="text-cyan-300" />,
    title: 'Стрельба',
    text: 'В режиме «Совмещение» шарики стреляют, когда вы их соединяете. Нажмите шарик, затем соседний такой же, и оба выстрелят. Соседи — только сверху, снизу, слева и справа, не по диагонали. Цепочку из трёх и больше проведите пальцем по одинаковым соседям.',
  },
  {
    icon: <GitMerge size={30} className="text-amber-200" />,
    title: 'Накопление',
    text: 'Кнопка режима переключает «Совмещение» и «Накопление». В «Накоплении» проведите пальцем по одинаковым соседям: они сольются в один с зарядом. Заряженный шарик остаётся на поле и при возврате в «Совмещение». В паре он выпускает больше снарядов и бьёт сильнее: каждый уровень заряда сверх первого добавляет снаряд и +25% урона.',
  },
  {
    icon: <TrendingUp size={30} className="text-amber-300" />,
    title: 'Улучшение',
    text: 'Нажмите шарик в колоде внизу. Уровень его типа вырастет, и все шарики этого типа станут сильнее. Стоит 100 эссенции. Эссенцию дают убитые враги.',
  },
  {
    icon: <Timer size={30} className="text-violet-300" />,
    title: 'Волны',
    text: 'Волны начинаются по таймеру. Кнопка «Волна сейчас» запускает волну раньше и дает 5 эссенции.',
  },
  {
    icon: <Coins size={30} className="text-yellow-300" />,
    title: 'После боя',
    text: 'За пройденные волны вы получаете монеты и очки прокачки (ОП). ОП делятся поровну между шариками колоды. Открывайте и прокачивайте шарики в «Инвентаре» и «Магазине».',
  },
  {
    icon: <Users size={30} className="text-emerald-300" />,
    title: 'Кооперация',
    text: 'Кнопка «Кооперация» открывает игру по сети на двоих. Ваше поле внизу, поле напарника сверху. Для входа нужен аккаунт.',
  },
];

export function Tutorial({ onDone, onPlay }: { onDone: () => void; onPlay?: () => void }) {
  const [i, setI] = useState(0);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;

  const finish = () => {
    markTutorialDone();
    onDone();
  };
  // «Начать игру»: закрыть обучение и сразу запустить первый матч с подсказками
  const startMatch = () => {
    finish();
    onPlay?.();
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-[#04060d]/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-label="Обучение"
    >
      <div className="relative w-full max-w-md rounded-3xl border border-white/10 bg-gradient-to-b from-slate-900/95 to-slate-950/95 p-6 shadow-2xl">
        <button
          onClick={finish}
          className="absolute right-4 top-4 rounded-lg border border-white/10 px-3 py-1 text-[12px] font-bold text-slate-400 transition hover:text-white"
        >
          Пропустить
        </button>

        <div className="mt-2 flex flex-col items-center text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04]">
            {step.icon}
          </div>
          <div className="mt-4 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Шаг {i + 1} из {STEPS.length}
          </div>
          <div className="font-display mt-1 text-xl font-bold text-slate-100">{step.title}</div>
          <p className="mt-3 text-[15px] leading-relaxed text-slate-300">{step.text}</p>
        </div>

        <div className="mt-5 flex justify-center gap-1.5">
          {STEPS.map((_, k) => (
            <span
              key={k}
              className={`h-1.5 rounded-full transition-all ${k === i ? 'w-5 bg-cyan-300' : 'w-1.5 bg-white/20'}`}
            />
          ))}
        </div>

        <div className="mt-5 flex gap-2">
          <button
            onClick={() => setI((k) => Math.max(0, k - 1))}
            disabled={i === 0}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-1 rounded-2xl border border-white/15 bg-white/[0.05] text-[14px] font-bold text-slate-200 transition disabled:opacity-30 active:scale-95"
          >
            <ChevronLeft size={18} />
            Назад
          </button>
          {last ? (
            <button
              onClick={startMatch}
              className="flex min-h-[48px] flex-1 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 text-[15px] font-extrabold text-slate-950 transition active:scale-95"
            >
              Начать игру
            </button>
          ) : (
            <button
              onClick={() => setI((k) => Math.min(STEPS.length - 1, k + 1))}
              className="flex min-h-[48px] flex-1 items-center justify-center gap-1 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 text-[15px] font-extrabold text-slate-950 transition active:scale-95"
            >
              Дальше
              <ChevronRight size={18} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
