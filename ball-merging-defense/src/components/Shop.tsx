// Магазин: ежедневный сундук и набор предложений на сегодня.
// Каждый день 6 предложений: пачки очков прокачки для открытых шариков и иногда один закрытый шарик.
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Check, Clock, Coins, Gift, Sparkles, Ticket } from 'lucide-react';
import { TYPE_INFO } from '../game/config';
import { sfx } from '../game/audio';
import {
  buyOffer,
  chestReady,
  ensureShop,
  lockedBallsLeft,
  openChest,
  META_CFG,
  openTicketChest,
  type ChestRoll,
  type MetaState,
  type ShopOffer,
} from '../game/meta';
import { orbSpriteUrl } from './GameStage';
import { CurrencyChips, Screen, Toast, TopBar, useToast } from './common';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h2 className="mb-2 px-1 text-[12px] font-bold uppercase tracking-wider text-slate-500">{title}</h2>
      {children}
    </section>
  );
}

// Результат сундука для показа: бросок и открыл ли он шарик
type ChestResult = { roll: ChestRoll; opened: boolean };

// Сколько до следующей полуночи (по времени игрока)
function untilMidnight(now: Date = new Date()): string {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const mins = Math.max(0, Math.floor((next.getTime() - now.getTime()) / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h} ч ${m} мин` : `${m} мин`;
}

export function Shop({
  meta,
  today,
  onUpdate,
  onBack,
}: {
  meta: MetaState;
  today: string;
  onUpdate: (fn: (m: MetaState) => MetaState) => void;
  onBack: () => void;
}) {
  const [toast, showToast] = useToast();
  const [lastChest, setLastChest] = useState<ChestResult | null>(null);
  const [, setClock] = useState(0);
  const canChest = chestReady(meta, today);
  const left = lockedBallsLeft(meta);

  // новый день: набор предложений составляется заново и фиксируется в сохранении
  useEffect(() => {
    if (meta.shop.day !== today) onUpdate((m) => ensureShop(m, today));
  }, [meta.shop.day, today, onUpdate]);

  // таймер обновления: раз в минуту
  useEffect(() => {
    const id = window.setInterval(() => setClock((c) => c + 1), 60000);
    return () => window.clearInterval(id);
  }, []);

  const doChest = () => {
    const r = openChest(meta, today);
    onUpdate(() => r.meta);
    setLastChest({ roll: r.roll, opened: r.opened });
    sfx.clear();
  };

  const doTicketChest = () => {
    const r = openTicketChest(meta);
    if ('error' in r) {
      showToast(r.error);
      return;
    }
    onUpdate(() => r.meta);
    setLastChest({ roll: r.roll, opened: r.opened });
    sfx.clear();
  };

  const buy = (o: ShopOffer) => {
    const r = buyOffer(meta, o.id, today);
    if (r.error) {
      showToast(r.error);
      return;
    }
    onUpdate(() => r.meta);
    sfx.select();
    showToast(o.kind === 'ball' ? `Шарик «${TYPE_INFO[o.ball].name}» открыт` : `+${o.amount} ОП «${TYPE_INFO[o.ball].name}»`);
  };

  const offers = meta.shop.day === today ? meta.shop.offers : [];
  const bought = meta.shop.bought;

  return (
    <Screen>
      <TopBar title="Магазин" onBack={onBack} right={<CurrencyChips meta={meta} />} />

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-8">
        {/* на широком экране содержимое в колонке: кнопки и карточки не растягиваются на весь монитор */}
        <div className="mx-auto w-full max-w-[640px]">
          <Section title="Предложения на сегодня">
            <div className="mb-2 flex items-center gap-1.5 px-1 text-[12px] text-slate-400">
              <Clock size={13} />
              Обновится через {untilMidnight()}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {offers.map((o) => (
                <OfferCard
                  key={o.id}
                  offer={o}
                  coins={meta.coins}
                  bought={bought.includes(o.id)}
                  onBuy={() => buy(o)}
                />
              ))}
            </div>
            {offers.length === 0 && <div className="px-1 text-[13px] text-slate-500">Магазин открывается…</div>}
          </Section>

          <Section title="Ежедневный сундук">
            <div className="rounded-2xl border border-amber-400/25 bg-gradient-to-br from-amber-500/15 to-transparent p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-amber-300/30 bg-amber-500/15 text-amber-300">
                  <Gift size={28} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-extrabold text-slate-100">Сундук дня</div>
                  <div className="mt-1 text-[12px] font-bold text-amber-200/80">
                    {left > 0 ? `Шариков ещё не открыто — ${left}` : 'Все шарики открыты'}
                  </div>
                </div>
              </div>
              {canChest ? (
                <button
                  onClick={doChest}
                  className="mt-3 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-amber-300 to-amber-500 px-4 text-[15px] font-extrabold text-slate-950 transition active:scale-[0.98]"
                >
                  <Gift size={18} />
                  Открыть сундук
                </button>
              ) : (
                <div className="mt-3 flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 text-[13px] text-slate-400">
                  <Check size={16} className="text-emerald-300" />
                  Сегодня уже открыт. Следующий сундук завтра
                </div>
              )}
              {lastChest && <ChestReport result={lastChest} />}
            </div>
          </Section>

          <Section title="Сундук за билеты">
            <div className="flex items-center gap-3 rounded-2xl border border-sky-400/25 bg-sky-500/[0.06] p-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-sky-300/30 bg-sky-500/15 text-sky-300">
                <Ticket size={24} />
              </div>
              <div className="min-w-0 flex-1 text-[15px] font-extrabold text-slate-100">Сундук</div>
              <button
                onClick={doTicketChest}
                disabled={meta.tickets < META_CFG.ticketChest.price}
                className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-gradient-to-br from-sky-300 to-sky-500 px-4 text-[14px] font-extrabold text-slate-950 transition enabled:active:scale-[0.97] disabled:border disabled:border-white/10 disabled:bg-none disabled:text-slate-500"
              >
                <Ticket size={15} />
                {META_CFG.ticketChest.price}
              </button>
            </div>
          </Section>
        </div>
      </div>
      <Toast msg={toast} />
    </Screen>
  );
}

// Карточка предложения: пачка ОП или закрытый шарик
function OfferCard({
  offer,
  coins,
  bought,
  onBuy,
}: {
  offer: ShopOffer;
  coins: number;
  bought: boolean;
  onBuy: () => void;
}) {
  const info = TYPE_INFO[offer.ball];
  const isBall = offer.kind === 'ball';
  const afford = coins >= offer.price;
  return (
    <div
      className={`flex flex-col items-center rounded-2xl border p-3 text-center ${
        bought ? 'border-white/10 bg-white/[0.02] opacity-60' : 'border-amber-400/25 bg-amber-500/[0.06]'
      }`}
    >
      <img src={orbSpriteUrl(offer.ball)} alt="" draggable={false} className="h-12 w-12" />
      <div className="mt-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
        {isBall ? 'Шарик' : 'Очки прокачки'}
      </div>
      <div className="text-[15px] font-extrabold text-slate-100">{isBall ? info.name : `+${offer.amount} ОП`}</div>
      <div className="text-[12px] text-slate-400">{isBall ? 'открывает шарик' : info.name}</div>
      <button
        onClick={onBuy}
        disabled={bought}
        className={`mt-2 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl px-2 text-[13px] font-extrabold transition active:scale-[0.97] ${
          bought
            ? 'border border-white/10 text-emerald-300'
            : afford
              ? 'bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950'
              : 'border border-white/10 text-slate-500'
        }`}
      >
        {bought ? (
          <>
            <Check size={14} />
            Куплено
          </>
        ) : (
          <>
            <Coins size={14} />
            {offer.price}
          </>
        )}
      </button>
    </div>
  );
}

// Итог открытия сундука: монеты, ОП, выпал ли закрытый шарик
function ChestReport({ result }: { result: ChestResult }) {
  const { roll } = result;
  return (
    <div className="mt-3 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2">
      <div className="flex items-center justify-center gap-4 text-[15px] font-extrabold tabular-nums">
        <span className="flex items-center gap-1.5 text-amber-200">
          <Coins size={16} className="text-amber-300" />+{roll.coins}
        </span>
        <span className="flex items-center gap-1.5 text-fuchsia-200">
          <Sparkles size={16} className="text-fuchsia-300" />+{roll.points} ОП
        </span>
      </div>
      <div className="mt-2 flex items-center justify-center gap-2 text-[13px] font-bold text-emerald-300">
        {roll.ball ? (
          <>
            <img src={orbSpriteUrl(roll.ball)} alt="" draggable={false} className="h-8 w-8" />
            {TYPE_INFO[roll.ball].name} — открыт!
          </>
        ) : (
          <span className="text-slate-400">Шарик не выпал</span>
        )}
      </div>
      {roll.legendary && (
        <div className="mt-1 text-center text-[12px] font-bold text-amber-300">Легендарный сундук!</div>
      )}
    </div>
  );
}
