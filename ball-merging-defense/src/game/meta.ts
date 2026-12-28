// ============================================================
// МЕТА-ПРОГРЕССИЯ между забегами: монеты (общие), очки прокачки
// (ОП — отдельно у каждого шарика), колода, открытые шарики,
// деревья навыков, магазин, ежедневный сундук и сундук после забега.
// Чистый TypeScript: без React, без DOM (кроме localStorage,
// который вызывается через обёртку с защитой от ошибок).
// ============================================================

import { ALL_TYPES, CLASSIC_TYPES, CONFIG, type OrbType } from './config';
import {
  NODE_BY_ID,
  SKILL_NODES,
  nextNodePoints,
  refundPointsFor,
  rootId,
  type SkillNode,
  type TypeMods,
} from './skills';
import type { RunConfig } from './engine';

// ---------- Экономика (все цифры прогрессии тут) ----------
export const META_CFG = {
  deckSize: CONFIG.deckSize,
  // ОП за каждую пройденную волну. Делятся поровну между шариками колоды.
  pointsPerWave: 3,
  // монеты за волну w: coinsBase + coinsPerWave * w (сумма по пройденным волнам)
  coinsBase: 5,
  coinsPerWave: 1,
  // при сбросе дерева монеты возвращаются частично (ОП шарика — полностью)
  refundCoinsShare: 0.5,
  // покупка ОП за монеты: только для открытых шариков, пачкой
  points: { price: 25, pack: 5 },
  // сундуки: ежедневный (в магазине) и за билеты. ОП на выпадение шариков не влияют.
  chest: {
    coinsMin: 60,
    coinsMax: 150,
    pointsMin: 1,
    pointsMax: 3,
    // редкий (1 из 50) легендарный сундук: большой ОП-пакет
    legendaryChance: 1 / 50,
    legendaryPointsMin: 6,
    legendaryPointsMax: 10,
    // шанс, что из ежедневного сундука выпадет закрытый шарик («если повезёт»)
    ballChance: 0.1,
  },
  // сундук за билеты: шарики выпадают чаще
  ticketChest: { price: 30, ballChance: 0.35 },
  boosts: {
    essence: { amount: 40, price: 120, title: 'Запас эссенции', desc: '+40 эссенции на старт забега' },
    lives: { amount: 5, price: 200, title: 'Запас жизней', desc: '+5 жизней на старт забега' },
  },
} as const;

export type BoostKind = keyof typeof META_CFG.boosts;

const STORAGE_KEY = 'orbital.meta.v1';

export type PointsMap = Record<OrbType, number>;

export interface MetaState {
  coins: number;
  pts: PointsMap; // очки прокачки по шарикам (ОП)
  owned: OrbType[];
  deck: OrbType[];
  nodes: string[]; // открытые узлы деревьев (id)
  autoAbility: OrbType[]; // шарики, у которых куплена «Автоатака» (авто-линия)
  boosts: Record<BoostKind, number>;
  chestDay: string; // дата последнего открытого ежедневного сундука (YYYY-MM-DD), '' — не открывали
  runs: number;
  bestWave: number;
  shop: ShopState; // ежедневный магазин: предложения на день и купленное
  tickets: number; // билеты: 5 за каждую пройденную волну
  spin: { coins: number } | null; // монеты забега, ждут рулетки (null — рулетки нет)
}

export function emptyPoints(): PointsMap {
  return Object.fromEntries(ALL_TYPES.map((t) => [t, 0])) as PointsMap;
}

export function defaultMeta(): MetaState {
  return {
    coins: 0,
    pts: emptyPoints(),
    owned: [...CLASSIC_TYPES],
    deck: [...CLASSIC_TYPES],
    nodes: [],
    boosts: { essence: 0, lives: 0 },
    chestDay: '',
    runs: 0,
    bestWave: 0,
    autoAbility: [],
    shop: { day: '', offers: [], bought: [] },
    tickets: 0,
    spin: null,
  };
}

// ---------- Сохранение ----------
function readStorage(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveMeta(m: MetaState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(m));
  } catch {
    // хранилище недоступно (приватный режим) — прогресс живёт до перезагрузки
  }
}

// Колода всегда из N уникальных открытых шариков. Если в сохранении
// что-то не так — дополняем из открытых (базовые — первыми).
function fixDeck(deck: unknown, owned: OrbType[]): OrbType[] {
  const out: OrbType[] = [];
  if (Array.isArray(deck)) {
    for (const t of deck) {
      if (typeof t === 'string' && owned.includes(t as OrbType) && !out.includes(t as OrbType)) {
        if (out.length < META_CFG.deckSize) out.push(t as OrbType);
      }
    }
  }
  for (const t of [...CLASSIC_TYPES, ...owned]) {
    if (out.length >= META_CFG.deckSize) break;
    if (owned.includes(t) && !out.includes(t)) out.push(t);
  }
  return out;
}

// Раздача общих очков старой версии (одно число) по открытым шарикам поровну
function migratePoints(total: number, owned: OrbType[]): PointsMap {
  const out = emptyPoints();
  if (total <= 0 || !owned.length) return out;
  const base = Math.floor(total / owned.length);
  const rest = total % owned.length;
  owned.forEach((t, i) => {
    out[t] = base + (i < rest ? 1 : 0);
  });
  return out;
}

// Разбор сохранения (из localStorage или из облака). Любой мусор — значения по умолчанию.
export function parseMeta(input: unknown): MetaState {
  const base = defaultMeta();
  if (!input || typeof input !== 'object') return base;
  try {
    const d = input as Partial<MetaState> & { points?: number };
    const num = (v: unknown, fallback: number) =>
      typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
    const owned = Array.isArray(d.owned)
      ? (d.owned.filter((t) => ALL_TYPES.includes(t as OrbType)) as OrbType[])
      : base.owned;
    const ownedFixed = [...new Set([...CLASSIC_TYPES, ...owned])];
    const nodes = Array.isArray(d.nodes)
      ? [...new Set(d.nodes.filter((id) => typeof id === 'string' && NODE_BY_ID[id]))]
      : [];
    // Старое сохранение: одно общее число очков — раздаём открытым шарикам.
    let pts = emptyPoints();
    if (d.pts && typeof d.pts === 'object') {
      for (const t of ALL_TYPES) pts[t] = num((d.pts as Record<string, unknown>)[t], 0);
    } else {
      pts = migratePoints(num(d.points, 0), ownedFixed);
    }
    return {
      coins: num(d.coins, 0),
      pts,
      owned: ownedFixed,
      deck: fixDeck(d.deck, ownedFixed),
      nodes,
      autoAbility: Array.isArray(d.autoAbility)
        ? [...new Set(d.autoAbility.filter((t) => ALL_TYPES.includes(t as OrbType)))] as OrbType[]
        : [],
      boosts: {
        essence: num(d.boosts?.essence, 0),
        lives: num(d.boosts?.lives, 0),
      },
      chestDay: typeof d.chestDay === 'string' ? d.chestDay : '',
      runs: num(d.runs, 0),
      bestWave: num(d.bestWave, 0),
      shop: parseShop(d.shop),
      tickets: num(d.tickets, 0),
      spin: parseSpin(d.spin),
    };
  } catch {
    return base;
  }
}

// Гостевая мета — на этом устройстве (ключ orbital.meta.v1). Гость играет без входа.
export function loadMeta(): MetaState {
  const raw = readStorage();
  if (!raw) return defaultMeta();
  try {
    return parseMeta(JSON.parse(raw));
  } catch {
    return defaultMeta();
  }
}

// ---------- Дата (локальная для игрока) ----------
export function todayKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function chestReady(m: MetaState, today: string): boolean {
  return m.chestDay !== today;
}

// ---------- Сундуки ----------
export interface ChestRoll {
  coins: number;
  points: number; // ОП одному открытому шарику (pointsBall)
  pointsBall: OrbType;
  ball: OrbType | null; // закрытый шарик, который открыт этим сундуком; null — не выпал
  legendary: boolean;
}

const rangeInt = (lo: number, hi: number, rnd: () => number) => lo + Math.floor(rnd() * (hi - lo + 1));

// Один бросок сундука. Шарик выпадает только с шансом ballChance и только закрытый.
// ОП уходят случайному открытому шарику и на выпадение не влияют.
export function rollChest(m: MetaState, ballChance: number, rnd: () => number = Math.random): ChestRoll {
  const c = META_CFG.chest;
  const coins = rangeInt(c.coinsMin, c.coinsMax, rnd);
  const legendary = rnd() < c.legendaryChance;
  const points = legendary
    ? rangeInt(c.legendaryPointsMin, c.legendaryPointsMax, rnd)
    : rangeInt(c.pointsMin, c.pointsMax, rnd);
  const owned = m.owned.length ? m.owned : ALL_TYPES;
  const pointsBall = owned[Math.floor(rnd() * owned.length)];
  const locked = ALL_TYPES.filter((t) => !m.owned.includes(t));
  const ball = locked.length > 0 && rnd() < ballChance ? locked[Math.floor(rnd() * locked.length)] : null;
  return { coins, points, pointsBall, ball, legendary };
}

// Применить бросок к мете: монеты, ОП, открытие шарика (только если он закрыт)
export function applyChest(m: MetaState, roll: ChestRoll): { meta: MetaState; roll: ChestRoll; opened: boolean } {
  const owned = roll.ball && !m.owned.includes(roll.ball) ? [...m.owned, roll.ball] : m.owned;
  const pts = { ...m.pts, [roll.pointsBall]: m.pts[roll.pointsBall] + roll.points };
  return {
    opened: roll.ball !== null,
    roll,
    meta: { ...m, coins: m.coins + roll.coins, pts, owned },
  };
}

// Ежедневный сундук: один раз в день
export function openChest(m: MetaState, today: string, rnd: () => number = Math.random) {
  const applied = applyChest(m, rollChest(m, META_CFG.chest.ballChance, rnd));
  return { ...applied, meta: { ...applied.meta, chestDay: today } };
}

// Сундук за билеты: сколько угодно раз, пока есть билеты
export function openTicketChest(
  m: MetaState,
  rnd: () => number = Math.random
): { meta: MetaState; roll: ChestRoll; opened: boolean } | { error: string } {
  const price = META_CFG.ticketChest.price;
  if (m.tickets < price) return { error: `Не хватает билетов — нужно ${price}` };
  const applied = applyChest(
    { ...m, tickets: m.tickets - price },
    rollChest(m, META_CFG.ticketChest.ballChance, rnd)
  );
  return applied;
}

// Сколько шариков ещё не открыто (для подсказок в магазине)
export function lockedBallsLeft(m: MetaState): number {
  return ALL_TYPES.filter((t) => !m.owned.includes(t)).length;
}

// ---------- Итоги забега ----------
// Волна, на которой игрок погиб (или сдался), не пройдена: пройдено wave − 1.
// Билеты за каждую пройденную волну
export const TICKETS_PER_WAVE = 5;

function parseSpin(input: unknown): { coins: number } | null {
  if (!input || typeof input !== 'object') return null;
  const c = (input as { coins?: unknown }).coins;
  return typeof c === 'number' && c > 0 ? { coins: Math.floor(c) } : null;
}

export function runReward(waveReached: number) {
  const passed = Math.max(0, waveReached - 1);
  let coins = 0;
  for (let w = 1; w <= passed; w++) coins += META_CFG.coinsBase + META_CFG.coinsPerWave * w;
  return { passed, coins, points: passed * META_CFG.pointsPerWave };
}

// Делим total ОП поровну между шариками колоды (остаток — первым шарикам)
export function splitPoints(total: number, deck: OrbType[]): Partial<PointsMap> {
  const out: Partial<PointsMap> = {};
  if (total <= 0 || !deck.length) return out;
  const base = Math.floor(total / deck.length);
  const rest = total % deck.length;
  deck.forEach((t, i) => {
    out[t] = base + (i < rest ? 1 : 0);
  });
  return out;
}

export interface RunSettlement {
  passed: number;
  coins: number; // монеты за волны: ждут рулетки в меню
  points: number; // ОП всего за волны
  perBall: Partial<PointsMap>; // ОП за волны по шарикам колоды
  tickets: number; // билеты за волны (сразу в баланс)
}

// Итог забега: монеты уходят в рулетку, билеты и ОП начисляются сразу. Чистая функция.
export function settleRun(m: MetaState, waveReached: number): { meta: MetaState; reward: RunSettlement } {
  const r = runReward(waveReached);
  const perBall = splitPoints(r.points, m.deck);
  const pts = { ...m.pts };
  for (const t of ALL_TYPES) pts[t] += perBall[t] ?? 0;
  const tickets = r.passed * TICKETS_PER_WAVE;
  const meta: MetaState = {
    ...m,
    pts,
    tickets: m.tickets + tickets,
    spin: r.coins > 0 ? { coins: (m.spin?.coins ?? 0) + r.coins } : m.spin,
    runs: m.runs + 1,
    bestWave: Math.max(m.bestWave, r.passed),
  };
  return { meta, reward: { passed: r.passed, coins: r.coins, points: r.points, perBall, tickets } };
}

// ---------- Рулетка ----------
// Крутится после забега: монеты забега удваиваются или получают бонус. Монеты забега
// не теряются ни в одном секторе: при любом результате они начисляются.
export interface RouletteSector {
  id: string;
  label: string; // короткая надпись на секторе
  title: string; // полное название для списка
  weight: number; // шанс, сумма весов = 100
  mult: number; // множитель монет забега
  coins: number; // бонус монетами
  tickets: number; // бонус билетами
}

export const ROULETTE: RouletteSector[] = [
  { id: 'x2', label: '×2', title: 'Джекпот: монеты ×2', weight: 5, mult: 2, coins: 0, tickets: 0 },
  { id: 'x15', label: '×1.5', title: 'Монеты ×1.5', weight: 15, mult: 1.5, coins: 0, tickets: 0 },
  { id: 'x13', label: '×1.3', title: 'Монеты ×1.3', weight: 25, mult: 1.3, coins: 0, tickets: 0 },
  { id: 'tickets', label: '+30 билетов', title: 'Бонус: 30 билетов', weight: 20, mult: 1, coins: 0, tickets: 30 },
  { id: 'coins', label: '+200 монет', title: 'Бонус: 200 монет', weight: 20, mult: 1, coins: 200, tickets: 0 },
  { id: 'plain', label: 'Без бонуса', title: 'Монеты без удвоения', weight: 15, mult: 1, coins: 0, tickets: 0 },
];

// Случайный сектор по весам. rnd — источник случайности (в тестах фиксируется).
export function pickSector(rnd: () => number = Math.random): number {
  const total = ROULETTE.reduce((a, s) => a + s.weight, 0);
  let x = rnd() * total;
  for (let i = 0; i < ROULETTE.length; i++) {
    x -= ROULETTE[i].weight;
    if (x < 0) return i;
  }
  return ROULETTE.length - 1;
}

// Крутит рулетку: применяет результат к балансу сразу, чтобы не потерять при закрытии окна.
export function spinRoulette(m: MetaState, sectorIndex: number): { meta: MetaState; sector: RouletteSector; granted: number } | { error: string } {
  if (!m.spin) return { error: 'Монет для рулетки нет' };
  const sector = ROULETTE[sectorIndex];
  const pending = m.spin.coins;
  const granted = Math.round(pending * sector.mult);
  return {
    sector,
    granted,
    meta: {
      ...m,
      coins: m.coins + granted + sector.coins,
      tickets: m.tickets + sector.tickets,
      spin: null,
    },
  };
}

// ---------- Ежедневный магазин ----------
// Каждый день — 6 предложений: пачки ОП для открытых шариков и, иногда, один закрытый шарик.
// Набор фиксируется в сохранении на весь день и не меняется при покупках.
export const SHOP_CFG = {
  slots: 6,
  pointPrice: 5, // монет за 1 ОП (как у пачек прокачки)
  packs: [5, 10, 15, 20], // размеры пачек ОП
  ballPrice: 1000, // закрытый шарик в магазине
  ballChance: 0.5, // вероятность, что в день есть шарик на продажу
} as const;

export interface ShopOffer {
  id: string;
  kind: 'points' | 'ball';
  ball: OrbType;
  amount: number; // ОП пачки; для шарика 0
  price: number; // монеты
}

export interface ShopState {
  day: string; // день, для которого составлен набор ('' — ещё не составляли)
  offers: ShopOffer[];
  bought: string[]; // id предложений, купленных в этот день
}

function parseShop(input: unknown): ShopState {
  const empty: ShopState = { day: '', offers: [], bought: [] };
  if (!input || typeof input !== 'object') return empty;
  const d = input as Partial<ShopState>;
  const offers: ShopOffer[] = Array.isArray(d.offers)
    ? d.offers
        .filter(
          (o): o is ShopOffer =>
            !!o &&
            typeof o.id === 'string' &&
            (o.kind === 'points' || o.kind === 'ball') &&
            ALL_TYPES.includes(o.ball) &&
            typeof o.amount === 'number' &&
            typeof o.price === 'number'
        )
        .slice(0, SHOP_CFG.slots)
    : [];
  const bought = Array.isArray(d.bought) ? d.bought.filter((x) => typeof x === 'string') : [];
  return { day: typeof d.day === 'string' ? d.day : '', offers, bought };
}

// Набор предложений на день. rnd — источник случайности (в тестах фиксируется).
export function rollShop(owned: OrbType[], rnd: () => number = Math.random): ShopOffer[] {
  const shuffle = <T,>(arr: T[]): T[] => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const locked = ALL_TYPES.filter((t) => !owned.includes(t));
  const withBall = locked.length > 0 && rnd() < SHOP_CFG.ballChance;
  const pointSlots = SHOP_CFG.slots - (withBall ? 1 : 0);
  const offers: ShopOffer[] = [];
  const owners = shuffle(owned);
  const used = new Set<string>();
  for (let i = 0; i < pointSlots && owners.length > 0; i++) {
    const ball = owners[i % owners.length];
    // ищем пачку, которой ещё нет в наборе (шариков может быть меньше, чем слотов)
    let amount: number = SHOP_CFG.packs[0];
    for (let tries = 0; tries < 20; tries++) {
      amount = SHOP_CFG.packs[Math.floor(rnd() * SHOP_CFG.packs.length)];
      if (!used.has(`${ball}:${amount}`)) break;
    }
    used.add(`${ball}:${amount}`);
    offers.push({ id: `pts:${ball}:${amount}:${i}`, kind: 'points', ball, amount, price: amount * SHOP_CFG.pointPrice });
  }
  if (withBall) {
    const ball = locked[Math.floor(rnd() * locked.length)];
    offers.push({ id: `ball:${ball}`, kind: 'ball', ball, amount: 0, price: SHOP_CFG.ballPrice });
  }
  return shuffle(offers);
}

// Новый день — новый набор. В тот же день состав не меняется.
export function ensureShop(m: MetaState, today: string, rnd: () => number = Math.random): MetaState {
  if (m.shop.day === today) return m;
  return { ...m, shop: { day: today, offers: rollShop(m.owned, rnd), bought: [] } };
}

// Покупка предложения из сегодняшнего набора
export function buyOffer(m: MetaState, id: string, today: string): { meta: MetaState; error?: string } {
  const cur = ensureShop(m, today);
  const offer = cur.shop.offers.find((o) => o.id === id);
  if (!offer) return { meta: cur, error: 'Этого предложения сегодня нет' };
  if (cur.shop.bought.includes(id)) return { meta: cur, error: 'Уже куплено сегодня' };
  if (offer.kind === 'ball' && cur.owned.includes(offer.ball)) return { meta: cur, error: 'Этот шарик уже открыт' };
  if (cur.coins < offer.price) return { meta: cur, error: `Не хватает монет — нужно ${offer.price}` };
  const next: MetaState = {
    ...cur,
    coins: cur.coins - offer.price,
    shop: { ...cur.shop, bought: [...cur.shop.bought, id] },
  };
  if (offer.kind === 'points') {
    return { meta: { ...next, pts: { ...next.pts, [offer.ball]: next.pts[offer.ball] + offer.amount } } };
  }
  return { meta: { ...next, owned: [...next.owned, offer.ball] } };
}

// ---------- Шарики и колода ----------
export function ownsBall(m: MetaState, t: OrbType) {
  return m.owned.includes(t);
}

export function buyBoost(m: MetaState, kind: BoostKind): { meta: MetaState; error?: string } {
  const b = META_CFG.boosts[kind];
  if (m.coins < b.price) return { meta: m, error: `Не хватает монет — нужно ${b.price}` };
  return { meta: { ...m, coins: m.coins - b.price, boosts: { ...m.boosts, [kind]: m.boosts[kind] + 1 } } };
}

// Покупка пачки ОП шарика за монеты: только для открытых шариков
export function buyPoints(m: MetaState, t: OrbType): { meta: MetaState; error?: string } {
  if (!ownsBall(m, t)) return { meta: m, error: 'Сначала откройте шарик' };
  const { price, pack } = META_CFG.points;
  const cost = price * pack;
  if (m.coins < cost) return { meta: m, error: `Не хватает монет — нужно ${cost}` };
  return { meta: { ...m, coins: m.coins - cost, pts: { ...m.pts, [t]: m.pts[t] + pack } } };
}

// Тап по шарику в инвентаре: входит в колоду / выходит из неё.
export function toggleDeck(m: MetaState, t: OrbType): { meta: MetaState; error?: string } {
  if (!ownsBall(m, t)) return { meta: m, error: 'Шарик ещё не открыт' };
  if (m.deck.includes(t)) return { meta: { ...m, deck: m.deck.filter((x) => x !== t) } };
  if (m.deck.length >= META_CFG.deckSize) {
    return { meta: m, error: `Колода полна — ${META_CFG.deckSize} шариков. Сначала убери один` };
  }
  return { meta: { ...m, deck: [...m.deck, t] } };
}

export function deckReady(m: MetaState) {
  return m.deck.length === META_CFG.deckSize;
}

// ---------- Деревья навыков ----------
// open — открыт; ready — можно открыть; locked — не хватает родителя или шарика;
// blocked — закрыт выбором: открыт другой путь из этой развилки (нужен сброс дерева)
export type NodeStatus = 'open' | 'ready' | 'locked' | 'blocked';

export function nodeStatus(m: MetaState, n: SkillNode): NodeStatus {
  if (m.nodes.includes(n.id)) return 'open';
  if (!ownsBall(m, n.type)) return 'locked';
  const parentOpen = n.parent === rootId(n.type) || m.nodes.includes(n.parent);
  if (!parentOpen) return 'locked';
  if (n.exclusive.some((id) => m.nodes.includes(id))) return 'blocked';
  return 'ready';
}

// Сколько узлов дерева уже открыто (от этого зависит цена следующего)
export function openInTree(m: MetaState, t: OrbType): number {
  return SKILL_NODES.filter((n) => n.type === t && m.nodes.includes(n.id)).length;
}

// Цена в ОП следующего узла дерева шарика: растёт с каждым открытым узлом
export function nodePointsCost(m: MetaState, t: OrbType): number {
  return nextNodePoints(openInTree(m, t));
}

// Причина, почему узел нельзя открыть сейчас (null — можно)
export function unlockBlocker(m: MetaState, n: SkillNode): string | null {
  const st = nodeStatus(m, n);
  if (st === 'open') return 'Уже открыт';
  if (!ownsBall(m, n.type)) return 'Сначала откройте шарик';
  if (st === 'locked') return 'Сначала откройте предыдущий узел ветки';
  if (st === 'blocked') return 'Путь закрыт выбором — сбросьте дерево, чтобы выбрать другой';
  const cost = nodePointsCost(m, n.type);
  if (m.pts[n.type] < cost) return `Нужно очков прокачки этого шарика — ${cost}`;
  if (m.coins < n.coins) return `Нужно монет — ${n.coins}`;
  return null;
}

export function unlockNode(m: MetaState, id: string): { meta: MetaState; error?: string } {
  const n = NODE_BY_ID[id];
  if (!n) return { meta: m, error: 'Нет такого узла' };
  const why = unlockBlocker(m, n);
  if (why) return { meta: m, error: why };
  const cost = nodePointsCost(m, n.type);
  return {
    meta: {
      ...m,
      pts: { ...m.pts, [n.type]: m.pts[n.type] - cost },
      coins: m.coins - n.coins,
      nodes: [...m.nodes, id],
    },
  };
}

// Сброс дерева шарика: все ОП шарика возвращаются, монеты — частично
export function resetTree(m: MetaState, t: OrbType): { meta: MetaState; refundPoints: number; refundCoins: number } {
  const open = SKILL_NODES.filter((n) => n.type === t && m.nodes.includes(n.id));
  const refundPoints = refundPointsFor(open.length);
  const refundCoins = Math.floor(open.reduce((s, n) => s + n.coins, 0) * META_CFG.refundCoinsShare);
  return {
    refundPoints,
    refundCoins,
    meta: {
      ...m,
      pts: { ...m.pts, [t]: m.pts[t] + refundPoints },
      coins: m.coins + refundCoins,
      nodes: m.nodes.filter((id) => !open.some((n) => n.id === id)),
    },
  };
}

export function treeProgress(m: MetaState, t: OrbType) {
  const nodes = SKILL_NODES.filter((n) => n.type === t);
  return { open: nodes.filter((n) => m.nodes.includes(n.id)).length, total: nodes.length };
}

// «Автоатака» шарика: авто-линия этого шарика стреляет сама. Лежит в самом конце одной ветки
// дерева (узел `auto`): покупка открывается, когда этот узел открыт. Покупка за монеты,
// остаётся после сброса дерева.
export const AUTO_ABILITY = { price: 10000 };

export const autoNodeId = (t: OrbType) => `${t}:auto`;

export function hasAutoAbility(m: MetaState, t: OrbType): boolean {
  return m.autoAbility.includes(t);
}

export function autoAbilityBlocker(m: MetaState, t: OrbType): string | null {
  if (!ownsBall(m, t)) return 'Сначала откройте шарик';
  if (hasAutoAbility(m, t)) return 'Автоатака уже куплена';
  if (!m.nodes.includes(autoNodeId(t))) return 'Откройте путь до автоатаки — последний узел левой ветки';
  if (m.coins < AUTO_ABILITY.price) return `Нужно монет — ${AUTO_ABILITY.price}`;
  return null;
}

export function buyAutoAbility(m: MetaState, t: OrbType): { meta: MetaState; error?: string } {
  const why = autoAbilityBlocker(m, t);
  if (why) return { meta: m, error: why };
  return {
    meta: { ...m, coins: m.coins - AUTO_ABILITY.price, autoAbility: [...m.autoAbility, t] },
  };
}

// Суммарные эффекты открытых узлов по каждому типу шарика
export function modsFor(m: MetaState): Partial<Record<OrbType, TypeMods>> {
  const out: Partial<Record<OrbType, TypeMods>> = {};
  for (const id of m.nodes) {
    const n = NODE_BY_ID[id];
    if (!n) continue;
    const acc: TypeMods = out[n.type] ?? {};
    for (const k of Object.keys(n.effect) as (keyof TypeMods)[]) {
      acc[k] = (acc[k] ?? 0) + (n.effect[k] ?? 0);
    }
    out[n.type] = acc;
  }
  return out;
}

// ---------- Старт забега ----------
// Бусты на старт расходуются при запуске: одна штука каждого вида на забег.
export function startRun(m: MetaState): { run: RunConfig; meta: MetaState } {
  const boostE = m.boosts.essence > 0 ? META_CFG.boosts.essence.amount : 0;
  const boostL = m.boosts.lives > 0 ? META_CFG.boosts.lives.amount : 0;
  const run: RunConfig = {
    deck: [...m.deck],
    mods: modsFor(m),
    essenceBonus: boostE,
    livesBonus: boostL,
    autoTypes: [...m.autoAbility],
  };
  const meta: MetaState = {
    ...m,
    boosts: {
      essence: m.boosts.essence > 0 ? m.boosts.essence - 1 : 0,
      lives: m.boosts.lives > 0 ? m.boosts.lives - 1 : 0,
    },
  };
  return { run, meta };
}


export interface PlayerProfile {
  displayName: string;
  createdAt: number;
  updatedAt: number;

  meta: {
    coins: number;
    pts: Record<string, number>;
    owned: string[];
    deck: string[];
    nodes: string[];
    boosts: {
      essence: number;
      lives: number;
    };
    chestDay: string;
    runs: number;
    bestWave: number;
  };

  achievements: Record<string, {
    unlocked: boolean;
    unlockedAt: number | null;
    progress: number;
  }>;

  stats: {
    totalKills: number;
    totalPlayTime: number;
    totalWins: number;
    totalLosses: number;
  };

  settings: {
    musicVolume: number;
    soundVolume: number;
  };
}
