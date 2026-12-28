// Шторка меню («три полоски» в главном экране): аккаунт, обучение, звук, управление, настройки.
import { useState } from 'react';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { BookOpen, ChevronDown, Gamepad2, Settings, User, Volume2, VolumeX, X } from 'lucide-react';

// Тексты управления — те же, что в подсказках первого матча
const CONTROLS = [
  'Тапните шарик на поле — он выделится.',
  'В режиме «Накопление» два одинаковых соседних шарика сливаются двумя тапами.',
  'Шарик в колоде внизу — тап улучшает его тип, стоит эссенцию.',
  '«Волна сейчас» запускает волну раньше таймера.',
  'Нажмите кнопку режима, чтобы переключить режим.',
];

type Open = 'controls' | 'settings' | null;

function Row({
  icon: Icon,
  title,
  sub,
  right,
  onClick,
  expanded,
}: {
  icon: LucideIcon;
  title: string;
  sub?: string;
  right?: ReactNode;
  onClick: () => void;
  expanded?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      aria-expanded={expanded}
      className="flex min-h-[60px] w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-3 text-left transition active:scale-[0.99] hover:bg-white/[0.07]"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-300/25 bg-amber-500/10 text-amber-300">
        <Icon size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold text-slate-100">{title}</span>
        {sub && <span className="block truncate text-[12px] text-slate-400">{sub}</span>}
      </span>
      {right ?? (expanded !== undefined && <ChevronDown size={18} className={`text-slate-400 transition ${expanded ? 'rotate-180' : ''}`} />)}
    </button>
  );
}

// Переключатель: пилюля с ползунком
function Switch({ on }: { on: boolean }) {
  return (
    <span className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${on ? 'bg-amber-400' : 'bg-white/15'}`}>
      <span className={`absolute h-5 w-5 rounded-full bg-white shadow transition ${on ? 'left-[22px]' : 'left-0.5'}`} />
    </span>
  );
}

export function MenuDrawer({
  stats,
  accountLabel,
  soundOn,
  motionOn,
  onAccount,
  onTutorial,
  onToggleSound,
  onToggleMotion,
  onClose,
}: {
  stats: { bestWave: number; runs: number; tickets: number };
  accountLabel: string;
  soundOn: boolean;
  motionOn: boolean;
  onAccount: () => void;
  onTutorial: () => void;
  onToggleSound: () => void;
  onToggleMotion: () => void;
  onClose: () => void;
}) {
  const [open, setOpen] = useState<Open>(null);
  const toggle = (k: Exclude<Open, null>) => setOpen((cur) => (cur === k ? null : k));

  return (
    <div className="fixed inset-0 z-[60] flex justify-end bg-black/60 backdrop-blur-[2px]" onClick={onClose}>
      <aside
        role="dialog"
        aria-label="Меню"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-[min(92vw,360px)] flex-col border-l border-white/10 bg-slate-900/95 shadow-2xl"
        style={{ paddingTop: 'max(12px, env(safe-area-inset-top))', paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}
      >
        <div className="flex items-center justify-between px-4 pb-4">
          <div className="font-display text-lg font-bold text-slate-100">Меню</div>
          <button
            onClick={onClose}
            aria-label="Закрыть"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-400 transition hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-4 pb-6">
          <Row icon={User} title="Аккаунт" sub={accountLabel} onClick={onAccount} />
          <Row icon={BookOpen} title="Пройти обучение" sub="Подсказки на первом матче" onClick={onTutorial} />
          <Row
            icon={soundOn ? Volume2 : VolumeX}
            title="Звук"
            sub={soundOn ? 'Включён' : 'Выключен'}
            onClick={onToggleSound}
            right={<Switch on={soundOn} />}
          />

          <Row icon={Gamepad2} title="Управление" expanded={open === 'controls'} onClick={() => toggle('controls')} />
          {open === 'controls' && (
            <ul className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-slate-950/60 p-3">
              {CONTROLS.map((t) => (
                <li key={t} className="flex gap-2 text-[13px] leading-snug text-slate-300">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                  {t}
                </li>
              ))}
            </ul>
          )}

          <Row icon={Settings} title="Настройки" expanded={open === 'settings'} onClick={() => toggle('settings')} />
          {open === 'settings' && (
            <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-slate-950/60 p-3">
              <div>
                <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">Статистика</div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-white/[0.04] py-2">
                    <div className="text-[16px] font-extrabold tabular-nums text-amber-200">{stats.bestWave}</div>
                    <div className="text-[10px] text-slate-400">рекорд, волна</div>
                  </div>
                  <div className="rounded-xl bg-white/[0.04] py-2">
                    <div className="text-[16px] font-extrabold tabular-nums text-slate-100">{stats.runs}</div>
                    <div className="text-[10px] text-slate-400">забегов</div>
                  </div>
                  <div className="rounded-xl bg-white/[0.04] py-2">
                    <div className="text-[16px] font-extrabold tabular-nums text-sky-200">{stats.tickets}</div>
                    <div className="text-[10px] text-slate-400">билетов</div>
                  </div>
                </div>
              </div>
              <button
                onClick={onToggleMotion}
                className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left"
              >
                <span>
                  <span className="block text-[14px] font-bold text-slate-100">Движение фона меню</span>
                  <span className="block text-[12px] text-slate-400">Шарики летают и реагируют на касание</span>
                </span>
                <Switch on={motionOn} />
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
