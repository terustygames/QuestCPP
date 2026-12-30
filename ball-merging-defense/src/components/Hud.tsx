// Компактный HUD под тач-экран: минимум текста, крупные кнопки.
import { useRef } from 'react';
import type { ReactNode } from 'react';
import {
  Heart,
  Gem,
  Skull,
  Flag,
  Pause,
  Play,
  Volume2,
  VolumeX,
  HelpCircle,
  Combine,
  Layers,
  X,
  Zap,
  Square,
  LogOut,
  GitMerge,
  ArrowLeftRight,
  Clock,
} from 'lucide-react';
import type { Engine } from '../game/engine';
import { CONFIG, TYPE_INFO, typeStatRows } from '../game/config';
import type { OrbType } from '../game/config';
import { orbSpriteUrl } from './GameStage';

function Chip({ icon, value, tone }: { icon: ReactNode; value: ReactNode; tone?: string }) {
  return (
    <div
      className="flex shrink-0 items-center gap-0.5 rounded-lg border border-white/10 bg-white/[0.05] px-1.5 py-1 text-[12px] font-bold tabular-nums sm:gap-1 sm:px-2 sm:text-[13px]"
      style={tone ? { color: tone } : undefined}
    >
      {icon}
      <span className="whitespace-nowrap">{value}</span>
    </div>
  );
}

function IconBtn({
  children,
  onClick,
  title,
}: {
  children: ReactNode;
  onClick: () => void;
  title: string;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      aria-label={title}
      className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.05] text-slate-300 transition hover:border-white/25 hover:text-white active:scale-90"
    >
      {children}
    </button>
  );
}

// Эффекты: над полем, в правом верхнем углу (абсолютно, поэтому не сдвигают панель
// и не перекрывают счётчики). В кооперативе верхняя половина — поле напарника, и кнопки
// опускаются к моему полю.
export function StageActions({
  g,
  top,
  onUseAbility,
  onUseSwap,
  onUseAutoAll,
}: {
  g: Engine;
  top: number | string;
  onUseAbility: () => void;
  onUseSwap: () => void;
  onUseAutoAll: () => void;
}) {
  const abilityOn = g.abilityUntil !== null;
  const secLeft = abilityOn ? Math.max(0, Math.ceil((g.abilityUntil as number) - g.now)) : 0;
  const swapOn = g.swapUntil !== null;
  const swapLeft = swapOn ? Math.max(0, Math.ceil((g.swapUntil as number) - g.now)) : 0;
  if (!CONFIG.effectsEnabled) return null; // эффекты скрыты
  const autoOn = g.autoAllUntil !== null;
  const autoLeft = autoOn ? Math.max(0, Math.ceil((g.autoAllUntil as number) - g.now)) : 0;
  if (!(g.abilityCharges > 0 || abilityOn || g.swapCharges > 0 || swapOn || g.autoAllCharges > 0 || autoOn)) return null;
  return (
    <div className="absolute right-2 z-10 flex items-center gap-1.5" style={{ top }}>
      {(g.abilityCharges > 0 || abilityOn) && (
        <button
          onClick={onUseAbility}
          disabled={abilityOn}
          title="Авто-накопление: 10 секунд шарики сливаются сами"
          aria-label="Авто-накопление"
          className={`relative flex h-9 w-9 items-center justify-center rounded-lg border transition active:scale-90 disabled:opacity-100 ${
            abilityOn
              ? 'border-amber-300 bg-amber-400/30 text-amber-100'
              : 'border-amber-400/60 bg-amber-500/20 text-amber-200'
          }`}
        >
          <GitMerge size={17} />
          <span className="absolute -bottom-1 -right-1 flex items-center gap-px rounded bg-slate-950 px-0.5 text-[8px] font-extrabold leading-tight text-amber-200 ring-1 ring-amber-400/60">
            <Clock size={7} />
            {abilityOn ? `${secLeft}с` : '10с'}
          </span>
          {!abilityOn && (
            <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-extrabold leading-none text-slate-950">
              {g.abilityCharges}
            </span>
          )}
        </button>
      )}
      {(g.autoAllCharges > 0 || autoOn) && (
        <button
          onClick={onUseAutoAll}
          disabled={autoOn}
          title="Автоатака: 10 секунд все готовые шарики стреляют сами"
          aria-label="Автоатака"
          className={`relative flex h-9 w-9 items-center justify-center rounded-lg border transition active:scale-90 disabled:opacity-100 ${
            autoOn
              ? 'border-emerald-300 bg-emerald-400/30 text-emerald-100'
              : 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
          }`}
        >
          <Zap size={17} />
          <span className="absolute -bottom-1 -right-1 flex items-center gap-px rounded bg-slate-950 px-0.5 text-[8px] font-extrabold leading-tight text-emerald-200 ring-1 ring-emerald-400/60">
            <Clock size={7} />
            {autoOn ? `${autoLeft}с` : '10с'}
          </span>
          {!autoOn && (
            <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-400 px-1 text-[10px] font-extrabold leading-none text-slate-950">
              {g.autoAllCharges}
            </span>
          )}
        </button>
      )}
      {(g.swapCharges > 0 || swapOn) && (
        <button
          onClick={onUseSwap}
          disabled={swapOn}
          title="Обмен: 5 секунд тапами меняйте местами два шарика"
          aria-label="Обмен шариков"
          className={`relative flex h-9 w-9 items-center justify-center rounded-lg border transition active:scale-90 disabled:opacity-100 ${
            swapOn
              ? 'border-sky-300 bg-sky-400/30 text-sky-100'
              : 'border-sky-400/60 bg-sky-500/20 text-sky-200'
          }`}
        >
          <ArrowLeftRight size={17} />
          <span className="absolute -bottom-1 -right-1 flex items-center gap-px rounded bg-slate-950 px-0.5 text-[8px] font-extrabold leading-tight text-sky-200 ring-1 ring-sky-400/60">
            <Clock size={7} />
            {swapOn ? `${swapLeft}с` : '5с'}
          </span>
          {!swapOn && (
            <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-sky-400 px-1 text-[10px] font-extrabold leading-none text-slate-950">
              {g.swapCharges}
            </span>
          )}
        </button>
      )}
    </div>
  );
}

export function Header({
  g,
  paused,
  speed,
  muted,
  onPause,
  onSpeed,
  speedPending = false,
  onMute,
  onHelp,
}: {
  g: Engine;
  paused: boolean;
  speed: number;
  muted: boolean;
  onPause: () => void;
  onSpeed: () => void;
  speedPending?: boolean; // кооп: мой голос ждёт напарника
  onMute: () => void;
  onHelp: () => void;
}) {
  return (
    <header
      className="flex items-center justify-between gap-2 px-3"
      style={{ paddingTop: 'max(10px, env(safe-area-inset-top))' }}
    >
      <div className="font-display hidden bg-gradient-to-r from-cyan-300 via-sky-400 to-violet-400 bg-clip-text text-[15px] font-black tracking-wide text-transparent sm:block">
        AngryBalls
      </div>
      <div className="flex min-w-0 flex-1 items-center justify-center gap-1 overflow-hidden sm:gap-2">
        <Chip icon={<Flag size={13} className="shrink-0 text-amber-300" />} value={g.wave} />
        <Chip
          icon={<Heart size={13} className="shrink-0 text-rose-400" fill="currentColor" />}
          value={g.lives}
          tone={g.lives <= 5 ? '#fda4af' : undefined}
        />
        <Chip icon={<Gem size={13} className="shrink-0 text-cyan-300" />} value={g.essence} />
        {g.status === 'wave' && (
          <Chip icon={<Skull size={13} className="shrink-0 text-slate-300" />} value={g.enemiesLeft} />
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <IconBtn onClick={onPause} title={paused ? 'Продолжить' : 'Пауза'}>
          {paused ? <Play size={15} /> : <Pause size={15} />}
        </IconBtn>
        <button
          onClick={onSpeed}
          title={speedPending ? 'Ждём голос напарника' : 'Скорость игры'}
          aria-label="Скорость игры"
          className={`h-9 rounded-lg border px-2 text-[12px] font-extrabold transition active:scale-90 ${
            speedPending
              ? 'border-dashed border-amber-300/70 bg-amber-400/10 text-amber-200'
              : speed === 2
                ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-300'
                : 'border-white/10 bg-white/[0.05] text-slate-300 hover:text-white'
          }`}
        >
          {speed}
        </button>
        <IconBtn onClick={onMute} title={muted ? 'Включить звук' : 'Выключить звук'}>
          {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
        </IconBtn>
        <IconBtn onClick={onHelp} title="Как играть">
          <HelpCircle size={15} />
        </IconBtn>
      </div>
    </header>
  );
}

// Колода в самом низу экрана: шесть шариков — типы, из которых сейчас
// заполняется поле. Цифра у шарика — уровень улучшения этого типа (1 = базовый).
// Клик по шарику в колоде — улучшить этот тип (тратится эссенция).
// Зажать шарик в колоде — открыть характеристики: что есть сейчас и что вырастет.
export function DeckBar({
  g,
  onInfo,
  onUpgrade,
}: {
  g: Engine;
  onInfo: (t: OrbType) => void;
  onUpgrade: (t: OrbType) => void;
}) {
  const deck: OrbType[] = g.deck.length ? g.deck : [];
  const pressTimer = useRef<number | null>(null);
  const pressFired = useRef(false);

  const startPress = (t: OrbType) => {
    pressFired.current = false;
    pressTimer.current = window.setTimeout(() => {
      pressFired.current = true;
      onInfo(t);
    }, 450);
  };
  const cancelPress = () => {
    if (pressTimer.current !== null) {
      window.clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  };

  return (
    <div
      className="flex items-center justify-center gap-1.5 px-3"
      data-deck-bar
      style={{ paddingBottom: 'max(10px, env(safe-area-inset-bottom))' }}
    >
      {deck.map((t) => {
        const lvl = g.typeLevels[t];
        // серый: улучшить нельзя (нет эссенции на улучшение)
        const can = g.canUpgrade(t);
        return (
          <div
            key={t}
            data-deck-slot
            data-type={t}
            role="button"
            title={`${TYPE_INFO[t].name} — уровень ${lvl}. Нажмите — улучшить, зажмите — характеристики`}
            onPointerDown={() => startPress(t)}
            onPointerUp={cancelPress}
            onPointerLeave={cancelPress}
            onPointerCancel={cancelPress}
            onClick={() => {
              if (!pressFired.current) onUpgrade(t);
            }}
            className={`relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border transition-opacity ${
              !can
                ? 'border-white/10 bg-white/[0.02]'
                : lvl > 1
                  ? 'border-amber-400/40 bg-white/[0.06]'
                  : 'border-white/10 bg-white/[0.04]'
            }`}
          >
            <img
              src={orbSpriteUrl(t)}
              alt={TYPE_INFO[t].name}
              draggable={false}
              className={`h-8 w-8 select-none ${can ? '' : 'opacity-45 grayscale'}`}
            />
            <span
              className={`absolute -bottom-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-md border px-1 text-[11px] font-extrabold tabular-nums ${
                lvl > 1
                  ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                  : 'border-white/15 bg-slate-950 text-slate-400'
              }`}
            >
              {lvl}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// Колода напарника в кооперативе: те же шесть шариков и уровни, что у меня внизу,
// но только для просмотра. Стоит над его полем, рядом с ником.
export function RemoteDeck({ g, login }: { g: Engine; login: string }) {
  const deck: OrbType[] = g.deck.length ? g.deck : [];
  return (
    <div className="flex items-center gap-1.5 px-1" data-remote-deck>
      <span className="mr-0.5 max-w-[40%] truncate text-[12px] font-bold text-slate-100" title={login}>
        {login || 'Напарник'}
      </span>
      <div className="flex items-center gap-1">
        {deck.map((t) => {
          const lvl = g.typeLevels[t];
          return (
            <div
              key={t}
              data-remote-slot
              data-type={t}
              title={`${TYPE_INFO[t].name} — уровень ${lvl}`}
              className={`relative flex h-8 w-8 items-center justify-center rounded-lg border ${
                lvl > 1 ? 'border-amber-400/40 bg-white/[0.06]' : 'border-white/10 bg-white/[0.04]'
              }`}
            >
              <img src={orbSpriteUrl(t)} alt={TYPE_INFO[t].name} draggable={false} className="h-6 w-6 select-none" />
              <span
                className={`absolute -bottom-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded px-0.5 text-[10px] font-extrabold tabular-nums ${
                  lvl > 1
                    ? 'border border-amber-400/50 bg-amber-500/20 text-amber-200'
                    : 'border border-white/15 bg-slate-950 text-slate-400'
                }`}
              >
                {lvl}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Панель характеристик типа (показывается по зажиму шарика в колоде):
// текущие значения и что вырастет при следующем улучшении.
export function DeckInfoPopup({
  type,
  lvl,
  mods,
  note,
  onClose,
}: {
  type: OrbType;
  lvl: number;
  mods: string[];
  note?: string; // доп. строка под описанием (необязательно)
  onClose: () => void;
}) {
  const info = TYPE_INFO[type];
  const rows = typeStatRows(type, lvl);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060d]/85 p-4"
      onClick={onClose}
    >
      <div
        data-deck-popup
        className="w-full max-w-sm rounded-3xl border border-white/10 bg-slate-900/95 p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <img src={orbSpriteUrl(type)} alt={info.name} className="h-14 w-14 select-none" draggable={false} />
          <div className="min-w-0 flex-1">
            <div className="text-lg font-extrabold text-slate-100">{info.name}</div>
            <div className="text-[12px] text-slate-400">
              Улучшение: уровень {lvl} (следующее — {lvl + 1})
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Закрыть"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 text-slate-400 transition hover:text-white"
          >
            <X size={16} />
          </button>
        </div>
        <div className="mt-4 space-y-1.5">
          {rows.map((r) => (
            <div
              key={r.label}
              className="flex items-baseline justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2"
            >
              <span className="text-[13px] text-slate-300">{r.label}</span>
              <span className="whitespace-nowrap text-[14px] font-extrabold tabular-nums text-slate-100">
                {r.cur}
                {r.next && (
                  <span className="ml-2 text-[12px] font-bold text-amber-300">будет {r.next}</span>
                )}
              </span>
            </div>
          ))}
        </div>
        {note && (
          <div className="mt-3 rounded-xl border border-fuchsia-400/25 bg-fuchsia-500/[0.07] px-3 py-2 text-[13px] font-bold text-fuchsia-200">
            {note}
          </div>
        )}
        {mods.length > 0 && (
          <div className="mt-3 rounded-xl border border-emerald-400/20 bg-emerald-500/[0.06] px-3 py-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300/80">Дерево навыков</div>
            <div className="mt-1 text-[13px] leading-snug text-emerald-200">{mods.join(' · ')}</div>
          </div>
        )}
        <p className="mt-3 text-[12px] leading-snug text-slate-500">
          Чтобы улучшить: нажмите шарик «{info.name}» в колоде внизу. Шарик на поле
          остаётся, уровень типа растёт. Стоимость: {CONFIG.upgradeCost} эссенции.
        </p>
      </div>
    </div>
  );
}

export function Controls({
  g,
  onToggleMode,
  onCallWave,
  coop = false,
  onLeave,
}: {
  g: Engine;
  onToggleMode: () => void;
  onCallWave: () => void;
  coop?: boolean; // в кооперативе волну запускает готовность обоих, кнопки нет
  onLeave?: () => void; // кооператив: выход из матча (с подтверждением)
}) {
  const accum = g.mode === 'accumulate';
  return (
    <div
      className="flex items-stretch gap-2 px-3"
      style={{
        paddingBottom: 4,
        paddingTop: 10,
      }}
    >
      <button
        onClick={onToggleMode}
        data-mode-toggle
        aria-label="Сменить режим"
        className={`flex min-h-[54px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-2xl border px-1.5 text-[13px] font-bold transition-all active:scale-[0.96] sm:text-[15px] ${
          accum
            ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
            : 'border-cyan-400/40 bg-cyan-500/10 text-cyan-200'
        }`}
      >
        {accum ? <Layers size={18} /> : <Combine size={18} />}
        <span className="whitespace-nowrap">{accum ? 'Накопление' : 'Совмещение'}</span>
      </button>

      {g.autoLine && g.mode === 'combine' && (
        <button
          onClick={() => g.stopAutoLine()}
          aria-label="Остановить авто-линию"
          className="flex min-h-[54px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-2xl border border-rose-400/50 bg-rose-500/15 px-1.5 text-[13px] font-bold text-rose-200 transition-all active:scale-[0.96] sm:text-[15px]"
        >
          <Square size={16} />
          <span className="whitespace-nowrap">Стоп линия</span>
        </button>
      )}

      {onLeave && (
        <button
          onClick={onLeave}
          aria-label="Выйти из матча"
          className="flex min-h-[54px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-2xl border border-rose-400/50 bg-rose-500/15 px-1.5 text-[13px] font-bold text-rose-200 transition-all active:scale-[0.96] sm:text-[15px]"
        >
          <LogOut size={16} />
          <span className="whitespace-nowrap">Выйти из матча</span>
        </button>
      )}

      {g.status === 'prep' && !coop && (
        <button
          onClick={onCallWave}
          data-wave-now
          className="flex min-h-[54px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-2xl border border-amber-400/50 bg-amber-500/15 px-1.5 text-[13px] font-bold text-amber-300 transition-all active:scale-[0.96] sm:text-[15px]"
        >
          <Zap size={18} />
          <span className="whitespace-nowrap">Волна сейчас</span>
          <span className="rounded-lg bg-black/30 px-1.5 py-0.5 text-[11px] sm:text-[13px]">{CONFIG.callBonus}</span>
        </button>
      )}
    </div>
  );
}
