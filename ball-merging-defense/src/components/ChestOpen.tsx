// Сундуки: иконка для карточек магазина и анимация открытия.
// Фазы: тряска → крышка откидывается, свет и искры → результат.
import { useEffect, useState } from 'react';
import { Coins, Sparkles, Ticket } from 'lucide-react';
import { TYPE_INFO } from '../game/config';
import type { ChestRoll } from '../game/meta';
import { orbSpriteUrl } from './GameStage';

export type ChestVariant = 'gold' | 'ticket';

const PAL = {
  gold: { body: '#f59e0b', band: '#fde68a', dark: '#78350f', inner: '#2a1606', glow: 'rgba(251,191,36,', title: 'Сундук дня' },
  ticket: { body: '#0ea5e9', band: '#bae6fd', dark: '#0c4a6e', inner: '#06182a', glow: 'rgba(56,189,248,', title: 'Билетный сундук' },
} as const;

// Сундук в SVG. open — крышка откинута. Лёгкая форма: корпус, полоса, крышка, замок.
export function ChestSVG({ variant, open, width = 120 }: { variant: ChestVariant; open: boolean; width?: number }) {
  const p = PAL[variant];
  return (
    <svg viewBox="0 0 200 150" width={width} height={width * 0.75} aria-hidden="true" style={{ overflow: 'visible' }}>
      {/* внутренность видна, когда крышка откинута */}
      <rect x="26" y="66" width="148" height="20" rx="6" fill={p.inner} />
      {/* корпус */}
      <rect x="20" y="66" width="160" height="72" rx="12" fill={p.body} stroke={p.dark} strokeWidth="5" />
      {/* полоса и заклёпки */}
      <rect x="20" y="96" width="160" height="10" fill={p.band} opacity="0.85" />
      <circle cx="40" cy="101" r="3" fill={p.dark} />
      <circle cx="160" cy="101" r="3" fill={p.dark} />
      {/* замок */}
      <rect x="88" y="90" width="24" height="26" rx="5" fill={p.band} stroke={p.dark} strokeWidth="3" />
      {/* крышка: петля на левом краю корпуса */}
      <g
        style={{
          transformOrigin: '20px 66px',
          transform: open ? 'rotate(-112deg)' : 'rotate(0deg)',
          transition: 'transform 0.7s cubic-bezier(0.2, 0.9, 0.3, 1.15)',
        }}
      >
        <path d="M20 66 V44 Q20 22 42 22 H158 Q180 22 180 44 V66 Z" fill={p.body} stroke={p.dark} strokeWidth="5" />
        <rect x="20" y="52" width="160" height="10" fill={p.band} opacity="0.85" />
        {variant === 'ticket' ? (
          <path d="M70 38 h60 v12 q-6 0 -6 6 q0 6 6 6 v-0 v12 h-60 v-12 q6 0 6 -6 q0 -6 -6 -6 z" fill={p.dark} opacity="0.55" />
        ) : (
          <path d="M100 26 q-22 -16 -30 2 q-2 8 30 2 q32 6 30 -2 q-8 -18 -30 -2 z" fill={p.dark} opacity="0.55" />
        )}
      </g>
    </svg>
  );
}

// Иконка-сундук для карточек магазина
export function ChestIcon({ variant, size = 64 }: { variant: ChestVariant; size?: number }) {
  return (
    <div className="flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <ChestSVG variant={variant} open={false} width={size} />
    </div>
  );
}

// Искры из сундука: направления фиксированы, чтобы не мигало при перерисовке
const SPARKS = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2 + (i % 2 ? 0.2 : -0.1);
  const d = 90 + (i % 3) * 22;
  return { dx: Math.cos(a) * d, dy: Math.sin(a) * d - 30, delay: (i % 5) * 0.05 };
});

export function ChestOpen({
  variant,
  roll,
  opened,
  onClose,
}: {
  variant: ChestVariant;
  roll: ChestRoll;
  opened: boolean;
  onClose: () => void;
}) {
  const [phase, setPhase] = useState<'shake' | 'open' | 'reveal'>('shake');
  useEffect(() => {
    const t1 = window.setTimeout(() => setPhase('open'), 1000);
    const t2 = window.setTimeout(() => setPhase('reveal'), 1900);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  const p = PAL[variant];
  const isOpen = phase !== 'shake';
  const revealed = phase === 'reveal';

  return (
    <div
      className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
      onClick={revealed ? onClose : undefined}
    >
      <style>{`
        @keyframes chestShake{0%,100%{transform:rotate(0)}15%{transform:rotate(-5deg)}30%{transform:rotate(5deg)}45%{transform:rotate(-7deg)}60%{transform:rotate(7deg)}75%{transform:rotate(-4deg)}90%{transform:rotate(3deg)}}
        @keyframes chestBeam{0%{opacity:0;transform:translateX(-50%) scaleY(0.1)}100%{opacity:0.95;transform:translateX(-50%) scaleY(1)}}
        @keyframes chestSpark{0%{transform:translate(0,0) scale(1);opacity:1}100%{transform:translate(var(--dx),var(--dy)) scale(0.2);opacity:0}}
        @keyframes chestPop{0%{transform:scale(0.5);opacity:0}70%{transform:scale(1.06);opacity:1}100%{transform:scale(1)}}
        @keyframes chestGlow{0%,100%{opacity:0.55}50%{opacity:1}}
      `}</style>

      <div className="relative flex h-[200px] w-full max-w-[300px] items-end justify-center">
        {/* луч света из сундука */}
        <div
          className="pointer-events-none absolute bottom-[60px] left-1/2 h-[190px] w-[220px] rounded-full blur-2xl"
          style={{
            background: `radial-gradient(ellipse at 50% 100%, ${p.glow}0.7), transparent 70%)`,
            animation: isOpen ? 'chestBeam 0.5s ease-out forwards, chestGlow 1.6s ease-in-out 0.5s infinite' : 'none',
            opacity: 0,
          }}
        />
        {/* искры */}
        {isOpen &&
          SPARKS.map((s, i) => (
            <span
              key={i}
              className="pointer-events-none absolute bottom-[90px] left-1/2 h-2.5 w-2.5 rounded-full"
              style={{
                background: i % 2 ? p.band : '#ffffff',
                boxShadow: `0 0 8px ${p.glow}1)`,
                ['--dx' as string]: `${s.dx}px`,
                ['--dy' as string]: `${s.dy}px`,
                animation: `chestSpark 0.9s ease-out ${s.delay}s both`,
              }}
            />
          ))}
        <div
          className="relative"
          style={{ animation: phase === 'shake' ? 'chestShake 0.95s ease-in-out' : undefined }}
        >
          <ChestSVG variant={variant} open={isOpen} width={230} />
        </div>
      </div>

      {revealed && (
        <div
          className="mt-4 w-full max-w-[320px] rounded-3xl border border-white/10 bg-slate-900/95 p-5 text-center shadow-2xl"
          style={{ animation: 'chestPop 0.45s ease-out both' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="text-[12px] font-bold uppercase tracking-wider text-slate-400">{p.title}</div>
          {roll.legendary && <div className="mt-1 text-[13px] font-extrabold text-amber-300">Легендарный сундук</div>}
          <div className="mt-3 flex items-center justify-center gap-5 text-[18px] font-extrabold tabular-nums">
            <span className="flex items-center gap-1.5 text-amber-200">
              <Coins size={18} className="text-amber-300" />+{roll.coins}
            </span>
            <span className="flex items-center gap-1.5 text-fuchsia-200">
              <Sparkles size={18} className="text-fuchsia-300" />+{roll.points} ОП
            </span>
          </div>
          <div className="mt-4 flex min-h-[72px] flex-col items-center justify-center rounded-2xl bg-white/[0.04] p-3">
            {roll.ball && opened ? (
              <>
                <img src={orbSpriteUrl(roll.ball)} alt="" draggable={false} className="h-14 w-14 drop-shadow-[0_0_12px_rgba(251,191,36,0.5)]" />
                <div className="mt-1 text-[14px] font-extrabold text-emerald-300">
                  Открыт шарик «{TYPE_INFO[roll.ball].name}»
                </div>
              </>
            ) : (
              <div className="text-[14px] font-bold text-slate-400">Шарик не выпал</div>
            )}
          </div>
          <button
            onClick={onClose}
            className="mt-4 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 to-amber-500 text-[15px] font-extrabold text-slate-950 transition active:scale-[0.98]"
          >
            Забрать
          </button>
        </div>
      )}
      {!revealed && (
        <div className="mt-6 flex items-center gap-2 text-[13px] font-bold text-slate-300">
          {variant === 'ticket' && <Ticket size={15} className="text-sky-300" />}
          Открываем {p.title.toLowerCase()}…
        </div>
      )}
    </div>
  );
}
