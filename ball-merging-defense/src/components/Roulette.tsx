// Рулетка после забега: удвоить монеты забега или получить бонус.
// Сектора на колесе пропорциональны шансам, поэтому колесо честное.
import { useState } from 'react';
import { Coins, Dices, Ticket, X } from 'lucide-react';
import { ROULETTE, pickSector, spinRoulette, type MetaState, type RouletteSector } from '../game/meta';

const COLORS = ['#f59e0b', '#38bdf8', '#a78bfa', '#34d399', '#fb7185', '#64748b'];
const SPIN_MS = 4200;

function polar(deg: number, r: number): [number, number] {
  // 0 градусов — вверх, по часовой стрелке
  const a = ((deg - 90) * Math.PI) / 180;
  return [Math.cos(a) * r, Math.sin(a) * r];
}

// Начало и конец сектора в градусах от верха
function sectorAngles(index: number): { start: number; end: number } {
  let start = 0;
  for (let i = 0; i < index; i++) start += ROULETTE[i].weight * 3.6;
  return { start, end: start + ROULETTE[index].weight * 3.6 };
}

export function Roulette({
  meta,
  onUpdate,
  onClose,
}: {
  meta: MetaState;
  onUpdate: (fn: (m: MetaState) => MetaState) => void;
  onClose: () => void;
}) {
  // сумма, которая ждала рулетки, фиксируется при открытии
  const [pending] = useState(meta.spin?.coins ?? 0);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<{ sector: RouletteSector; coins: number; tickets: number } | null>(null);

  const canSpin = !spinning && !result && !!meta.spin;

  const spin = () => {
    if (!canSpin) return;
    const idx = pickSector();
    const res = spinRoulette(meta, idx);
    if ('error' in res) return;
    onUpdate(() => res.meta);
    // колесо крутится, и выбранный сектор останавливается под стрелкой (сверху)
    const { start, end } = sectorAngles(idx);
    const centre = (start + end) / 2;
    setRotation((r) => Math.ceil(r / 360) * 360 + 360 * 5 + (360 - centre));
    setSpinning(true);
    window.setTimeout(() => {
      setSpinning(false);
      setResult({
        sector: res.sector,
        coins: res.granted + res.sector.coins,
        tickets: res.sector.tickets,
      });
    }, SPIN_MS);
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 px-3 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-label="Рулетка"
        className="w-full max-w-[380px] rounded-3xl border border-amber-300/25 bg-slate-900/95 p-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-slate-100">
            <Dices size={18} className="text-amber-300" />
            Рулетка
          </div>
          <button
            onClick={onClose}
            disabled={spinning}
            aria-label="Закрыть"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-400 transition hover:text-white disabled:opacity-40"
          >
            <X size={16} />
          </button>
        </div>

        <div className="mt-2 text-center text-[13px] text-slate-400">
          Ждут рулетки <span className="font-bold text-amber-200">{pending}</span> монет. Крутите, чтобы удвоить или получить бонус.
        </div>

        {/* колесо */}
        <div className="relative mx-auto mt-3 h-[260px] w-[260px]">
          <div className="absolute left-1/2 top-[-6px] z-10 -translate-x-1/2 text-amber-300 drop-shadow">
            <svg width="22" height="18" viewBox="0 0 22 18" aria-hidden="true">
              <path d="M11 18 L0 0 L22 0 Z" fill="currentColor" stroke="#0f172a" strokeWidth="1.5" />
            </svg>
          </div>
          <svg
            viewBox="-100 -100 200 200"
            className="h-full w-full drop-shadow-[0_8px_24px_rgba(0,0,0,0.5)]"
            style={{
              transform: `rotate(${rotation}deg)`,
              transition: spinning ? `transform ${SPIN_MS}ms cubic-bezier(0.17, 0.67, 0.12, 1)` : 'none',
            }}
            aria-hidden="true"
          >
            <circle r="98" fill="#0f172a" stroke="#fbbf24" strokeWidth="3" />
            {ROULETTE.map((s, i) => {
              const { start, end } = sectorAngles(i);
              const [x1, y1] = polar(start, 92);
              const [x2, y2] = polar(end, 92);
              const large = end - start > 180 ? 1 : 0;
              const mid = (start + end) / 2;
              const [tx, ty] = polar(mid, 60);
              return (
                <g key={s.id}>
                  <path
                    d={`M0 0 L${x1.toFixed(2)} ${y1.toFixed(2)} A92 92 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`}
                    fill={COLORS[i % COLORS.length]}
                    stroke="#0f172a"
                    strokeWidth="1.5"
                  />
                  <text
                    x={tx}
                    y={ty}
                    fill="#0f172a"
                    fontSize={s.weight < 10 ? 9 : 12}
                    fontWeight="800"
                    textAnchor="middle"
                    dominantBaseline="middle"
                    transform={`rotate(${mid} ${tx} ${ty})`}
                  >
                    {s.label}
                  </text>
                </g>
              );
            })}
            <circle r="12" fill="#fbbf24" stroke="#0f172a" strokeWidth="3" />
          </svg>
        </div>

        {result ? (
          <div className="mt-3 rounded-2xl border border-amber-300/30 bg-amber-500/10 p-3 text-center">
            <div className="text-[12px] font-bold uppercase tracking-wider text-amber-200/80">Выпало</div>
            <div className="mt-0.5 text-[16px] font-extrabold text-slate-100">{result.sector.title}</div>
            <div className="mt-1.5 flex items-center justify-center gap-4 text-[14px] font-bold tabular-nums">
              <span className="flex items-center gap-1 text-amber-200">
                <Coins size={15} className="text-amber-300" />+{result.coins}
              </span>
              {result.tickets > 0 && (
                <span className="flex items-center gap-1 text-sky-200">
                  <Ticket size={15} className="text-sky-300" />+{result.tickets}
                </span>
              )}
            </div>
            <button
              onClick={onClose}
              className="mt-3 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 to-amber-500 text-[15px] font-extrabold text-slate-950 transition active:scale-[0.98]"
            >
              Забрать
            </button>
          </div>
        ) : (
          <button
            onClick={spin}
            disabled={!canSpin}
            className="mt-3 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-amber-300 to-amber-500 text-[15px] font-extrabold text-slate-950 transition enabled:active:scale-[0.98] disabled:opacity-50"
          >
            <Dices size={18} />
            {spinning ? 'Крутится' : 'Крутить'}
          </button>
        )}

        {/* шансы: суммы сходятся к 100 процентам */}
        <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-400">
          {ROULETTE.map((s) => (
            <div key={s.id} className="flex justify-between gap-2">
              <span className="truncate">{s.title}</span>
              <span className="shrink-0 tabular-nums text-slate-300">{s.weight}%</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
