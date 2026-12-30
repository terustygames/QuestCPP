// ============================================================
// ДВИЖОК ИГРЫ. Чистый TypeScript, без React.
// App.tsx вызывает step(dt) 60 раз в секунду и рисует то,
// что лежит в полях этого класса.
// ============================================================

import {
  BOSS_DEFS,
  MINI_DEF,
  MINI_KIND,
  BOSS_IDS,
  bossForWave,
  CLASSIC_TYPES,
  CONFIG,
  CELL,
  GAP,
  GRID_Y,
  COLS,
  ROWS,
  LEAK_AT,
  PATH_SPEED_SCALE,
  CHARGER_KIND,
  STAGE_W,
  STAGE_H,
  accumMul,
  burstMul,
  isAdj,
  cellC,
  pathPoint,
  TYPE_INFO,
  gasRadius,
  type BossId,
  type OrbType,
} from './config';
import type { TypeMods } from './skills';
import { chargeProgress } from './charger';
import { sfx } from './audio';

// Четыре соседние клетки (вверх/вниз/влево/вправо)
// Обменщик и активатор сами не стреляют (активатор срабатывает по таймеру, см. runTriggers)
const NO_SHOT: OrbType[] = ['swap', 'trigger'];
// Копия не копирует: копию, обменщика, активатора и шипастого
const COPY_SKIP: OrbType[] = ['copy', 'swap', 'trigger', 'spiky'];

export function neighbors4(i: number): number[] {
  const r = Math.floor(i / COLS);
  const c = i % COLS;
  const out: number[] = [];
  if (r > 0) out.push(i - COLS);
  if (r < ROWS - 1) out.push(i + COLS);
  if (c > 0) out.push(i - 1);
  if (c < COLS - 1) out.push(i + 1);
  return out;
}

export type Status = 'title' | 'prep' | 'wave' | 'gameover';
export type Mode = 'combine' | 'accumulate';
// Параметры забега, которые передаёт меню: колода, дерево навыков, запасы
export interface RunConfig {
  deck: OrbType[];
  mods: Partial<Record<OrbType, TypeMods>>;
  essenceBonus: number;
  livesBonus: number;
  autoTypes: OrbType[]; // шарики с купленной «Автоатакой»
  coop?: boolean; // кооператив: волны стартует синхронизация, без таймера
}
// Короткие события для UI (виброотклик на телефоне)
export type EngineEvent =
  | 'leak'
  | 'kill'
  | 'boss'
  | 'clear'
  | 'gameover'
  | 'detonate'
  | 'upgrade';

export interface OrbState {
  id: number;
  type: OrbType;
  level: number; // 1 — обычный, 2+ — заряженный (накопление)
  cdUntil: number; // время, до которого шарик на перезарядке
  cdLen: number; // полная длина текущей перезарядки (для кольца на поле)
  bornAt: number; // для анимации появления
  pulse: number; // для анимации "толчка" при слиянии
  fallPx?: number; // на сколько пикселей шарик ещё летит сверху (падение в клетку)
  fallT0?: number; // когда начал падать
  fallDur?: number; // длительность падения, с
  burst?: number; // сколько базовых шариков слито способностью (множитель до 50x)
}

export interface EnemyState {
  id: number;
  p: number; // пройденная дистанция по трассе
  hp: number;
  maxHp: number;
  speed: number;
  radius: number;
  slowUntil: number;
  slowFactor: number;
  stunUntil: number; // время, до которого враг заморожен (паралич)
  dots: { until: number; dps: number }[]; // яды
  marks: { until: number; dps: number }[]; // метки шарика «Метка» (урон во времени, высасывают эссенцию)
  reward: number;
  leakDmg: number;
  boss: boolean;
  mini: boolean; // минибосс (MINI_DEF)
  bossId: number; // 0 — не босс, иначе 1 или 2 (какой именно босс)
  flashUntil: number;
  dead: boolean;
  chargeT: number; // заряжающийся моб: секунд до полной зарядки (выбрано при создании); 0 — обычный
  bornAt: number; // время появления (для заряда)
  foreign?: boolean; // враг напарника (копия, см. Engine.setForeign)
  vulnUntil?: number; // резонанс: до какого времени враг помечен
  vulnMul?: number; // резонанс: множитель урона по помеченному врагу (×)
  burnUntil?: number; // бенгальский: до какого времени враг горит (поджог)
  burnDps?: number; // бенгальский: урон поджога в секунду
}

// Мина и бомба: лежат на трассе, срабатывают сами. Рисуются у обоих игроков.
export interface TrapState {
  id: number;
  kind: 'mine' | 'bomb';
  x: number;
  y: number;
  born: number; // время установки
  arm: number; // мина: время, когда она становится активной
  boomAt: number; // бомба: время взрыва
  fuse: number; // бомба: полная задержка (для полоски на поле)
  life: number; // сколько держится на поле, с
  radius: number; // радиус взрыва, px
  dmg: number; // база урона взрыва
  dmgMul: number; // накопление: множитель урона взрыва
}

// Лужа эликсира: остаётся на трассе после смерти полностью заряженного моба
export interface Puddle {
  id: number;
  p: number; // точка на трассе (пройденная дистанция)
  radius: number; // радиус вдоль трассы, px (в обе стороны)
  until: number; // время, когда лужа исчезает
}

export interface ProjState {
  id: number;
  kind: OrbType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetId: number;
  age: number;
  seed: number;
  life: number;
  trail: { x: number; y: number }[];
  straight?: boolean; // летит прямо (пробой), без самонаведения
  pierceLeft?: number; // сколько врагов ещё пробивает
  hitIds?: number[]; // враги, уже поражённые этим снарядом
  bonus?: number; // бонус комбо: каждый шарик в цепи добавляет урон
  dmgMul?: number; // накопление: множитель урона всех попаданий снаряда
  emitAcc?: number; // бенгальский: время, накопленное до следующего залпа искр
}

// Искра бенгальского шарика: летит быстро, жжёт врага при касании и гаснет
export interface BengalSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  dmg: number; // базовый урон искры (до дерева)
  dmgMul: number; // накопление: множитель урона
}

// Облако газа: не снаряд, а область у цели. Разрастается, держится и жжёт врагов внутри.
export interface GasCloud {
  id: number;
  x: number;
  y: number;
  age: number; // сколько прошло с рождения, с
  life: number; // сколько держится всего, с
  rMax: number; // радиус при полном разлёте, px
  nextTick: number; // время от рождения, когда следующий тик урона
  dmg: number; // база урона за тик (до дерева и накопления)
  slowF: number; // скорость врагов внутри облака (×)
  dmgMul: number; // накопление: множитель урона залпа
  seed: number; // разброс внешнего вида
}

export interface NeedleState {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  ang: number;
  life: number;
  depth: number; // глубина цепной реакции (защита от зацикливания)
  dmgMul: number; // накопление: множитель урона иглы (заряд шипастого)
}

export interface Particle {
  id: number;
  kind: 'spark' | 'ring' | 'text' | 'line' | 'arrow';
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  text: string;
  x2: number;
  y2: number;
}

// Сдвиг id врагов напарника, чтобы не совпадать с моими id
export const FOREIGN_BASE = 1_000_000_000;

// Слияние в накоплении: шарик A перетаскивают на B. Анимация (металлболлы в шейдере)
// идёт в поле ~0.5 с: A перетекает в B, цвета смешиваются, в конце шарик B растёт.
export const MERGE_DUR = 0.5;
export interface MergeFx {
  ax: number; ay: number; // центр шарика A (логические px)
  bx: number; by: number; // центр шарика B
  typeA: OrbType;
  typeB: OrbType;
  t0: number; // игровое время начала
  dur: number;
  popped: boolean; // вспышка и частицы уже выпущены
}

export class Engine {
  mergeFx: MergeFx | null = null;
  // --- состояние игры ---
  status: Status = 'title';
  mode: Mode = 'combine';
  now = 0;
  wave = 1;
  lives = CONFIG.lives;
  essence = CONFIG.essenceStart;
  // почему забег закончился: поражение или сдача (для экрана итогов)
  endReason: 'loss' | 'surrender' = 'loss';
  // модификаторы дерева навыков (задаются в startGame)
  mods: Partial<Record<OrbType, TypeMods>> = {};
  // множитель урона текущего попадания (накопление: залп заряженного шарика)
  private hitMul = 1;

  // --- сущности ---
  grid: (OrbState | null)[] = Array(COLS * ROWS).fill(null);
  enemies: EnemyState[] = [];
  projs: ProjState[] = [];
  // поле напарника: куда враги и снаряды должны прийти по последнему снимку (см. extrapolate)
  remoteEnemyTarget = new Map<number, number>();
  remoteProjTarget = new Map<number, { x: number; y: number }>();
  clouds: GasCloud[] = []; // облака газа (шарик «Газ»)
  traps: TrapState[] = []; // мины и бомбы на трассе (шарики «Мина» и «Бомба»)
  needles: NeedleState[] = [];
  parts: Particle[] = [];

  // --- выбор игрока ---
  sel: number | null = null;

  // Колбэк событий (настраивается из React для виброотклика)
  onEvent?: (ev: EngineEvent) => void;
  private emit(ev: EngineEvent) {
    this.onEvent?.(ev);
  }

  // --- волны ---
  // план спавна: 0 = обычный враг, 1/2 = босс (какой — по BOSS_DEFS), CHARGER_KIND = заряжающийся
  spawnPlan: number[] = [];
  // лужи эликсира на трассе (от мобов, убитых полностью заряженными)
  puddles: Puddle[] = [];
  spawnTimer = 0;
  prepUntil = 0;
  pendingBossId = 0; // босс следующей босс-волны (выбирает рулетка)

  // --- очередь "лопания" шариков (чтобы взрывы шли красиво, с задержкой) ---
  popQueue: { at: number; cell: number; count: number; amp?: boolean }[] = [];
  popQueued = new Set<number>();
  settleDirty = false; // после удаления шарика колонки нужно уплотнить
  pendingFx: { at: number; fn: () => void }[] = []; // вспышки и звуки, которые срабатывают при касании клетки
  abilityCharges = 0; // способности с мобов: каждая даёт 10 секунд накопления
  swapCharges = 0; // эффект «Обмен» с мобов: 5 секунд меняем местами два шарика тапами
  swapUntil: number | null = null; // до какого времени действует «Обмен» (null — не действует)
  swapSel: number | null = null; // первый выбранный шарик «Обмена»
  autoAllCharges = 0; // эффект «Автоатака»: все шарики стреляют сами
  autoAllUntil: number | null = null; // до какого времени действует «Автоатака»
  abilityUntil: number | null = null; // до какого времени действует способность (null — не действует)
  nextAbilityMerge = 0;
  chainCount = 0;
  // Авто-линия: id шариков последней проведённой линии. Линия стреляет сама,
  // когда её шарики перезарядились; новая линия заменяет старую.
  autoLine: number[] | null = null;
  autoTypes: OrbType[] = []; // шарики, для которых куплена авто-атака
  coop = false; // кооператив: старт волны внешний (см. services/coopSession.ts)
  // кооператив: враги напарника (копии для прицеливания; координаты переводятся в at())
  foreign: EnemyState[] = [];
  // урон по врагам напарника, который надо ему отправить: id врага → сумма урона
  outHits: Record<string, number> = {};
  // награды за убийства, которые получит напарник (каждый убитый даёт обоим)
  outKills = 0;
  leakDamage = 0; // всего урона от утечек (для общих жизней в кооперативе)
  maxChain = 0;

  // --- визуальное излучение стрелочек от усиленных соседей ---
  nextArrowEmit = 0;
  arrowPhase = 0;

  // --- бенгальский: искры летящих снарядов (только у своего поля) ---
  bengalSparks: BengalSpark[] = [];

  // --- улучшения по типам ---
  // Делается долгим нажатием на шарик на поле: шарик расходится (исчезает),
  // а уровень его ТИПА в колоде растёт. Улучшенный уровень действует на все
  // шарики этого типа и никуда не девается. Стоимость фиксированная:
  // CONFIG.upgradeCost эссенции за каждое улучшение.
  typeLevels: Record<OrbType, number> = {
    fire: 1,
    ice: 1,
    bolt: 1,
    poison: 1,
    spiky: 1,
    amp: 1,
    nova: 1,
    stun: 1,
    pierce: 1,
    vampire: 1,
    barrage: 1,
    mark: 1,
    gas: 1,
    mine: 1,
    bomb: 1,
    resonance: 1,
    bengal: 1,
    swap: 1,
    copy: 1,
    trigger: 1,
  };

  // --- автоматическое заполнение пустых клеток ---
  nextAutoFill = 0;

  // --- обучение первого матча: пока оно идёт, волна не стартует по таймеру и поле не дозаполняется ---
  tutorialHold = false;

  // --- колода типов шариков: шесть шариков, собранных в инвентаре ---
  deck: OrbType[] = [...CLASSIC_TYPES];
  lastVampAt = -10; // дроссель эссенции от вампира
  // метка высасывает эссенцию из врагов: дробная часть копится до целого
  markDrainAcc = 0;

  // --- статистика и UI-эффекты ---
  kills = 0;
  leaked = 0;
  banner = '';
  bannerUntil = 0;
  shakeCell = -1;
  shakeUntil = 0;
  hurtUntil = 0;
  detonateFlashUntil = 0;

  nextId = 1;

  get enemiesLeft() {
    return this.spawnPlan.length + this.enemies.length;
  }

  // Предпросмотр следующей волны (показываем игроку во время подготовки)
  get nextWaveBoss() {
    return this.wave % CONFIG.bossEvery === 0;
  }
  get nextWaveSize() {
    return this.nextWaveBoss
      ? 4 + this.wave
      : CONFIG.waveCountBase + this.wave * CONFIG.waveCountPer;
  }

  setBanner(t: string, dur = 2) {
    this.banner = t;
    this.bannerUntil = this.now + dur;
  }

  // ============ ЧАСТИЦЫ (визуальные эффекты) ============
  spark(x: number, y: number, color: string, n = 8, spd = 120) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = spd * (0.4 + Math.random());
      this.parts.push({
        id: this.nextId++, kind: 'spark', x, y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: 0.45, maxLife: 0.45, color, size: 3 + Math.random() * 3, text: '', x2: 0, y2: 0,
      });
    }
  }
  // Лопание шарика: белые частицы из центра (для всех типов шариков)
  pop(x: number, y: number) {
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 70 + Math.random() * 130;
      this.parts.push({
        id: this.nextId++, kind: 'spark', x, y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: 0.5, maxLife: 0.5, color: '#ffffff', size: 2.5 + Math.random() * 3, text: '', x2: 0, y2: 0,
      });
    }
    this.ring(x, y, '#ffffff', 46);
  }
  ring(x: number, y: number, color: string, size = 60) {
    this.parts.push({
      id: this.nextId++, kind: 'ring', x, y, vx: 0, vy: 0,
      life: 0.4, maxLife: 0.4, color, size, text: '', x2: 0, y2: 0,
    });
  }
  textP(x: number, y: number, text: string, color: string) {
    this.parts.push({
      id: this.nextId++, kind: 'text', x, y, vx: 0, vy: -34,
      life: 0.8, maxLife: 0.8, color, size: 14, text, x2: 0, y2: 0,
    });
  }
  linkLine(x: number, y: number, x2: number, y2: number, color: string) {
    this.parts.push({
      id: this.nextId++, kind: 'line', x, y, x2, y2, vx: 0, vy: 0,
      life: 0.16, maxLife: 0.16, color, size: 3, text: '',
    });
  }
  // Серая частица-стрелочка, излучаемая из центра усиленного соседнего шарика
  arrowSpark(x: number, y: number, angle?: number) {
    const a = angle ?? Math.random() * Math.PI * 2;
    const spd = 54 + Math.random() * 20;
    this.parts.push({
      id: this.nextId++,
      kind: 'arrow',
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      life: 0.65,
      maxLife: 0.65,
      color: '#cbd5e1',
      size: 9,
      text: '',
      x2: a,
      y2: 0,
    });
  }

  // Находится ли шарик в клетке i под эффектом усиления (рядом с шариком «Усилитель»)
  isAmplified(i: number): boolean {
    if (!this.grid[i]) return false;
    for (const n of neighbors4(i)) {
      const no = this.grid[n];
      if (no && no.type === 'amp') return true;
    }
    return false;
  }

  // Излучение серых частиц-стрелочек из центра всех усиленных соседних шариков
  emitAmpArrows() {
    for (let i = 0; i < this.grid.length; i++) {
      if (!this.isAmplified(i)) continue;
      const c = cellC(i);
      const a = (this.arrowPhase * 1.9 + i * 1.37) % (Math.PI * 2);
      this.arrowSpark(c.x, c.y, a);
    }
    this.arrowPhase++;
  }

  // ============ УПРАВЛЕНИЕ ИГРОЙ ============
  // Случайный тип шарика из текущей колоды.
  // В обычном режиме шипастый выпадает реже остальных.
  private randomOrbType(): OrbType {
    // шарики появляются строго из текущей колоды (в обычном режиме —
    // шесть базовых типов, включая усилитель)
    return this.deck[Math.floor(Math.random() * this.deck.length)];
  }

  // Обучение: фиксированная раскладка из типов колоды. Соседние шарики никогда не совпадают,
  // кроме пары в клетках [2,3] и [2,4] — именно на неё указывает первая подсказка.
  startTutorial() {
    this.tutorialHold = true;
    this.sel = null;
    this.popQueue.length = 0;
    this.popQueued.clear();
    const types = [...new Set(this.deck)];
    const L = types.length;
    const typeAt = (r: number, c: number) => types[(c + 2 * r) % L];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        let type = typeAt(r, c);
        if (r === 2 && c === 4) type = typeAt(2, 3);
        // без падения: шарики стоят на месте сразу, летящих снарядов в обучении нет
        this.grid[i] = {
          id: this.nextId++,
          type,
          level: 1,
          cdUntil: 0,
          cdLen: CONFIG.cooldown,
          bornAt: this.now,
          pulse: this.now,
          fallPx: 0,
          fallT0: this.now,
          fallDur: 0,
        };
      }
    }
    this.emitAmpArrows();
  }

  // Конец обучения (досрочно или по последнему шагу): волна придёт по обычному таймеру.
  endTutorial() {
    if (!this.tutorialHold) return;
    this.tutorialHold = false;
    if (this.status === 'prep') this.prepUntil = this.now + CONFIG.firstPrep;
    this.nextAutoFill = this.now;
  }

  // Заполнить всё поле новыми шариками из колоды (каскадное появление).
  // Глобальное улучшение при этом сохраняется — оно не связано с шариками.
  refillField() {
    this.sel = null;
    this.popQueue.length = 0;
    this.popQueued.clear();
    for (let i = 0; i < this.grid.length; i++) {
      const t0 = this.now + i * 0.03;
      const dur = this.dropTime(i);
      this.grid[i] = {
        id: this.nextId++,
        type: this.randomOrbType(),
        level: 1,
        cdUntil: 0,
        cdLen: CONFIG.cooldown,
        bornAt: t0 + dur - 0.18,
        pulse: this.now,
        fallPx: this.dropDistance(i),
        fallT0: t0,
        fallDur: dur,
      };
    }
    this.emitAmpArrows();
  }

  // Старт забега: колода и дерево навыков из меню, запасы на старт.
  startGame(cfg: RunConfig) {
    this.status = 'prep';
    this.prepUntil = this.now + CONFIG.firstPrep;
    this.nextAutoFill = 0;
    this.pendingBossId = 0;
    this.autoLine = null;
    this.deck = [...cfg.deck];
    this.autoTypes = [...cfg.autoTypes];
    this.coop = !!cfg.coop;
    this.leakDamage = 0;
    this.mods = cfg.mods;
    this.essence = CONFIG.essenceStart + cfg.essenceBonus;
    this.lives = CONFIG.lives + cfg.livesBonus;
    this.endReason = 'loss';
    for (const k of Object.keys(this.typeLevels) as OrbType[]) this.typeLevels[k] = 1;
    this.markDrainAcc = 0;
    this.clouds = [];
    this.traps = [];
    this.bengalSparks = [];
    this.mergeFx = null;
    this.pendingFx = [];
    this.abilityCharges = 0;
    this.swapCharges = 0;
    this.swapUntil = null;
    this.swapSel = null;
    this.autoAllCharges = 0;
    this.autoAllUntil = null;
    this.abilityUntil = null;
    this.refillField();
  }

  // Сдача: забег завершается, итоги считаются по пройденным волнам.
  surrender() {
    if (this.status !== 'prep' && this.status !== 'wave') return;
    this.status = 'gameover';
    this.endReason = 'surrender';
    this.sel = null;
    sfx.gameover();
    this.emit('gameover');
  }

  // Модификатор дерева навыков для типа шарика (0, если узла нет)
  m(t: OrbType, k: keyof TypeMods): number {
    return this.mods[t]?.[k] ?? 0;
  }
  // Урон основного попадания: плоский и процентный бонус дерева
  // Шанс критического попадания (дерево) удваивает урон удара
  hitDmg(base: number, t: OrbType): number {
    const v = (base + this.m(t, 'dmg')) * (1 + this.m(t, 'dmgPct'));
    return Math.random() < this.m(t, 'crit') ? v * 2 : v;
  }

  // Заряд заряжающегося моба: 0 — только появился, 1 — полностью заряжен
  chargeLevel(e: EnemyState): number {
    return chargeProgress(this.now, e.bornAt, e.chargeT);
  }

  // Множитель скорости моба внутри лужи эликсира (не складывается между лужами)
  puddleFactor(e: EnemyState): number {
    if (e.boss && !CONFIG.charger.puddleBoss) return 1;
    return this.puddles.some((pd) => Math.abs(e.p - pd.p) <= pd.radius) ? CONFIG.charger.puddleSpeed : 1;
  }

  // Лужа эликсира на трассе в точке p
  spawnPuddle(p: number) {
    this.puddles.push({
      id: this.nextId++,
      p,
      radius: CONFIG.charger.puddleRadius,
      until: this.now + CONFIG.charger.puddleDuration,
    });
    const pos = this.pt(p);
    this.spark(pos.x, pos.y, '#c084fc', 10, 120);
    this.textP(pos.x, pos.y - 16, 'Лужа эликсира', '#d8b4fe');
    sfx.pop();
  }

  // Случайная цель среди всех живых врагов (для шарика «Метка»)
  randomTarget(): EnemyState | null {
    const alive = this.allEnemies().filter((e) => !e.dead);
    if (!alive.length) return null;
    return alive[Math.floor(Math.random() * alive.length)];
  }

  // Метка высасывает эссенцию из врага: урон метки × CONFIG.markDrain (+ дерево «drain»).
  // Опыта у метки нет: её уровень растёт только улучшениями, как у других типов.
  drainFromMark(dmg: number) {
    this.markDrainAcc += dmg * CONFIG.markDrain * (1 + this.m('mark', 'drain'));
    const whole = Math.floor(this.markDrainAcc);
    if (whole > 0) {
      this.essence += whole;
      this.markDrainAcc -= whole;
    }
  }
  // Перезарядка шарика после выстрела (с учётом дерева)
  arm(o: OrbState) {
    const len = Math.max(0.5, CONFIG.cooldown + this.m(o.type, 'cd'));
    o.cdLen = len;
    o.cdUntil = this.now + len;
  }
  // Какой тип стреляет из клетки. У копии — тип соседа: сначала from (шарик из пары),
  // иначе самый сильный сосед по заряду. Нет подходящего соседа — null.
  firingType(cell: number, from = -1): OrbType | null {
    const o = this.grid[cell];
    if (!o) return null;
    if (o.type !== 'copy') return o.type;
    if (from >= 0 && isAdj(cell, from)) {
      const f = this.grid[from];
      if (f && !COPY_SKIP.includes(f.type)) return f.type;
    }
    let best: OrbState | null = null;
    for (const n of neighbors4(cell)) {
      const x = this.grid[n];
      if (!x || COPY_SKIP.includes(x.type)) continue;
      if (!best || x.level > best.level) best = x;
    }
    return best ? best.type : null;
  }

  // Готов ли шарик сработать в цепи или авто-линии (обменщик и активатор — нет; копия — только с соседом)
  readyToAct(i: number): boolean {
    const o = this.grid[i];
    if (!o || NO_SHOT.includes(o.type) || this.now < o.cdUntil) return false;
    return o.type !== 'copy' || this.firingType(i) !== null;
  }

  // Обменщик: меняется местами с соседним шариком. Сам не стреляет; у обменщика своя перезарядка.
  swapOrbs(a: number, b: number) {
    const A = this.grid[a];
    const B = this.grid[b];
    if (!A || !B) return;
    const s = A.type === 'swap' ? a : b;
    const S = this.grid[s];
    if (!S) return;
    this.sel = null;
    if (this.now < S.cdUntil) {
      this.err('Обменщик ещё перезаряжается');
      this.shake(s);
      return;
    }
    // шарик, который сейчас стреляет в очереди, не трогаем
    if (this.popQueued.has(a) || this.popQueued.has(b)) {
      this.err('Этот шарик сейчас стреляет');
      this.shake(a);
      this.shake(b);
      return;
    }
    this.grid[a] = B;
    this.grid[b] = A;
    S.cdLen = Math.max(0.5, CONFIG.swap.cd + this.m('swap', 'cd'));
    S.cdUntil = this.now + S.cdLen;
    const ca = cellC(a);
    const cb = cellC(b);
    this.linkLine(ca.x, ca.y, cb.x, cb.y, TYPE_INFO.swap.color);
    this.ring(ca.x, ca.y, TYPE_INFO.swap.color, 40);
    this.ring(cb.x, cb.y, TYPE_INFO.swap.color, 40);
    A.pulse = this.now;
    B.pulse = this.now;
    sfx.swap();
  }

  // Активатор: раз в перезарядку сам запускает атаку всех соседних шариков.
  // Соседи стреляют сразу (даже если их перезарядка не прошла) и перезаряжаются заново.
  // Без соседей, которые могут стрелять, активатор ждёт и перезарядку не тратит.
  runTriggers() {
    if (this.status === 'gameover') return;
    const g = this.typeLevels.trigger - 1;
    const count = CONFIG.trigger.shots + g + this.m('trigger', 'shots');
    for (let i = 0; i < this.grid.length; i++) {
      const t = this.grid[i];
      if (!t || t.type !== 'trigger' || this.now < t.cdUntil) continue;
      const targets = neighbors4(i).filter((n) => {
        const x = this.grid[n];
        return !!x && !NO_SHOT.includes(x.type) && (x.type !== 'copy' || this.firingType(n) !== null);
      });
      if (!targets.length) continue;
      const c = cellC(i);
      this.ring(c.x, c.y, TYPE_INFO.trigger.color, 54);
      sfx.trigger();
      for (const n of targets) {
        const x = this.grid[n];
        if (!x) continue;
        const nc = cellC(n);
        this.linkLine(c.x, c.y, nc.x, nc.y, TYPE_INFO.trigger.color);
        if (x.type === 'spiky') {
          this.detonateSpiky(n, 0);
          continue;
        }
        this.fireOrb(n, count);
        this.arm(x);
      }
      t.cdLen = Math.max(0.5, CONFIG.trigger.cd + this.m('trigger', 'cd'));
      t.cdUntil = this.now + t.cdLen;
      t.pulse = this.now;
    }
  }

  // Число снарядов залпа: базовое + дерево (шквал — от уровня типа)
  shotCount(t: OrbType, count: number): number {
    const g = this.typeLevels[t] - 1;
    const base = t === 'barrage' ? Math.max(count, 5 + g) : count;
    return base + this.m(t, 'shots');
  }
  // Усиление соседей усилителя: ×2 и дерево усилителя
  ampFactor(): number {
    return 2 + this.m('amp', 'amp');
  }

  startWave() {
    this.status = 'wave';
    const bossWave = this.wave % CONFIG.bossEvery === 0;
    const normals = bossWave ? 4 + this.wave : CONFIG.waveCountBase + this.wave * CONFIG.waveCountPer;
    this.spawnPlan = [];
    if (bossWave) {
      // если босс ещё не выбран (страховка) — берём случайного
      if (!this.pendingBossId) this.pendingBossId = BOSS_IDS[Math.floor(Math.random() * BOSS_IDS.length)];
      this.spawnPlan.push(this.pendingBossId);
    }
    for (let i = 0; i < normals; i++) {
      const charger =
        !bossWave && this.wave >= CONFIG.charger.fromWave && Math.random() < CONFIG.charger.chance;
      this.spawnPlan.push(charger ? CHARGER_KIND : 0);
    }
    // минибосс: не больше одного за волну, на обычной волне, начиная с miniFromWave
    if (!bossWave && this.wave >= CONFIG.miniFromWave && Math.random() < CONFIG.miniChance) {
      const at = Math.floor(Math.random() * this.spawnPlan.length);
      this.spawnPlan.splice(at, 0, MINI_KIND);
    }
    this.spawnTimer = 0.4;
    sfx.waveStart();
  }

  // Точка трассы по пройденной дистанции (одна трасса для обоих полей)
  pt(p: number) {
    return pathPoint(p);
  }

  // Точка врага в координатах моего поля. Враг напарника: его поле повёрнуто
  // по вертикали (сверху), поэтому y переворачивается.
  at(e: EnemyState) {
    const q = pathPoint(e.p);
    return e.foreign ? { x: q.x, y: -q.y, tx: q.tx, ty: -q.ty } : q;
  }

  // Все враги, по которым могут попасть мои снаряды (свои и напарника)
  allEnemies(): EnemyState[] {
    return this.foreign.length ? [...this.enemies, ...this.foreign] : this.enemies;
  }

  // Кооператив: список врагов напарника со снимка (копии, см. at())
  // srcNow — часы напарника в момент снимка: его времена (замедление, паралич, метка,
  // рождение) переводятся на мои часы, иначе сравнение с моим now было бы неверным.
  setForeign(list: EnemyState[], srcNow = this.now) {
    const shift = this.now - srcNow;
    this.foreign = list
      .filter((e) => !e.dead)
      .map((e) => ({
        ...e,
        id: e.id + FOREIGN_BASE,
        foreign: true,
        dots: [],
        marks: [],
        slowUntil: e.slowUntil + shift,
        stunUntil: e.stunUntil + shift,
        bornAt: e.bornAt + shift,
        vulnUntil: e.vulnUntil === undefined ? undefined : e.vulnUntil + shift,
        burnUntil: e.burnUntil === undefined ? undefined : e.burnUntil + shift,
      }));
  }

  // Кооператив: удар по моему врагу от напарника (его снаряд или игла)
  // Урон уже посчитан у напарника (с его уязвимостью), здесь только вычитаем.
  applyHit(id: number, d: number) {
    const e = this.enemies.find((x) => x.id === id && !x.dead);
    if (!e) return;
    e.hp -= d;
    e.flashUntil = this.now + 0.08;
    const pos = this.at(e);
    this.textP(pos.x, pos.y - 18, String(Math.round(d)), '#7dd3fc');
  }

  // Кооператив: награда за убийство, которую получил напарник
  creditShared(n: number) {
    this.essence += n;
  }

  // Забрать накопленный урон по врагам напарника (для отправки)
  takeHits(): [number, number][] {
    const out = Object.entries(this.outHits).map(([k, v]) => [Number(k), Math.round(v * 10) / 10] as [number, number]);
    this.outHits = {};
    return out;
  }

  takeKills(): number {
    const k = Math.round(this.outKills);
    this.outKills = 0;
    return k;
  }

  // Кооператив: принудительный конец забега (общие жизни закончились)
  forceGameOver() {
    if (this.status === 'gameover') return;
    this.lives = 0;
    this.status = 'gameover';
    sfx.gameover();
    this.emit('gameover');
  }

  // Кооператив, поле напарника: время и движение врагов между снимками
  extrapolate(dt: number) {
    this.now += dt;
    // Поле напарника: враги и снаряды не прыгают на каждом снимке. Картинка плавно подтягивается
    // к цели (где они должны быть по последнему снимку, с поправкой на задержку сети).
    const k = Math.min(1, dt * 6);
    for (const e of this.enemies) {
      const slowF = this.now < e.slowUntil ? e.slowFactor : 1;
      const step = (this.now < e.stunUntil ? 0 : e.speed) * slowF * dt;
      e.p += step;
      const t = this.remoteEnemyTarget.get(e.id);
      if (t !== undefined) {
        const nt = t + step;
        this.remoteEnemyTarget.set(e.id, nt);
        e.p += (nt - e.p) * k;
      }
    }
    // снаряды и шипы летят по последней скорости (между снимками)
    for (const p of this.projs) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      const t = this.remoteProjTarget.get(p.id);
      if (t !== undefined) {
        t.x += p.vx * dt;
        t.y += p.vy * dt;
        p.x += (t.x - p.x) * k;
        p.y += (t.y - p.y) * k;
      }
    }
    // искры бенгальского между снимками летят дальше
    for (const s of this.bengalSparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.age += dt;
    }
    this.bengalSparks = this.bengalSparks.filter((s) => s.age < s.life);
    for (const n of this.needles) {
      n.x += n.dx * 540 * dt;
      n.y += n.dy * 540 * dt;
      n.life -= dt;
    }
    for (const c of this.clouds) c.age += dt;
    this.projs = this.projs.filter((p) => p.life > 0);
    this.needles = this.needles.filter((n) => n.life > 0);
    this.clouds = this.clouds.filter((c) => c.age < c.life);
  }

  callWaveNow() {
    if (this.coop) return;
    if (this.tutorialHold) return; // в обучении волну не запускаем // в кооперативе волну запускают оба игрока сами (готовность)
    if (this.status !== 'prep') return;
    this.essence += CONFIG.callBonus;
    this.textP(STAGE_W / 2, 120, `${CONFIG.callBonus} эссенции`, '#7dd3fc');
    this.startWave();
  }

  spawnInterval() {
    const base = this.wave % CONFIG.bossEvery === 0 ? 1.15 : CONFIG.spawnInterval;
    return Math.max(CONFIG.spawnIntervalMin, base - this.wave * 0.03);
  }

  // Гравитация: в каждой колонке шарики опускаются к низу и занимают пустоты.
  // Пустые клетки остаются сверху, туда можно поставить шарик тапом.
  settleColumns() {
    const old = this.grid.slice();
    for (let i = 0; i < this.grid.length; i++) this.grid[i] = null;
    const moved = new Map<number, number>();
    for (let c = 0; c < COLS; c++) {
      let write = ROWS - 1;
      for (let r = ROWS - 1; r >= 0; r--) {
        const i = r * COLS + c;
        const o = old[i];
        if (!o) continue;
        const j = write * COLS + c;
        this.grid[j] = o;
        if (j !== i) {
          moved.set(i, j);
          o.fallPx = (write - r) * (CELL + GAP);
          o.fallT0 = this.now;
          o.fallDur = 0.3;
        }
        write--;
      }
    }
    if (moved.size === 0) return;
    // индексы клеток, которые хранятся в других местах, переносим вслед за шариками
    const remap = (k: number) => moved.get(k) ?? k;
    if (this.sel !== null) this.sel = remap(this.sel);
    this.popQueue = this.popQueue.map((q) => ({ ...q, cell: remap(q.cell) }));
    this.popQueued = new Set(Array.from(this.popQueued, remap));
    if (this.autoLine) this.autoLine = this.autoLine.map(remap);
  }

  // kind: 0 = обычный враг, 1..4 = босс (BOSS_DEFS), CHARGER_KIND = заряжающийся моб
  spawnEnemy(kind: number) {
    const w = this.wave;
    const charger = kind === CHARGER_KIND;
    const mini = kind === MINI_KIND;
    const boss = BOSS_IDS.includes(kind as BossId) && !charger && !mini;
    // T выбирается при создании моба
    const chargeT = charger
      ? CONFIG.charger.chargeMin + Math.random() * (CONFIG.charger.chargeMax - CONFIG.charger.chargeMin)
      : 0;
    const def = boss ? BOSS_DEFS[kind as BossId] : null;
    const baseHp = CONFIG.enemyHp * Math.pow(CONFIG.enemyHpGrowth, w - 1);
    const baseSpeed = Math.min(CONFIG.enemySpeedCap, CONFIG.enemySpeed + (w - 1) * CONFIG.enemySpeedGrowth);
    const hp = boss
      ? Math.round(CONFIG.bossHp * def!.hpMult * Math.pow(CONFIG.bossHpGrowth, w / CONFIG.bossEvery - 1))
      : mini
        ? Math.round(baseHp * MINI_DEF.hpMult)
        : Math.round(baseHp);
    this.enemies.push({
      id: this.nextId++, p: 0, hp, maxHp: hp,
      speed: (boss
        ? CONFIG.bossSpeed * def!.speedMult
        : mini
          ? baseSpeed * MINI_DEF.speedMult
          : baseSpeed) * PATH_SPEED_SCALE,
      radius: boss ? def!.radius : mini ? MINI_DEF.radius : 14,
      slowUntil: 0, slowFactor: 1, stunUntil: 0, dots: [], marks: [],
      reward: boss ? def!.reward : mini ? MINI_DEF.reward : CONFIG.enemyReward,
      leakDmg: boss ? CONFIG.bossLeak : mini ? MINI_DEF.leakDmg : 1,
      boss, mini, bossId: boss ? kind : 0, flashUntil: 0, dead: false,
      chargeT, bornAt: this.now,
    });
    if (boss) this.emit('boss');
  }

  // ============ ДЕЙСТВИЯ ИГРОКА ============
  // Поместить новый шарик в пустую клетку. Бесплатно:
  // автоматически (nextAutoFill) или по тапу игрока в пустую клетку.
  // Время падения в клетку: нижние ряды падают дольше
  dropTime(cell: number) {
    return 0.2 + Math.floor(cell / COLS) * 0.06;
  }

  // Расстояние падения: старт выше стола, за его верхней кромкой (там шарик не виден)
  dropDistance(cell: number) {
    return (Math.floor(cell / COLS) + 1) * (CELL + GAP) + 60;
  }

  placeOrbAt(cell: number, auto = false) {
    if (this.grid[cell]) return;
    const type = this.randomOrbType();
    const dur = this.dropTime(cell);
    this.grid[cell] = {
      id: this.nextId++,
      type,
      level: 1,
      cdUntil: 0,
      cdLen: CONFIG.cooldown,
      bornAt: this.now + dur - 0.18,
      pulse: this.now,
      fallPx: this.dropDistance(cell),
      fallT0: this.now,
      fallDur: dur,
    };
    this.popQueued.delete(cell);
    // вспышка, искры и звук — в момент касания клетки, а не при появлении над столом
    this.pendingFx.push({
      at: this.now + dur,
      fn: () => {
        const c = cellC(cell);
        this.ring(c.x, c.y, TYPE_INFO[type].color, auto ? 46 : 60);
        this.spark(c.x, c.y, TYPE_INFO[type].color, auto ? 4 : 6, 90);
        if (type === 'amp') {
          for (const n of neighbors4(cell)) {
            if (this.grid[n]) {
              const nc = cellC(n);
              this.arrowSpark(nc.x, nc.y);
            }
          }
        } else if (this.isAmplified(cell)) {
          this.arrowSpark(c.x, c.y);
        }
        if (auto) sfx.place();
        else sfx.buy();
      },
    });
  }

  // Улучшение типа (долгое нажатие на шарик на поле): шарик расходится —
  // исчезает из клетки, а уровень его типа в колоде растёт на 1.
  // Действует на все шарики этого типа, никуда не исчезает.
  // Стоимость фиксированная: CONFIG.upgradeCost эссенции за уровень.
  // Улучшение типа по клику на колоду: эссенция, шарик с поля не тратится.
  // Уровень растёт у всех шариков этого типа (их сила берётся из typeLevels).
  // Можно ли сейчас улучшить тип: он в колоде и хватает эссенции (для серого вида в колоде)
  canUpgrade(t: OrbType): boolean {
    return this.deck.includes(t) && this.essence >= CONFIG.upgradeCost;
  }

  upgradeType(t: OrbType) {
    if (!this.deck.includes(t)) return;
    if (this.essence < CONFIG.upgradeCost) {
      this.err(`Не хватает эссенции, нужно ${CONFIG.upgradeCost}`);
      return;
    }
    this.essence -= CONFIG.upgradeCost;
    this.typeLevels[t] += 1;
    for (const cell of this.grid) {
      if (cell && cell.type === t) cell.pulse = this.now;
    }
    sfx.upgrade();
    this.emit('upgrade');
  }

  err(msg: string) {
    this.setBanner(msg, 1.4);
    sfx.err();
  }
  shake(i: number) {
    this.shakeCell = i;
    this.shakeUntil = this.now + 0.35;
  }

  // Клик по клетке: выбор -> действие с соседом
  clickCell(i: number) {
    if (this.swapUntil !== null) {
      this.swapTap(i);
      return;
    }
    const o = this.grid[i];
    if (this.sel === i) {
      this.sel = null;
      sfx.cancel();
      return;
    }
    if (this.sel === null) {
      if (o) {
        this.sel = i;
        sfx.select();
      }
      return;
    }
    const a = this.grid[this.sel];
    if (!a) {
      this.sel = o ? i : null;
      return;
    }
    if (!o) {
      this.sel = null;
      return;
    }
    if (!isAdj(this.sel, i)) {
      this.sel = i; // далёкая клетка — просто перебираем выбор
      sfx.select();
      return;
    }
    // совмещение: соседи стреляют; накопление: слияние только проведением пальца (см. GameStage)
    if (this.mode === 'combine') this.firePair(this.sel, i);
    else this.sel = null;
  }

  // Режим накопления: сливаем два ОДИНАКОВЫХ шарика в один.
  // Уровни заряда СКЛАДЫВАЮТСЯ (шарик 5 и шарик 3 дают 8).
  // Заряд остаётся на шарике, который нажали ВТОРЫМ (b).
  // Шипастый можно сливать с любым шариком: заряд ляжет на тип
  // шарика, нажатого вторым.
  mergePair(a: number, b: number) {
    const A = this.grid[a];
    const B = this.grid[b];
    if (!A || !B) return;
    if (A.type === 'swap' || B.type === 'swap') {
      this.swapOrbs(a, b);
      return;
    }
    if (A.type === 'trigger' || B.type === 'trigger') {
      this.err('Активатор не копит заряд — он срабатывает сам');
      this.shake(a);
      this.shake(b);
      this.sel = null;
      return;
    }
    if (A.type !== B.type && A.type !== 'spiky' && B.type !== 'spiky') {
      this.err('Накопление — одинаковые шарики, шипастый — с любым');
      this.shake(a);
      this.shake(b);
      return;
    }
    if (A.level + B.level > CONFIG.maxLevel) {
      this.err(`Заряд выше максимума — ${CONFIG.maxLevel}`);
      this.shake(b);
      return;
    }
    B.level += A.level;
    if (this.abilityUntil !== null) B.burst = (A.burst ?? 1) + (B.burst ?? 1);
    B.pulse = this.now;
    this.grid[a] = null;
    this.settleDirty = true;
    this.popQueued.delete(a);
    this.sel = null;
    // шарик A перетекает в B (анимация в шейдере); вспышка и числа — когда дошли (см. step)
    const ca = cellC(a);
    const cb = cellC(b);
    this.mergeFx = {
      ax: ca.x, ay: ca.y, bx: cb.x, by: cb.y,
      typeA: A.type, typeB: B.type,
      t0: this.now, dur: MERGE_DUR, popped: false,
    };
    sfx.merge();
  }

  // Режим совмещения: два соседних шарика стреляют.
  // Цепь — только из одинаковых шариков, НО шипастый можно
  // соединять с любым другим шариком.
  firePair(a: number, b: number) {
    const A = this.grid[a];
    const B = this.grid[b];
    if (!A || !B) return;
    if (A.type === 'swap' || B.type === 'swap') {
      this.swapOrbs(a, b);
      return;
    }
    if (A.type === 'trigger' || B.type === 'trigger') {
      this.err('Активатор срабатывает сам — поставь его рядом с шариками');
      this.shake(a);
      this.shake(b);
      this.sel = null;
      return;
    }
    if (A.type !== B.type && A.type !== 'spiky' && B.type !== 'spiky' && A.type !== 'copy' && B.type !== 'copy') {
      this.err('Цепь — только одинаковые шарики (шипастый — с любым, копия — с любым)');
      this.shake(a);
      this.shake(b);
      this.sel = null;
      return;
    }
    this.setAutoLine([a, b]);
    if (this.now < A.cdUntil || this.now < B.cdUntil) {
      this.err('Шарики ещё перезаряжаются');
      this.shake(this.now < A.cdUntil ? a : b);
      return;
    }
    if ((A.type === 'copy' && this.firingType(a, b) === null) || (B.type === 'copy' && this.firingType(b, a) === null)) {
      this.err('Копия — рядом нет шарика, который можно скопировать');
      this.shake(a);
      this.shake(b);
      this.sel = null;
      return;
    }
    const ca = cellC(a);
    const cb = cellC(b);
    this.linkLine(ca.x, ca.y, cb.x, cb.y, '#22d3ee');

    // Пара — это цепь из двух шариков: комбо-бонус +2 к каждому снаряду.
    // Шипастый не стреляет — лопает и выпускает иглы.
    // Копия стреляет как шарик из пары (если он подходит), иначе как самый сильный сосед.
    if (A.type !== 'spiky') {
      this.fireOrb(a, 2, 2, 1, b);
      this.arm(A);
    }
    if (B.type !== 'spiky') {
      this.fireOrb(b, 2, 2, 1, a);
      this.arm(B);
    }
    if (A.type === 'spiky') this.detonateSpiky(a, 0);
    if (B.type === 'spiky' && this.grid[b]) this.detonateSpiky(b, 0);
    this.sel = null;
  }

  // Цепочка выстрела (режим совмещения): проведённая линия по соседним
  // шарикам (2 и больше, зигзаги и углы разрешены). Все готовые шарики
  // стреляют сразу — по 2 снаряда каждый; шипастые в цепочке лопаются;
  // шарики на перезарядке пропускаются (подожди и повтори линию).
  fireChain(cells: number[]) {
    this.setAutoLine(cells);
    const ready: number[] = [];
    for (const i of cells) {
      if (this.readyToAct(i)) ready.push(i);
    }
    if (!ready.length) {
      this.err('Шарики в цепи ещё перезаряжаются');
      return;
    }
    for (let k = 1; k < cells.length; k++) {
      const ca = cellC(cells[k - 1]);
      const cb = cellC(cells[k]);
      this.linkLine(ca.x, ca.y, cb.x, cb.y, '#22d3ee');
    }
    let fired = 0;
    // комбо: каждый шарик в цепи добавляет +1 урона всем снарядам цепи
    const bonus = ready.length;
    for (const i of ready) {
      const o = this.grid[i];
      if (!o) continue;
      if (o.type === 'spiky') {
        this.detonateSpiky(i, 0);
        continue;
      }
      this.fireOrb(i, 2, bonus);
      this.arm(o);
      fired++;
    }
    this.sel = null;
  }

  // ---------- Авто-линия ----------
  // Моды авто-линии суммируются по колоде (узлы дерева любых шариков в колоде):
  //  autoGap   — сколько шариков линии может пропасть, не сломав её
  //  autoPct   — % урона авто-залпов
  //  autoShots — снарядов в каждом авто-залпе (+N к двум базовым)
  //  autoCd    — секунды, на которые авто-залп сокращает перезарядку
  autoMod(k: 'autoGap' | 'autoPct' | 'autoShots' | 'autoCd'): number {
    let sum = 0;
    for (const t of this.deck) sum += this.m(t, k);
    return sum;
  }

  // Запоминаем линию по id шариков. Шипастый в авто-линии не входит:
  // он лопается при выстреле, а не стреляет.
  setAutoLine(cells: number[]) {
    const ids: number[] = [];
    for (const i of cells) {
      const o = this.grid[i];
      if (o && o.type !== 'spiky' && !NO_SHOT.includes(o.type)) ids.push(o.id);
    }
    if (ids.length < 2) return;
    // авто-линия только из шариков с купленной «Автоатакой»
    const lacks = cells.some((i) => {
      const o = this.grid[i];
      return o && o.type !== 'spiky' && !NO_SHOT.includes(o.type) && !this.autoTypes.includes(o.type);
    });
    if (lacks) {
      return;
    }
    this.autoLine = ids;
  }

  stopAutoLine() {
    if (!this.autoLine) return;
    this.autoLine = null;
  }

  // Перезарядка авто-залпа: как обычный залп, но короче на autoCd.
  armAuto(o: OrbState) {
    const len = Math.max(0.5, CONFIG.cooldown + this.m(o.type, 'cd') - this.autoMod('autoCd'));
    o.cdLen = len;
    o.cdUntil = this.now + len;
  }

  // Каждый кадр: готовые шарики линии стреляют залпом (только в режиме совмещения).
  runAutoLine() {
    if (!this.autoLine || this.mode !== 'combine' || this.status === 'gameover') return;
    const cells: number[] = [];
    let missing = 0;
    for (const id of this.autoLine) {
      const i = this.grid.findIndex((o) => o?.id === id);
      if (i < 0) missing++;
      else cells.push(i);
    }
    if (missing > this.autoMod('autoGap') || cells.length < 2) {
      this.autoLine = null;
      return;
    }
    const ready = cells.filter((i) => {
      const o = this.grid[i];
      return o && o.type !== 'spiky' && this.readyToAct(i);
    });
    if (!ready.length) return;
    const bonus = ready.length;
    const shots = 2 + this.autoMod('autoShots');
    const mul = 1 + this.autoMod('autoPct') / 100;
    for (const i of ready) {
      const o = this.grid[i];
      if (!o) continue;
      this.fireOrb(i, shots, bonus, mul);
      this.armAuto(o);
    }
  }

  // ---------- Способность «Накопление» ----------

  // Включить способность: 10 секунд режим накопления, соседние одинаковые шарики сливаются сами
  useAbility() {
    if (!CONFIG.effectsEnabled) return;
    if (this.abilityCharges <= 0 || this.abilityUntil !== null || this.status === 'gameover') return;
    this.abilityCharges--;
    this.abilityUntil = this.now + CONFIG.abilityDuration;
    this.nextAbilityMerge = this.now;
    this.mode = 'accumulate';
    this.sel = null;
    this.textP(STAGE_W / 2, GRID_Y - 14, 'Авто-накопление 10 с', '#fde68a');
    sfx.modeOn();
  }

  // Конец способности: шарики НЕ лопаются, режим остаётся накоплением —
  // можно дальше проводить пальцем. Выпустить накопленное можно, вернув совмещение.
  endAbility() {
    this.abilityUntil = null;
    this.sel = null;
  }

  // ---------- Эффект «Обмен» ----------
  // 5 секунд: тап по шарику выбирает его, тап по другому шарику меняет их местами.
  useSwap() {
    if (!CONFIG.effectsEnabled) return;
    if (this.swapCharges <= 0 || this.swapUntil !== null || this.status === 'gameover') return;
    this.swapCharges--;
    this.swapUntil = this.now + CONFIG.swapDuration;
    this.swapSel = null;
    this.sel = null;
    this.textP(STAGE_W / 2, GRID_Y - 14, 'Обмен 5 с', '#7dd3fc');
    sfx.modeOn();
  }

  endSwap() {
    this.swapUntil = null;
    this.swapSel = null;
  }

  // ---------- Эффект «Автоатака» ----------
  // 10 секунд каждый готовый шарик поля стреляет сам, без тапов и без линии (шипастый и служебные — нет).
  useAutoAll() {
    if (!CONFIG.effectsEnabled) return;
    if (this.autoAllCharges <= 0 || this.autoAllUntil !== null || this.status === 'gameover') return;
    if (this.abilityUntil !== null) return; // во время «Накопления» не включаем
    this.autoAllCharges--;
    this.autoAllUntil = this.now + CONFIG.autoAllDuration;
    this.sel = null;
    if (this.mode === 'accumulate') this.toggleMode(); // стреляем в режиме совмещения
    this.textP(STAGE_W / 2, GRID_Y - 14, 'Автоатака 10 с', '#6ee7b7');
    sfx.modeOn();
  }

  // Каждый кадр: готовые шарики стреляют залпом и уходят на перезарядку (как авто-линия)
  runAutoAll() {
    if (this.autoAllUntil === null || this.mode !== 'combine' || this.status === 'gameover') return;
    const shots = 2 + this.autoMod('autoShots');
    const mul = 1 + this.autoMod('autoPct') / 100;
    for (let i = 0; i < this.grid.length; i++) {
      const o = this.grid[i];
      if (!o || o.type === 'spiky' || !this.readyToAct(i)) continue;
      this.fireOrb(i, shots, 0, mul);
      this.armAuto(o);
    }
  }

  // Тап во время «Обмена»: первый шарик выбирается, второй — меняется с ним местами.
  // Тап по пустой клетке отменяет выбор. Шарик, который сейчас стреляет, не трогаем.
  swapTap(i: number) {
    if (!this.grid[i]) {
      this.swapSel = null;
      return;
    }
    if (this.swapSel === null) {
      this.swapSel = i;
      sfx.select();
      return;
    }
    if (this.swapSel === i) {
      this.swapSel = null;
      sfx.cancel();
      return;
    }
    const a = this.swapSel;
    const b = i;
    this.swapSel = null;
    if (this.popQueued.has(a) || this.popQueued.has(b)) {
      this.err('Этот шарик сейчас стреляет');
      this.shake(a);
      this.shake(b);
      return;
    }
    const A = this.grid[a]!;
    const B = this.grid[b]!;
    this.grid[a] = B;
    this.grid[b] = A;
    const ca = cellC(a);
    const cb = cellC(b);
    this.linkLine(ca.x, ca.y, cb.x, cb.y, '#7dd3fc');
    this.ring(ca.x, ca.y, '#7dd3fc', 40);
    this.ring(cb.x, cb.y, '#7dd3fc', 40);
    A.pulse = this.now;
    B.pulse = this.now;
    sfx.swap();
  }

  // Шарик, который можно сливать сам собой и проведением пальцем.
  // Ловушки-переключатели не сливаются. Шипастый тоже не участвует: иначе он становится
  // «воронкой», в которую стекаются все соседи (ручное слияние парой по-прежнему с любым).
  absorbable(o: OrbState): boolean {
    return o.type !== 'trigger' && o.type !== 'swap' && o.type !== 'spiky';
  }

  // Слить шарик from в шарик into: заряд складывается; во время способности складывается и множитель
  absorb(from: number, into: number) {
    const F = this.grid[from];
    const I = this.grid[into];
    if (!F || !I) return;
    I.level = Math.min(CONFIG.maxLevel, I.level + F.level);
    if (this.abilityUntil !== null) I.burst = (F.burst ?? 1) + (I.burst ?? 1);
    I.pulse = this.now;
    this.grid[from] = null;
    this.settleDirty = true;
    this.popQueued.delete(from);
    if (this.sel === from) this.sel = null;
    const ca = cellC(from);
    const cb = cellC(into);
    this.mergeFx = {
      ax: ca.x, ay: ca.y, bx: cb.x, by: cb.y,
      typeA: F.type, typeB: I.type,
      t0: this.now, dur: MERGE_DUR, popped: false,
    };
    sfx.merge();
  }

  // Во время способности: сливается самая сильная пара соседних одинаковых шариков
  autoMergeTick() {
    let best: { from: number; into: number; score: number } | null = null;
    for (let i = 0; i < this.grid.length; i++) {
      const A = this.grid[i];
      if (!A || this.popQueued.has(i) || !this.absorbable(A)) continue;
      for (const n of neighbors4(i)) {
        if (n < i) continue; // каждую пару смотрим один раз
        const B = this.grid[n];
        if (!B || this.popQueued.has(n) || !this.absorbable(B)) continue;
        if (A.type !== B.type) continue;
        const score = (A.burst ?? 1) + (B.burst ?? 1);
        if (!best || score > best.score) {
          // заряд остаётся на том, у кого множитель больше (так он растёт, как снежный ком)
          const aKeeps = (A.burst ?? 1) >= (B.burst ?? 1);
          best = aKeeps ? { from: n, into: i, score } : { from: i, into: n, score };
        }
      }
    }
    if (best) this.absorb(best.from, best.into);
  }

  // Проведи пальцем по одинаковым соседям (режим накопления): все сливаются в последний шарик
  mergeChain(cells: number[]) {
    if (this.mode !== 'accumulate' || cells.length < 2) return;
    const last = cells[cells.length - 1];
    for (let k = 0; k < cells.length - 1; k++) {
      const a = cells[k];
      const A = this.grid[a];
      const B = this.grid[last];
      if (!A || !B || !this.absorbable(A) || !this.absorbable(B)) continue;
      if (A.type !== B.type) continue;
      this.absorb(a, last);
    }
    this.sel = null;
  }

  toggleMode() {
    if (this.mode === 'combine') {
      this.mode = 'accumulate';
      this.sel = null;
      sfx.modeOn();
    } else {
      // переключение в совмещение досрочно заканчивает способность (остаток времени не возвращается)
      this.abilityUntil = null;
      this.mode = 'combine';
      this.sel = null;
      // заряженные шарики не лопаются: остаются на поле и в паре стреляют сильнее
    }
  }

  // Залп заряженных шариков: по одному с паузой stagger (0 — все разом).
  // Возвращает, сколько шариков выпущено.
  detonateCharged(stagger: number): number {
    let k = 0;
    for (let i = 0; i < this.grid.length; i++) {
      const o = this.grid[i];
      // заряд 2 и выше остаётся на поле и не лопается (см. CONFIG.stayLevel); этот путь не вызывается
      if (o && o.level >= 2 && o.level <= CONFIG.stayLevel && !this.popQueued.has(i)) {
        this.popQueued.add(i);
        this.popQueue.push({
          at: this.now + k * stagger,
          cell: i,
          // слитые способностью шарики дают больше снарядов (по одному за каждое слияние, не больше 6)
          count: o.level + Math.min(6, (o.burst ?? 1) - 1),
          amp: this.isAmplified(i),
        });
        k++;
      }
    }
    if (k > 0) {
      this.detonateFlashUntil = this.now + 0.35;
      sfx.detonate();
      this.emit('detonate');
    }
    return k;
  }

  // ============ СТРЕЛЬБА ============
  fireOrb(cell: number, count: number, bonus = 0, dmgMul = 1, from = -1) {
    const o = this.grid[cell];
    if (!o) return;
    // копия стреляет типом соседа; если подходящего соседа нет — не стреляет
    const kind = this.firingType(cell, from);
    if (!kind) return;
    const c = cellC(cell);
    // заряд: каждый уровень сверх первого добавляет снаряд к залпу
    const charge = Math.max(0, o.level - 1);
    let finalCount = this.shotCount(kind, count + charge * CONFIG.chargeShotsPerLevel);
    // Усилитель рядом: соседние шарики выпускают больше снарядов (×2 и дерево)
    if (this.isAmplified(cell)) {
      finalCount = Math.round(finalCount * this.ampFactor());
      for (const n of neighbors4(cell)) {
        const no = this.grid[n];
        if (no && no.type === 'amp') {
          const nc = cellC(n);
          this.ring(nc.x, nc.y, '#d7dee8', 44);
          no.pulse = this.now;
        }
      }
      this.arrowSpark(c.x, c.y);
    }
    // у копии бонус комбо от её уровня (плюс дерево копии)
    const lvlBonus = o.type === 'copy' ? this.typeLevels.copy - 1 : 0;
    // заряженный шарик бьёт сильнее: урон растёт с уровнем заряда (accumMul)
    this.fireOrbAt(c.x, c.y, kind, finalCount, bonus + lvlBonus + this.m(o.type, 'combo'), dmgMul * accumMul(o.level), this.isAmplified(cell));
    sfx.shoot(kind);
    o.pulse = this.now;
  }

  // Сила эффектов берётся из уровня типа (this.typeLevels).
  // bonus — комбо-бонус: каждый шарик в цепи добавляет +1 к урону снарядов.
  // amp — рядом усилитель: газ выпускает два облака вместо одного (радиус от прокачки не растёт)
  fireOrbAt(x: number, y: number, type: OrbType, count: number, bonus = 0, dmgMul = 1, amp = false) {
    // в обучении снаряды не запускаются (врагов нет, летающие шарики не нужны)
    if (this.tutorialHold) return;
    const g = this.typeLevels[type] - 1;
    if (type === 'gas') {
      // газ не летит: одно облако на выстрел (два с усилителем) у самого продвинутого врага
      const n = amp ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const target = this.pickTarget();
        if (!target) break;
        const tp = this.at(target);
        const jit = k === 0 ? 0 : 26;
        this.spawnCloud(
          tp.x + (Math.random() - 0.5) * jit * 2,
          tp.y + (Math.random() - 0.5) * jit * 2,
          bonus,
          dmgMul,
          g,
        );
      }
      return;
    }
    if (type === 'bomb') {
      // бомба не летит: разбрасывает бомбы в случайные точки всей трассы
      for (let k = 0; k < count; k++) this.placeBombRandom(bonus, dmgMul, g);
      return;
    }
    if (type === 'mine') {
      // мина не летит: ставится на трассе у самого продвинутого врага
      for (let k = 0; k < count; k++) {
        const target = this.pickTarget();
        if (!target) break;
        this.placeTrap(type, target, k, bonus, dmgMul, g);
      }
      return;
    }
    for (let k = 0; k < count; k++) {
      // метка стреляет в случайного врага, остальные шарики — в ближних по трассе
      const target = type === 'mark' ? this.randomTarget() : this.pickTarget();
      if (type === 'pierce') {
        // пробой: прямой выстрел в сторону цели, без самонаведения
        let dx = Math.random() - 0.5;
        let dy = -1;
        if (target) {
          const tp = this.at(target);
          dx = tp.x - x;
          dy = tp.y - y;
        }
        const sp = 430;
        // упреждение: снаряд летит прямо, поэтому целимся туда, где враг будет к моменту попадания
        // (раньше целились в точку выстрела, и пробой почти всегда промахивался)
        if (target) {
          const tHit = Math.hypot(dx, dy) / sp;
          const ahead = pathPoint(target.p + target.speed * tHit);
          dx = ahead.x - x;
          dy = ahead.y - y;
        }
        const d = Math.hypot(dx, dy) || 1;
        this.projs.push({
          id: this.nextId++, kind: type, x, y,
          vx: (dx / d) * sp, vy: (dy / d) * sp,
          targetId: -1,
          age: 0, seed: Math.random() * 10, life: 1.4, trail: [],
          straight: true, pierceLeft: 2 + g + this.m(type, 'pierce'), hitIds: [], dmgMul,
          bonus,
        });
        continue;
      }
      this.projs.push({
        id: this.nextId++, kind: type, x, y,
        vx: (Math.random() - 0.5) * 260,
        vy: -150 - Math.random() * 160,
        targetId: target ? target.id : -1,
        age: 0, seed: Math.random() * 10, life: 3, trail: [],
        bonus, dmgMul,
      });
    }
  }

  // Облако газа в точке (x, y) моего поля
  spawnCloud(x: number, y: number, bonus: number, dmgMul: number, g: number) {
    this.clouds.push({
      id: this.nextId++,
      x,
      y,
      age: 0,
      life: CONFIG.gas.duration + 0.4 * g + this.m('gas', 'dur'),
      rMax: CONFIG.gas.radius + this.m('gas', 'radius'),
      nextTick: CONFIG.gas.tick,
      dmg: 1 + g + bonus,
      slowF: Math.max(0.2, CONFIG.gas.slow + this.m('gas', 'slow')),
      dmgMul,
      seed: Math.random() * 10,
    });
    this.spark(x, y, TYPE_INFO.gas.color, 6, 60);
  }

  // Точка на трассе впереди врага (dist — px по трассе). У напарника — зеркально.
  private pointAhead(e: EnemyState, dist: number): { x: number; y: number } {
    const q = pathPoint(e.p + dist);
    return e.foreign ? { x: q.x, y: -q.y } : { x: q.x, y: q.y };
  }

  // Мина ставится впереди цели на трассе.
  private placeTrap(kind: 'mine', target: EnemyState, k: number, bonus: number, dmgMul: number, g: number) {
    const jit = k * 26;
    const base = {
      id: this.nextId++,
      kind,
      born: this.now,
      arm: 0,
      boomAt: 0,
      fuse: 0,
      life: CONFIG.mine.life,
      dmgMul,
    };
    if (kind === 'mine') {
      const p = this.pointAhead(target, CONFIG.mine.ahead + jit);
      this.traps.push({
        ...base,
        x: p.x,
        y: p.y,
        arm: this.now + CONFIG.mine.arm,
        radius: CONFIG.mine.radius + this.m('mine', 'radius'),
        dmg: CONFIG.mine.dmg + g + bonus,
      });
    }
    this.spark(this.traps[this.traps.length - 1].x, this.traps[this.traps.length - 1].y, TYPE_INFO[kind].color, 5, 60);
  }

  // Бомба: случайная точка всей трассы (от спавна до выхода). Срабатывает по таймеру.
  private placeBombRandom(bonus: number, dmgMul: number, g: number) {
    const q = pathPoint(Math.random() * LEAK_AT);
    const fuse = Math.max(0.6, CONFIG.bomb.fuse + this.m('bomb', 'dur'));
    this.traps.push({
      id: this.nextId++,
      kind: 'bomb',
      born: this.now,
      arm: 0,
      boomAt: 0, // 0 — ещё не сработала: ждёт врага у себя
      fuse,
      life: CONFIG.bomb.life,
      dmgMul,
      x: q.x,
      y: q.y,
      radius: CONFIG.bomb.radius + this.m('bomb', 'radius'),
      dmg: CONFIG.bomb.dmg + g + bonus,
    });
    this.spark(q.x, q.y, TYPE_INFO.bomb.color, 5, 60);
  }

  // Враг подошёл к точке ближе trigger (плюс его радиус)
  private enemyNear(x: number, y: number, trigger: number): boolean {
    return this.allEnemies().some((e) => {
      if (e.dead) return false;
      const q = this.at(e);
      const dx = q.x - x, dy = q.y - y;
      const rr = trigger + e.radius;
      return dx * dx + dy * dy < rr * rr;
    });
  }

  // Мины и бомбы: мина взрывается, когда враг подходит близко (после взвода).
  // Бомба лежит, пока враг не подойдёт близко: тогда запускается фитиль, и она
  // взрывается через fuse секунд. Без врагов гаснет через life.
  // Взрыв бьёт всех врагов моего поля в радиусе.
  private updateTraps() {
    if (!this.traps.length) return;
    const keep: TrapState[] = [];
    for (const t of this.traps) {
      let boom = false;
      if (t.kind === 'bomb') {
        if (!t.boomAt) {
          if (this.enemyNear(t.x, t.y, CONFIG.bomb.trigger)) t.boomAt = this.now + t.fuse;
          else if (this.now >= t.born + t.life) continue;
        }
        boom = t.boomAt > 0 && this.now >= t.boomAt;
      } else {
        if (this.now >= t.born + t.life) continue;
        boom = this.now >= t.arm && this.enemyNear(t.x, t.y, CONFIG.mine.trigger);
      }
      if (boom) this.explodeTrap(t);
      else keep.push(t);
    }
    this.traps = keep;
  }

  private explodeTrap(t: TrapState) {
    const color = TYPE_INFO[t.kind].color;
    this.hitMul = t.dmgMul;
    try {
      for (const e of this.allEnemies()) {
        if (e.dead) continue;
        const q = this.at(e);
        const dx = q.x - t.x, dy = q.y - t.y;
        const rr = t.radius + e.radius;
        if (dx * dx + dy * dy < rr * rr) this.damage(e, this.hitDmg(t.dmg, t.kind), color, false);
      }
    } finally {
      this.hitMul = 1;
    }
    this.ring(t.x, t.y, color, t.radius * 2);
    this.spark(t.x, t.y, color, 12, 170);
    sfx.boom(t.kind);
  }

  // ============ БЕНГАЛЬСКИЙ: искры ============
  // Летящий снаряд каждые 1/emitRate с выпускает три искры, лучи вращаются
  // (как у бенгальской свечи). Дальность искры = sparkSpeed × sparkLife + мод дерева.
  private sparkRange(): number {
    return CONFIG.bengal.sparkSpeed * CONFIG.bengal.sparkLife + this.m('bengal', 'radius');
  }

  private pushBengalSpark(x: number, y: number, a: number, speed: number, dmg: number, dmgMul: number) {
    if (this.bengalSparks.length >= CONFIG.bengal.cap) this.bengalSparks.shift();
    this.bengalSparks.push({
      x,
      y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      age: 0,
      life: this.sparkRange() / speed,
      dmg,
      dmgMul,
    });
  }

  private emitBengal(p: ProjState, dt: number) {
    const interval = 1 / CONFIG.bengal.emitRate;
    const g = this.typeLevels.bengal - 1;
    p.emitAcc = (p.emitAcc ?? 0) + dt;
    while (p.emitAcc >= interval) {
      p.emitAcc -= interval;
      const turn = p.age * CONFIG.bengal.spin + p.seed;
      for (let k = 0; k < 3; k++) {
        const speed = CONFIG.bengal.sparkSpeed * (0.85 + Math.random() * 0.3);
        this.pushBengalSpark(p.x, p.y, turn + (k * Math.PI * 2) / 3, speed, CONFIG.bengal.spark + g, p.dmgMul ?? 1);
      }
    }
  }

  // Искры при попадании: разлетаются по кругу
  private burstSparks(x: number, y: number, n: number, g: number) {
    for (let i = 0; i < n; i++) {
      const a = (i * Math.PI * 2) / n + Math.random() * 0.4;
      const speed = CONFIG.bengal.sparkSpeed * (0.7 + Math.random() * 0.3);
      this.pushBengalSpark(x, y, a, speed, CONFIG.bengal.spark + g, this.hitMul);
    }
  }

  // Движение искр и урон: искра жжёт первого врага, которого коснулась, и гаснет.
  private updateBengal(dt: number) {
    if (!this.bengalSparks.length) return;
    const enemies = this.allEnemies().filter((e) => !e.dead);
    const pos = enemies.map((e) => this.at(e));
    const alive: BengalSpark[] = [];
    for (const s of this.bengalSparks) {
      s.age += dt;
      if (s.age >= s.life) continue;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      let hit = false;
      for (let i = 0; i < enemies.length; i++) {
        const dx = pos[i].x - s.x;
        const dy = pos[i].y - s.y;
        const rr = enemies[i].radius + 3;
        if (dx * dx + dy * dy < rr * rr) {
          this.hitMul = s.dmgMul;
          this.damage(enemies[i], this.hitDmg(s.dmg, 'bengal'), TYPE_INFO.bengal.color, false);
          this.hitMul = 1;
          hit = true;
          break;
        }
      }
      if (!hit) alive.push(s);
    }
    this.bengalSparks = alive;
  }

  // Облака: разрастаются, замедляют врагов внутри, раз в тик жгут их.
  // Враги напарника тоже попадают в облако (урон уходит владельцу через outHits).
  private updateClouds(dt: number) {
    if (!this.clouds.length) return;
    for (const c of this.clouds) {
      c.age += dt;
      const r = gasRadius(c);
      const tick = c.age >= c.nextTick;
      if (tick) c.nextTick += CONFIG.gas.tick;
      for (const e of this.allEnemies()) {
        if (e.dead) continue;
        const q = this.at(e);
        const dx = q.x - c.x, dy = q.y - c.y;
        const rr = r + e.radius;
        if (dx * dx + dy * dy >= rr * rr) continue;
        // замедление: пока враг внутри, оно продлевается каждый кадр
        const stillSlow = this.now < e.slowUntil;
        e.slowFactor = stillSlow ? Math.min(e.slowFactor, c.slowF) : c.slowF;
        e.slowUntil = Math.max(e.slowUntil, this.now + 0.15);
        if (tick) {
          this.hitMul = c.dmgMul;
          this.damage(e, this.hitDmg(c.dmg, 'gas'), '#d9f99d', false);
          this.hitMul = 1;
        }
      }
    }
    this.clouds = this.clouds.filter((c) => c.age < c.life);
  }

  // Цель: один из самых продвинутых к выходу врагов
  pickTarget(): EnemyState | null {
    const all = this.allEnemies();
    if (!all.length) return null;
    const sorted = [...all].sort((a, b) => b.p - a.p);
    const k = Math.min(4, sorted.length);
    const idx = Math.floor(Math.pow(Math.random(), 1.6) * k);
    return sorted[idx];
  }

  // Шипастый лопается: 4 иглы по сторонам
  detonateSpiky(cell: number, depth: number) {
    if (depth > 8) return;
    const o = this.grid[cell];
    if (!o) return;
    this.grid[cell] = null;
    this.settleDirty = true;
    this.popQueued.delete(cell);
    if (this.sel === cell) this.sel = null;
    const c = cellC(cell);
    this.pop(c.x, c.y);
    // накопление: заряженный шипастый выпускает иглы с усилением своего заряда
    const mul = accumMul(o.level) * burstMul(o.burst);
    this.essence += this.m('spiky', 'ess');
    this.ring(c.x, c.y, '#b16cff', 110);
    this.spark(c.x, c.y, '#b16cff', 14, 190);
    sfx.pop();
    // Уровень шипастого в колоде добавляет иглы. Четыре главных
    // направления (вверх/вниз/влево/вправо) всегда на месте — соседние
    // шарики достаются гарантированно; остальные разбросаны между ними.
    const n = 4 + (this.typeLevels.spiky - 1) + this.m('spiky', 'needles');
    const angles: number[] = [];
    for (let k = 0; k < 4; k++) angles.push(-Math.PI / 2 + (Math.PI / 2) * k);
    const extra = n - 4;
    const perGap = Math.ceil(extra / 4);
    for (let k = 0; k < extra; k++) {
      const gap = k % 4;
      const idx = Math.floor(k / 4) + 1;
      angles.push(-Math.PI / 2 + (Math.PI / 2) * gap + (Math.PI / 2) * (idx / (perGap + 1)));
    }
    for (const a of angles) {
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      this.needles.push({
        id: this.nextId++, x: c.x + dx * 24, y: c.y + dy * 24,
        dx, dy, ang: a, life: 1.6, depth, dmgMul: mul,
      });
    }
  }

  damage(e: EnemyState, d0: number, color = '#ffffff', show = true) {
    if (e.dead) return;
    let d = d0 * this.hitMul;
    // резонанс: помеченный враг получает больше урона от всех источников
    if (this.now < (e.vulnUntil ?? 0)) d *= e.vulnMul ?? 1;
    if (e.foreign) {
      // враг напарника: урон уходит ему и применяется у него; здесь только цифра
      const key = String(e.id - FOREIGN_BASE);
      this.outHits[key] = (this.outHits[key] ?? 0) + d;
      e.flashUntil = this.now + 0.08;
      if (show) {
        const pos = this.at(e);
        this.textP(pos.x, pos.y - 18, String(Math.round(d)), color);
      }
      return;
    }
    e.hp -= d;
    e.flashUntil = this.now + 0.08;
    if (show) {
      const pos = this.at(e);
      this.textP(pos.x, pos.y - 18, String(Math.round(d)), color);
    }
  }

  // Попадание снаряда. Множитель залпа накопления (dmgMul) действует на весь
  // урон этого снаряда: и основной удар, и осколки, цепи, взрывы.
  impact(p: ProjState, e: EnemyState) {
    this.hitMul = p.dmgMul ?? 1;
    try {
      this.impactInner(p, e);
    } finally {
      this.hitMul = 1;
    }
  }

  private impactInner(p: ProjState, e: EnemyState) {
    // Сила эффекта — от уровня типа в колоде (1 = базовый, g = 0)
    const g = this.typeLevels[p.kind] - 1;
    const K = p.kind;
    // бонус комбо: каждый шарик в цепи добавил +1 к урону снаряда
    const b = p.bonus || 0;
    const pos = this.at(e);
    switch (p.kind) {
      case 'fire': {
        // улучшение: основной урон растёт (3 + уровень) + бонус цепи
        this.damage(e, this.hitDmg(3 + g + b, K), '#ff9a3d');
        this.ring(pos.x, pos.y, '#ff6a3d', 70);
        // осколки по соседним врагам
        for (const o of this.allEnemies()) {
          if (o === e || o.dead) continue;
          const q = this.at(o);
          const dx = q.x - pos.x, dy = q.y - pos.y;
          const sr = 58 + this.m(K, 'radius');
          if (dx * dx + dy * dy < sr * sr) this.damage(o, 1 + this.m(K, 'splash'), '#ff6a3d', false);
        }
        break;
      }
      case 'ice': {
        // улучшение: замедление сильнее и дольше
        this.damage(e, this.hitDmg(1 + b, K), '#9be2ff');
        e.slowUntil = this.now + 2.3 + 0.4 * g + this.m(K, 'dur');
        e.slowFactor = Math.max(0.15, 0.55 - 0.05 * g + this.m(K, 'slow'));
        this.ring(pos.x, pos.y, '#46c8ff', 44);
        break;
      }
      case 'bolt': {
        // улучшение: цепь бьёт (1 + уровень) врагов, радиус 150 + 30 за уровень
        const chainN = 1 + g + this.m(K, 'chain');
        const radius = 150 + 30 * g + this.m(K, 'radius');
        const chainDmg = this.hitDmg(2 + g + b, K);
        this.damage(e, chainDmg, '#ffe066');
        const cands = this.allEnemies()
          .filter((o) => o !== e && !o.dead)
          .map((o) => {
            const q = this.at(o);
            const dx = q.x - pos.x, dy = q.y - pos.y;
            return { o, q, d2: dx * dx + dy * dy };
          })
          .filter((c) => c.d2 < radius * radius)
          .sort((a, b) => a.d2 - b.d2)
          .slice(0, chainN);
        for (const c of cands) {
          this.damage(c.o, chainDmg, '#ffe066');
          this.linkLine(pos.x, pos.y, c.q.x, c.q.y, '#ffd23f');
        }
        sfx.zap();
        break;
      }
      case 'poison': {
        // улучшение: яд сильнее и дольше
        this.damage(e, this.hitDmg(1 + b, K), '#86efac');
        const dps = 1.2 + 0.6 * g + this.m(K, 'dps');
        const until = this.now + 4 + 0.5 * g + this.m(K, 'dur');
        if (e.dots.length < 4 + this.m(K, 'stacks')) e.dots.push({ until, dps });
        else {
          e.dots.sort((x, y) => x.until - y.until);
          e.dots[0].until = until;
        }
        this.ring(pos.x, pos.y, '#4ade80', 40);
        break;
      }
      case 'nova': {
        // взрыв: урон всем врагам в радиусе (улучшение: радиус и урон выше)
        const radius = 85 + 20 * g + this.m(K, 'radius'); // было 95
        const dmg = this.hitDmg(3 + g + b, K); // было 4: взрыв бил сильнее всех шариков
        this.damage(e, dmg, '#ff8fa3');
        for (const o of this.allEnemies()) {
          if (o === e || o.dead) continue;
          const q = this.at(o);
          const dx = q.x - pos.x, dy = q.y - pos.y;
          if (dx * dx + dy * dy < radius * radius) this.damage(o, dmg, '#ff8fa3', false);
        }
        this.ring(pos.x, pos.y, '#ff4d6d', radius);
        this.spark(pos.x, pos.y, '#ff8fa3', 12, 170);
        break;
      }
      case 'stun': {
        // паралич: цель замирает (улучшение: дольше)
        this.damage(e, this.hitDmg(1 + b, K), '#ffd27a');
        e.stunUntil = this.now + 1.2 + 0.4 * g + this.m(K, 'dur');
        this.ring(pos.x, pos.y, '#f59e0b', 42);
        this.spark(pos.x, pos.y, '#ffd27a', 6, 80);
        break;
      }
      case 'pierce': {
        // пробой: урон каждому врагу на линии (улучшение: урон выше, пробивает больше)
        this.damage(e, this.hitDmg(3 + g, K), '#b3beff'); // было 2
        break;
      }
      case 'vampire': {
        // вампир: урон + эссенция (с дросселем, не чаще раза в 0.35 с)
        this.damage(e, this.hitDmg(1 + g + b, K), '#ff9cc7');
        // дерево: эссенция за каждое попадание (без дросселя)
        this.essence += this.m(K, 'ess');
        if (this.now - this.lastVampAt > 0.35) {
          this.lastVampAt = this.now;
          this.essence += 1;
          this.textP(pos.x, pos.y - 30, '1', '#ff9cc7');
        }
        this.ring(pos.x, pos.y, '#ff5da2', 34);
        break;
      }
      case 'barrage': {
        // шквал: каждый снаряд залпа наносит 1 урон
        this.damage(e, this.hitDmg(1 + b, K), '#8ff5e4');
        break;
      }
      case 'mark': {
        // метка: удар и метка на враге (урон во времени; урон меток идёт в опыт шарика)
        this.damage(e, this.hitDmg(1 + g + b, K), '#f0abfc');
        const cap = 2 + this.m(K, 'stacks');
        const dps = 1 + 0.5 * g + this.m(K, 'dps');
        const until = this.now + 3.5 + 0.5 * g + this.m(K, 'dur');
        if (e.marks.length < cap) e.marks.push({ until, dps });
        else {
          // все слоты заняты — обновляем метку, которая кончится раньше
          e.marks.sort((x, y) => x.until - y.until);
          e.marks[0] = { until, dps };
        }
        this.ring(pos.x, pos.y, '#e879f9', 40);
        break;
      }
      case 'amp': {
        // эхо-снаряд усилителя: слабый урон (растёт с уровнем типа)
        this.damage(e, this.hitDmg(1 + g + b, K), '#d7dee8');
        this.ring(pos.x, pos.y, '#d7dee8', 40);
        break;
      }
      case 'bengal': {
        // снаряд поджигает врага и рассыпает искры; сами искры жгут отдельно
        this.damage(e, this.hitDmg(CONFIG.bengal.hit + g + b, K), '#ff7a1a');
        // поджог: у копии врага напарника не ставим (его поле считает у себя)
        if (!e.foreign) {
          e.burnUntil = this.now + CONFIG.bengal.burnDur + 0.3 * g + this.m(K, 'dur');
          e.burnDps = Math.max(e.burnDps ?? 0, CONFIG.bengal.burnDps + 0.5 * g + this.m(K, 'dps'));
        }
        this.ring(pos.x, pos.y, '#ffb347', 46);
        this.burstSparks(pos.x, pos.y, CONFIG.bengal.burst, g);
        break;
      }
      case 'resonance': {
        // резонанс: слабый удар и метка — помеченный враг получает больше урона от всех шариков
        this.damage(e, this.hitDmg(CONFIG.resonance.dmg + g + b, K), '#67e8f9');
        const dur = CONFIG.resonance.dur + this.m(K, 'dur');
        const mul = CONFIG.resonance.mul + 0.004 * g + this.m(K, 'vuln');
        // метка уже стоит — берём большее значение, а не складываем
        const active = this.now < (e.vulnUntil ?? 0);
        e.vulnMul = active ? Math.max(e.vulnMul ?? 1, mul) : mul;
        e.vulnUntil = this.now + dur;
        this.ring(pos.x, pos.y, '#67e8f9', 44);
        break;
      }
      default:
        this.damage(e, 1);
    }
    this.spark(pos.x, pos.y, TYPE_INFO[p.kind].color, 5, 90);
  }

  // ============ ГЛАВНЫЙ ЦИКЛ (вызывается 60 раз/сек) ============
  step(dt: number) {
    this.now += dt;

    // отложенные вспышки: срабатывают, когда шарик коснулся клетки
    if (this.pendingFx.length) {
      const due = this.pendingFx.filter((f) => f.at <= this.now);
      this.pendingFx = this.pendingFx.filter((f) => f.at > this.now);
      for (const f of due) if (typeof f.fn === 'function') f.fn();
    }

    // эффект «Обмен»: по истечении выбор сбрасывается
    if (this.swapUntil !== null && this.now >= this.swapUntil) this.endSwap();
    if (this.autoAllUntil !== null && this.now >= this.autoAllUntil) this.autoAllUntil = null;

    // способность «Накопление»: по истечении — залп, пока действует — авто-слияние
    if (this.abilityUntil !== null) {
      if (this.now >= this.abilityUntil) {
        this.endAbility();
      } else if (this.now >= this.nextAbilityMerge) {
        this.nextAbilityMerge = this.now + CONFIG.abilityMergeInterval;
        this.autoMergeTick();
      }
    }

    // слияние в накоплении: в момент касания вспышка, частицы и уровень на шарике B
    const mf = this.mergeFx;
    if (mf) {
      if (!mf.popped && this.now >= mf.t0 + MERGE_DUR * 0.55) {
        mf.popped = true;
        this.pop(mf.bx, mf.by);
        this.ring(mf.bx, mf.by, TYPE_INFO[mf.typeB].color, 70);
        this.spark(mf.bx, mf.by, TYPE_INFO[mf.typeB].color, 8, 110);
        const B = this.grid.find((o, i) => o && cellC(i).x === mf.bx && cellC(i).y === mf.by);
        if (B) this.textP(mf.bx, mf.by - 14, `${B.level}`, '#ffffff');
      }
      if (this.now >= mf.t0 + mf.dur) this.mergeFx = null;
    }

    // подготовка -> старт волны по таймеру
    if (!this.coop && !this.tutorialHold && this.status === 'prep' && this.now >= this.prepUntil) this.startWave();

    // автоматическое заполнение: раз в 2 секунды все пустые клетки
    // заполняются новыми случайными шариками (поле всегда на месте); во время обучения — нет
    if (!this.tutorialHold && this.now >= this.nextAutoFill) {
      this.nextAutoFill += this.abilityUntil !== null ? CONFIG.abilityFillInterval : CONFIG.autoFillInterval;
      const empties: number[] = [];
      this.grid.forEach((o, i) => {
        if (!o) empties.push(i);
      });
      for (const cell of empties) this.placeOrbAt(cell, true);
    }

    // спавн врагов
    if (this.status === 'wave' && this.spawnPlan.length) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const boss = this.spawnPlan.shift()!;
        this.spawnEnemy(boss);
        this.spawnTimer = this.spawnInterval();
      }
    }

    // --- враги напарника (копии): ведём их по последнему снимку ---
    if (this.foreign.length) {
      for (const f of this.foreign) f.p += f.speed * dt;
      this.foreign = this.foreign.filter((f) => f.p < LEAK_AT + 40);
    }

    // --- враги ---
    this.puddles = this.puddles.filter((pd) => pd.until > this.now);
    this.updateClouds(dt);
    this.updateTraps();
    const leakedNow: EnemyState[] = [];
    for (const e of this.enemies) {
      if (e.marks.length) {
        // метки жгут врага; истёкшие снимаются до тика, живые каждый тик высасывают эссенцию
        e.marks = e.marks.filter((mk) => mk.until > this.now);
        for (const mk of e.marks) {
          const d = mk.dps * dt;
          e.hp -= d;
          this.drainFromMark(d);
        }
      }
      if (e.burnUntil !== undefined && this.now < e.burnUntil) {
        e.hp -= (e.burnDps ?? 0) * dt;
        if (Math.random() < dt * 8) {
          const pos = this.at(e);
          this.spark(pos.x, pos.y, '#ffb347', 1, 40);
        }
      }
      if (e.dots.length) {
        for (const d of e.dots) e.hp -= d.dps * dt;
        e.dots = e.dots.filter((d) => d.until > this.now);
        if (Math.random() < dt * 6) {
          const pos = this.at(e);
          this.spark(pos.x, pos.y, '#4ade80', 1, 40);
        }
      }
      const stunned = this.now < e.stunUntil; // паралич: враг замирает
      const slowF = this.now < e.slowUntil ? e.slowFactor : 1;
      e.p += (stunned ? 0 : e.speed) * slowF * this.puddleFactor(e) * dt;
      if (e.hp <= 0) e.dead = true;
      else if (e.p >= LEAK_AT) leakedNow.push(e);
    }

    // утечки: враг дошёл до выхода
    for (const e of leakedNow) {
      e.dead = true;
      this.lives -= e.leakDmg;
      this.leakDamage += e.leakDmg;
      this.leaked++;
      const pos = this.pt(LEAK_AT);
      this.spark(pos.x, pos.y, '#ef4444', 12, 150);
      this.ring(pos.x, pos.y, '#ef4444', 70);
      this.textP(pos.x, pos.y - 20, `-${e.leakDmg}`, '#f87171');
      this.hurtUntil = this.now + 0.35;
      sfx.leak();
      this.emit('leak');
    }

    // смерти: награда
    const died = this.enemies.filter((e) => e.dead && e.hp <= 0);
    for (const e of died) {
      // полностью заряженный заряжающийся моб оставляет лужу; раньше — нет
      if (e.chargeT > 0 && this.chargeLevel(e) >= 1) this.spawnPuddle(e.p);
      this.essence += e.reward;
      if (this.coop) this.outKills += e.reward; // напарник получает ту же награду
      this.kills++;
      const pos = this.at(e);
      this.spark(pos.x, pos.y, e.boss ? '#c084fc' : e.mini ? '#f59e0b' : '#fbbf24', e.boss ? 18 : e.mini ? 13 : 9, e.boss ? 200 : 130);
      this.textP(pos.x, pos.y - 14, `${e.reward}`, '#fcd34d');
      // дроп: эффект (шанс abilityDropChance); из него «Обмен» или «Накопление»
      if (CONFIG.effectsEnabled && Math.random() < CONFIG.abilityDropChance) {
        // эффект выпадает поровну: «Накопление», «Обмен» или «Автоатака»
        const r = Math.random();
        if (r < 1 / 3) {
          this.abilityCharges++;
          this.textP(pos.x, pos.y - 34, 'Способность', '#fde68a');
        } else if (r < 2 / 3) {
          this.swapCharges++;
          this.textP(pos.x, pos.y - 34, 'Обмен', '#7dd3fc');
        } else {
          this.autoAllCharges++;
          this.textP(pos.x, pos.y - 34, 'Автоатака', '#6ee7b7');
        }
      }
      this.emit('kill');
    }
    if (died.length) sfx.die();
    this.enemies = this.enemies.filter((e) => !e.dead);

    if (this.lives <= 0) {
      this.lives = 0;
      this.status = 'gameover';
      sfx.gameover();
      this.emit('gameover');
      return;
    }

    // волна зачищена
    if (this.status === 'wave' && !this.spawnPlan.length && !this.enemies.length) {
      const bonus = CONFIG.clearBonusBase + this.wave;
      this.essence += bonus;
      sfx.clear();
      this.emit('clear');
      this.wave++;
      this.status = 'prep';
      const bossWave = this.wave % CONFIG.bossEvery === 0;
      if (bossWave) {
        // рулетка: выбираем босса следующей волны ещё в подготовке,
        // чтобы у игрока было время на подготовку
        this.pendingBossId = this.coop ? bossForWave(this.wave) : BOSS_IDS[Math.floor(Math.random() * BOSS_IDS.length)];
        this.prepUntil = this.now + CONFIG.bossPrepTime;
      } else {
        this.prepUntil = this.now + CONFIG.prepTime;
      }
    }

    // --- снаряды: самонаведение с дугой (как в Random Dice) ---
    for (const p of this.projs) {
      p.age += dt;
      p.life -= dt;
      if (p.kind === 'bengal') this.emitBengal(p, dt);
      // пробой: летит прямо и поражает врагов на линии (до pierceLeft целей)
      if (p.straight) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.trail.unshift({ x: p.x, y: p.y });
        if (p.trail.length > 5) p.trail.pop();
        for (const e of this.allEnemies()) {
          if (e.dead || p.hitIds!.includes(e.id)) continue;
          const tp = this.at(e);
          const dx = tp.x - p.x, dy = tp.y - p.y;
          const rr = e.radius + 12;
          if (dx * dx + dy * dy < rr * rr) {
            this.impact(p, e);
            p.hitIds!.push(e.id);
            p.pierceLeft = (p.pierceLeft ?? 1) - 1;
            if (p.pierceLeft <= 0) {
              p.life = 0;
              break;
            }
          }
        }
        // в кооперативе снаряд может уйти в поле напарника (сверху)
        const lo = this.coop ? -STAGE_H - 30 : -30;
        const hi = this.coop ? 2 * STAGE_H + 30 : STAGE_H + 30;
        if (p.x < -30 || p.x > STAGE_W + 30 || p.y < lo || p.y > hi) p.life = 0;
        continue;
      }
      let t = this.allEnemies().find((e) => e.id === p.targetId) ?? null;
      if (!t) t = p.kind === 'mark' ? this.randomTarget() : this.pickTarget();
      if (t) {
        p.targetId = t.id;
        const tp = this.at(t);
        const dx = tp.x - p.x, dy = tp.y - p.y;
        const dist = Math.hypot(dx, dy) || 1;
        const maxSp = 520;
        const k = 1 - Math.exp(-5.5 * dt); // плавный поворот — даёт красивую дугу
        p.vx += ((dx / dist) * maxSp - p.vx) * k;
        p.vy += ((dy / dist) * maxSp - p.vy) * k;
        if (dist < 18) {
          this.impact(p, t);
          p.life = 0;
          continue;
        }
      } else {
        p.life -= dt * 1.5; // врагов нет — снаряд долетает и гаснет
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.trail.unshift({ x: p.x, y: p.y });
      if (p.trail.length > 5) p.trail.pop();
    }
    this.projs = this.projs.filter((p) => p.life > 0);
    this.updateBengal(dt);

    // --- иглы: летят прямо, лопают первый шарик на пути,
    //     а попутно наносят урон первому врагу, которого задевают ---
    for (const n of this.needles) {
      n.x += n.dx * 540 * dt;
      n.y += n.dy * 540 * dt;
      n.life -= dt;

      // Столкновение с врагом: игла бьёт первого врага на своём пути
      // (урон растёт с уровнем шипастого в колоде).
      for (const e of this.allEnemies()) {
        if (e.dead) continue;
        const ep = this.at(e);
        const dx = ep.x - n.x;
        const dy = ep.y - n.y;
        const rr = e.radius + 9;
        if (dx * dx + dy * dy < rr * rr) {
          this.hitMul = n.dmgMul;
          this.damage(e, this.hitDmg(1 + (this.typeLevels.spiky - 1), 'spiky'), '#e9d5ff');
          this.hitMul = 1;
          this.spark(ep.x, ep.y, '#b16cff', 5, 90);
          n.life = 0;
          break;
        }
      }
      if (n.life <= 0) continue;

      for (let i = 0; i < this.grid.length; i++) {
        const o = this.grid[i];
        if (!o || this.popQueued.has(i)) continue;
        const c = cellC(i);
        const along = (c.x - n.x) * n.dx + (c.y - n.y) * n.dy;
        const perp = Math.abs((c.x - n.x) * -n.dy + (c.y - n.y) * n.dx);
        if (perp < 30 && along > -18 && along < 44) {
          this.chainCount++;
          if (o.type === 'spiky') {
            this.detonateSpiky(i, n.depth + 1); // цепная реакция!
          } else {
            // Любой разрушенный иглой шарик лопается и выпускает снаряды
            this.popQueued.add(i);
            this.popQueue.push({
              at: this.now + 0.05,
              cell: i,
              count: o.level,
              amp: this.isAmplified(i),
            });
            this.spark(c.x, c.y, '#b16cff', 6, 100);
            sfx.needle();
          }
          n.life = 0;
          break;
        }
      }
    }
    this.needles = this.needles.filter(
      (n) =>
        n.life > 0 &&
        n.x > 20 &&
        n.x < STAGE_W - 20 &&
        n.y > (this.coop ? -STAGE_H : 20) &&
        n.y < (this.coop ? 2 * STAGE_H : STAGE_H) - 20
    );

    // --- очередь лопающихся шариков ---
    if (this.popQueue.length) {
      const due = this.popQueue.filter((q) => q.at <= this.now);
      this.popQueue = this.popQueue.filter((q) => q.at > this.now);
      for (const q of due) {
        this.popQueued.delete(q.cell);
        const o = this.grid[q.cell];
        if (!o) continue;
        if (this.sel === q.cell) this.sel = null;
        if (o.type === 'spiky') {
          this.detonateSpiky(q.cell, 0);
        } else {
          // Усилитель рядом: залп лопнувшего шарика — в два раза больше снарядов
          const amplified = Boolean(q.amp || this.isAmplified(q.cell));
          let count = this.shotCount(o.type, q.count);
          if (amplified) {
            count = Math.round(count * this.ampFactor());
            for (const n of neighbors4(q.cell)) {
              const no = this.grid[n];
              if (no && no.type === 'amp') {
                const nc = cellC(n);
                this.ring(nc.x, nc.y, '#d7dee8', 44);
                break;
              }
            }
          }
          this.grid[q.cell] = null;
          this.settleDirty = true;
          const c = cellC(q.cell);
          this.pop(c.x, c.y);
          this.ring(c.x, c.y, TYPE_INFO[o.type].color, 54);
          this.spark(c.x, c.y, TYPE_INFO[o.type].color, 7, 110);
          // накопление: залп заряженного шарика усиливает урон всех своих снарядов
          this.fireOrbAt(c.x, c.y, o.type, count, 0, accumMul(o.level) * burstMul(o.burst), amplified);
          sfx.popSmall();
        }
      }
    }

    // --- авто-линия: стреляет сама, когда шарики перезарядились ---
    this.runAutoLine();
    this.runAutoAll();
    this.runTriggers();

    // --- падение: после лопания шарики сверху опускаются в освободившиеся клетки ---
    if (this.settleDirty) {
      this.settleDirty = false;
      this.settleColumns();
    }

    // --- награда за цепную реакцию ---
    if (this.chainCount > 0 && !this.needles.length && !this.popQueue.length) {
      if (this.chainCount >= 4) {
        const bonus = this.chainCount - 1;
        this.essence += bonus;
        sfx.clear();
      }
      this.maxChain = Math.max(this.maxChain, this.chainCount);
      this.chainCount = 0;
    }

    // --- излучение серых частиц-стрелочек с центра усиленных соседних шариков ---
    if (this.now >= this.nextArrowEmit) {
      this.nextArrowEmit = this.now + 0.14;
      this.emitAmpArrows();
    }

    // --- частицы ---
    for (const pt of this.parts) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.kind === 'spark') pt.vy += 160 * dt;
      pt.life -= dt;
    }
    this.parts = this.parts.filter((pt) => pt.life > 0);
    if (this.parts.length > 320) this.parts.splice(0, this.parts.length - 320);
  }
}
