// ============================================================
// КОНФИГ ИГРЫ "AngryBalls" — прототип
// Здесь собраны ВСЕ настройки: геометрия поля, цвета, баланс.
// Если что-то в игре кажется слишком лёгким/сложным — меняй цифры
// в CONFIG в конце файла, остальной код трогать не нужно.
// ============================================================

export type OrbType =
  | 'fire'
  | 'ice'
  | 'bolt'
  | 'poison'
  | 'spiky'
  | 'amp'
  | 'nova'
  | 'stun'
  | 'pierce'
  | 'vampire'
  | 'barrage'
  | 'mark'
  | 'gas'
  | 'mine'
  | 'bomb'
  | 'resonance'
  | 'bengal'
  | 'swap'
  | 'copy'
  | 'trigger';

// ---------- Размеры игрового поля (логические пиксели) ----------
// Портретная ориентация: поле рассчитано под вертикальный экран телефона.
// На десктопе оно просто масштабируется и центрируется.
export const STAGE_W = 480;
export const STAGE_H = 800;

// ---------- Сетка шариков ----------
export const COLS = 5;
export const ROWS = 7;
export const CELL = 80; // клетка крупнее: шарики легче нажимать пальцем (было 78, стол чуть больше)
export const GAP = 5; // было 6
// Сетка сдвинута вправо от центра: слева между ней и трассой врагов есть зазор (стол не касается дороги)
export const GRID_X = 44;
export const GRID_Y = 128; // выше было 150: лишняя пустая полоса сверху (баннер на y=108 остаётся над полем)

// Клетка -> строка/колонка
export function cellRC(i: number) {
  return { r: Math.floor(i / COLS), c: i % COLS };
}
// Клетка -> левый верхний угол (px)
export function cellXY(i: number) {
  const { r, c } = cellRC(i);
  return { x: GRID_X + c * (CELL + GAP), y: GRID_Y + r * (CELL + GAP) };
}
// Клетка -> центр (px)
export function cellC(i: number) {
  const p = cellXY(i);
  return { x: p.x + CELL / 2, y: p.y + CELL / 2 };
}
// Соседние ли клетки (по стороне, не по диагонали)
export function isAdj(a: number, b: number) {
  const A = cellRC(a);
  const B = cellRC(b);
  return (A.r === B.r && Math.abs(A.c - B.c) === 1) || (A.c === B.c && Math.abs(A.r - B.r) === 1);
}

// ---------- Трасса врагов: ломаная линия по полю ----------
// Координаты одного поля (как его видит игрок, «мой стол» внизу):
//   спавн слева внизу → вверх по левому краю → верхняя кромка до выхода справа.
// Верхняя кромка — общая линия посередине экрана. В кооперативе поле напарника
// стоит сверху, зеркально по вертикали, поэтому его путь сходится с моим в одну линию,
// а выход обоих полей — один, справа в центре.
// Геометрия дорог считается от стола: зазор TABLE_GAP между дорогой и столом одинаковый слева и сверху.
export const TABLE_PAD = 8; // отступ стола вокруг сетки
const TABLE_GAP = 16; // зазор между дорогой и столом (было 12: дорогу отодвинули от стола)
const ROAD_HALF = 12; // половина толщины дороги (линия 24 px)
const GRID_BOTTOM = GRID_Y + ROWS * CELL + (ROWS - 1) * GAP;
export const TRACK_PTS = [
  { x: GRID_X - TABLE_PAD - TABLE_GAP - ROAD_HALF, y: GRID_BOTTOM + TABLE_PAD + TABLE_GAP + ROAD_HALF }, // спавн: слева внизу
  { x: GRID_X - TABLE_PAD - TABLE_GAP - ROAD_HALF, y: GRID_Y - TABLE_PAD - TABLE_GAP - ROAD_HALF }, // вверх по левому краю до общей линии
  { x: STAGE_W - ROAD_HALF, y: GRID_Y - TABLE_PAD - TABLE_GAP - ROAD_HALF }, // вправо до выхода
];
const SEG_LEN = TRACK_PTS.slice(1).map((p, i) => Math.hypot(p.x - TRACK_PTS[i].x, p.y - TRACK_PTS[i].y));
// Длина пути от спавна до выхода
export const PERIMETER = SEG_LEN.reduce((a, b) => a + b, 0);
// Враг «утёк», когда дошёл до выхода
export const LEAK_AT = PERIMETER;
// Длина прежнего кольцевого пути — 1847 px. Скорости врагов умножаются на этот коэффициент,
// чтобы путь по новой трассе проходился за то же время, что и прежний (баланс волн не меняется).
export const PATH_SPEED_SCALE = 1847.3 / PERIMETER;

// Точка на трассе по пройденной дистанции p (+ касательная tx,ty куда он идёт).
// За пределами пути значение зажимается: до спавна — спавн, после — выход.
export function pathPoint(p: number) {
  const d = Math.min(PERIMETER, Math.max(0, p));
  let rest = d;
  for (let i = 0; i < SEG_LEN.length; i++) {
    const a = TRACK_PTS[i];
    const b = TRACK_PTS[i + 1];
    const L = SEG_LEN[i];
    if (rest <= L || i === SEG_LEN.length - 1) {
      const t = L > 0 ? Math.min(1, rest / L) : 0;
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        tx: (b.x - a.x) / L,
        ty: (b.y - a.y) / L,
      };
    }
    rest -= L;
  }
  const last = TRACK_PTS[TRACK_PTS.length - 1];
  return { x: last.x, y: last.y, tx: 0, ty: -1 };
}

// ---------- Описание типов шариков (всего 13) ----------
// Шесть базовых типов открыты с начала, остальные пять открываются сундуками (ежедневным и после забега).
export const TYPE_INFO: Record<
  OrbType,
  { name: string; color: string; dark: string; glow: string; desc: string }
> = {
  fire: {
    name: 'Огонь',
    color: '#ff6a3d',
    dark: '#7a1f0d',
    glow: 'rgba(255,106,61,',
    desc: '3 ед. урона цели, 1 ед. урона соседним врагам',
  },
  ice: {
    name: 'Лёд',
    color: '#46c8ff',
    dark: '#0c3a55',
    glow: 'rgba(70,200,255,',
    desc: '1 ед. урона, замедление цели на 45% в течение 2.3 с',
  },
  bolt: {
    name: 'Молния',
    color: '#ffd23f',
    dark: '#6b4d00',
    glow: 'rgba(255,210,63,',
    desc: '2 ед. урона, разряд по ближайшему врагу',
  },
  poison: {
    name: 'Яд',
    color: '#4ade80',
    dark: '#14532d',
    glow: 'rgba(74,222,128,',
    desc: '1 ед. урона, яд — 1.2 ед. в секунду в течение 4 с',
  },
  spiky: {
    name: 'Шипастый',
    color: '#b16cff',
    dark: '#3b1670',
    glow: 'rgba(177,108,255,',
    desc: 'при соединении (с любым шариком) лопает — иглы разрушают шарики и ранят врагов',
  },
  amp: {
    name: 'Усилитель',
    color: '#d7dee8',
    dark: '#3d4757',
    glow: 'rgba(215,222,232,',
    desc: 'усиливает 4 соседних шарика — они выпускают в два раза больше снарядов',
  },
  nova: {
    name: 'Сверхновая',
    color: '#ff4d6d',
    dark: '#5e0d1e',
    glow: 'rgba(255,77,109,',
    desc: 'взрыв — 3 ед. урона всем врагам в радиусе 85 пикселей',
  },
  stun: {
    name: 'Паралич',
    color: '#f59e0b',
    dark: '#5e3a03',
    glow: 'rgba(245,158,11,',
    desc: '1 ед. урона, цель замирает на 1.2 с',
  },
  pierce: {
    name: 'Пробой',
    color: '#8b9dff',
    dark: '#1e2a6e',
    glow: 'rgba(139,157,255,',
    desc: 'снаряд летит прямо и пробивает до 2 врагов на линии',
  },
  vampire: {
    name: 'Вампир',
    color: '#ff5da2',
    dark: '#5e0d33',
    glow: 'rgba(255,93,162,',
    desc: '1 ед. урона и 1 эссенция за попадание (не чаще раза в 0.35 с)',
  },
  mark: {
    name: 'Метка',
    color: '#e879f9',
    dark: '#5b1466',
    glow: 'rgba(232,121,249,',
    desc: 'ставит метки на случайных врагов — метка жжёт врага и высасывает из него эссенцию',
  },
  gas: {
    name: 'Газ',
    color: '#a3e635',
    dark: '#365314',
    glow: 'rgba(163,230,53,',
    desc: 'выпускает облако газа по радиусу — жжёт и замедляет всех врагов внутри облака',
  },
  barrage: {
    name: 'Шквал',
    color: '#2dd4bf',
    dark: '#0a4a42',
    glow: 'rgba(45,212,191,',
    desc: 'залп из пяти снарядов, каждый наносит 1 ед. урона',
  },
  mine: {
    name: 'Мина',
    color: '#94a3b8',
    dark: '#1e293b',
    glow: 'rgba(148,163,184,',
    desc: 'ставит мину на трассе впереди врага — взрывается, когда враг подходит близко',
  },
  bomb: {
    name: 'Бомба',
    color: '#f97316',
    dark: '#7c2d12',
    glow: 'rgba(249,115,22,',
    desc: 'разбрасывает бомбы по трассе — бомба взрывается, когда враг подходит близко',
  },
  resonance: {
    name: 'Резонанс',
    color: '#67e8f9',
    dark: '#164e63',
    glow: 'rgba(103,232,249,',
    desc: 'метит врага — помеченный враг получает больше урона от всех шариков',
  },
  bengal: {
    name: 'Бенгальский',
    color: '#ff7a1a',
    dark: '#7a2a00',
    glow: 'rgba(255,122,26,',
    desc: 'снаряд поджигает врага; из снаряда летят искры в три стороны и жгут врагов',
  },
  swap: {
    name: 'Обменщик',
    color: '#6ee7b7',
    dark: '#064e3b',
    glow: 'rgba(110,231,183,',
    desc: 'меняется местами с соседним шариком (нажми его, затем соседа); сам не стреляет',
  },
  copy: {
    name: 'Копия',
    color: '#c4b5fd',
    dark: '#3b2a6b',
    glow: 'rgba(196,181,253,',
    desc: 'в паре стреляет как самый сильный сосед (не копия и не шипастый)',
  },
  trigger: {
    name: 'Активатор',
    color: '#fdba74',
    dark: '#7c2d12',
    glow: 'rgba(253,186,116,',
    desc: 'раз в 6 с сам запускает атаку всех соседних шариков; сам не стреляет',
  },
};

export const ALL_TYPES: OrbType[] = [
  'fire', 'ice', 'bolt', 'poison', 'spiky', 'amp', 'nova', 'stun', 'pierce', 'vampire', 'barrage', 'mark', 'gas',
  'mine', 'bomb', 'resonance', 'bengal', 'swap', 'copy', 'trigger',
];
// Базовая колода обычного режима
export const CLASSIC_TYPES: OrbType[] = ['fire', 'ice', 'bolt', 'poison', 'spiky', 'amp'];

// ---------- Боссы (двое, рулетка выбирает одного перед босс-волной) ----------
export type BossId = 1 | 2 | 3 | 4;
export interface BossDef {
  id: BossId;
  name: string;
  color: string;
  dark: string;
  glow: string;
  hpMult: number; // множитель здоровья относительно CONFIG.bossHp
  speedMult: number; // множитель скорости относительно CONFIG.bossSpeed
  radius: number;
  reward: number;
  desc: string; // короткое техническое описание для рулетки
}
export const BOSS_DEFS: Record<BossId, BossDef> = {
  1: {
    id: 1,
    name: 'Громила',
    color: '#ff3b3b',
    dark: '#0a0a10',
    glow: 'rgba(255,59,59,',
    hpMult: 3.9,
    speedMult: 0.62,
    radius: 38,
    reward: 25,
    desc: 'высокое здоровье, низкая скорость — готовь урон и накопление',
  },
  2: {
    id: 2,
    name: 'Стриж',
    color: '#38e1ff',
    dark: '#0a0a10',
    glow: 'rgba(56,225,255,',
    hpMult: 1.8,
    speedMult: 1.75,
    radius: 31,
    reward: 18,
    desc: 'стандартное здоровье, высокая скорость — готовь замедление и паралич',
  },
  3: {
    id: 3,
    name: 'Колосс',
    color: '#ffb020',
    dark: '#0a0a10',
    glow: 'rgba(255,176,32,',
    hpMult: 3.4,
    speedMult: 0.5,
    radius: 43,
    reward: 30,
    desc: 'очень много здоровья, очень низкая скорость',
  },
  4: {
    id: 4,
    name: 'Тень',
    color: '#b57bff',
    dark: '#0a0a10',
    glow: 'rgba(181,123,255,',
    hpMult: 2.3,
    speedMult: 1.3,
    radius: 34,
    reward: 22,
    desc: 'среднее здоровье, высокая скорость',
  },
};
export const BOSS_IDS: BossId[] = [1, 2, 3, 4];
// Босс волны в кооперативе: одинаковый у обоих игроков (без рулетки и случайности)
export function bossForWave(wave: number): BossId {
  const k = Math.max(0, Math.floor(wave / 5) - 1); // 5 — CONFIG.bossEvery
  return BOSS_IDS[k % BOSS_IDS.length];
}
// Код в плане спавна для заряжающегося моба (0 — обычный, 1..4 — боссы)
export const CHARGER_KIND = 10;

// ---------- Минибосс: сильнее обычного врага, слабее большого босса; не босс для правил ----------
export const MINI_KIND = 11; // код в плане спавна
export const MINI_DEF = {
  name: 'Таран',
  color: '#f59e0b',
  dark: '#4a2a05',
  glow: 'rgba(245,158,11,',
  radius: 21,
  hpMult: 6, // здоровье относительно обычного врага этой волны
  speedMult: 0.75, // скорость относительно обычного врага
  reward: 8,
  leakDmg: 2, // жизней за утечку
};

// ---------- БАЛАНС (все цифры геймдизайна тут) ----------
export const CONFIG = {
  lives: 20, // жизни на старте
  essenceStart: 30, // стартовая эссенция (расходуется на улучшения)
  sellBase: 5, // возврат за продажу (+3 за каждый уровень заряда)

  autoFillInterval: 2.0, // период автоматического заполнения пустых клеток (сек)
  abilityDuration: 10, // способность «Накопление»: сколько секунд длится
  swapDuration: 5, // эффект «Обмен»: сколько секунд можно менять местами два шарика
  autoAllDuration: 10, // эффект «Автоатака»: сколько секунд все шарики стреляют сами
  abilityDropChance: 0.006, // шанс, что моб уронит способность (0.6%)
  abilityMergeInterval: 0.3, // во время способности соседние одинаковые шарики сливаются раз в эту паузу
  abilityFillInterval: 1.0, // во время способности новые шарики падают в пустые клетки чаще
  burstCap: 50, // потолок множителя у шариков, слитых способностью
  upgradeCost: 100, // стоимость одного улучшения типа (зажим шарика на поле)

  deckSize: 6, // шариков в колоде забега (колода собирается в инвентаре)
  bossPrepTime: 8, // подготовка перед босс-волной (рулетка + время на подготовку)

  cooldown: 1.3, // перезарядка шарика после выстрела (сек)

  enemyHp: 8, // здоровье обычного врага на 1-й волне (было 7)
  enemyHpGrowth: 1.16, // во сколько раз растёт здоровье каждую волну (было 1.14)
  enemySpeed: 42, // скорость врага (px/сек) на 1-й волне (было 53, в начале медленнее) (подогнано под короткую трассу: круг занимает как раньше)
  enemySpeedGrowth: 1.2, // прирост скорости за волну
  enemySpeedCap: 78, // максимум скорости
  enemyReward: 2, // эссенция за обычного врага

  waveCountBase: 7, // врагов на волне N = base + N * per (было 6 + 3N, +1 враг на волне)
  waveCountPer: 4,
  spawnInterval: 0.95, // пауза между появлением врагов (сек)
  spawnIntervalMin: 0.4,

  prepTime: 6, // пауза между волнами (сек)
  firstPrep: 9, // пауза перед самой первой волной
  callBonus: 5, // бонус эссенции за досрочный вызов волны
  clearBonusBase: 8, // награда за зачистку волны = base + номер волны

  bossEvery: 5, // каждая N-я волна — босс
  bossHp: 45, // здоровье босса (первая босс-волна)
  bossHpGrowth: 1.35, // рост здоровья босса
  bossSpeed: 39,
  bossReward: 20,
  bossLeak: 5, // сколько жизней забирает босс, если ушёл
  miniFromWave: 3, // с какой волны появляется минибосс
  miniChance: 0.5, // шанс минибосса на обычной волне (не более одного)

  maxLevel: 9, // максимум накопления в одном шарике
  // накопление: каждый уровень заряда добавляет к урону залпа этот процент
  // (заряд 9 → +18%). Множитель действует на все снаряды залпа.
  accumDmgPerLevel: 0.02,
  // Шарик, соединённый больше чем из двух (заряд больше 2), не лопается при переключении в
  // «Совмещение» и остаётся на поле. Его выстрелы в «Совмещении» бьют вдвое сильнее.
  stayLevel: 2,
  stayDmgMul: 2,
  // Эффекты (способность «Накопление» и «Обмен») пока скрыты: не выпадают с мобов и не показываются.
  // Чтобы вернуть — поставить true.
  effectsEnabled: false,
  // метка высасывает эссенцию из мобов: за каждую единицу урона метки (без опыта и разгона)
  markDrain: 0.5,

  // Заряжающийся моб: появляется в начале трассы, T секунд до полной зарядки выбирается
  // при создании. Серый → сиреневый. Убит полностью заряженным — на трассе остаётся лужа
  // эликсира: мобы в ней идут быстрее. Убит раньше — лужи нет.
  charger: {
    chance: 0.2, // доля заряжающихся среди обычных мобов волны
    fromWave: 2, // с какой волны появляются
    chargeMin: 3, // T: минимум секунд до полной зарядки
    chargeMax: 8, // T: максимум секунд до полной зарядки
    puddleRadius: 70, // радиус лужи вдоль трассы, px (в обе стороны от точки смерти)
    puddleDuration: 8, // сколько секунд лужа держится на трассе
    puddleSpeed: 1.6, // скорость мобов внутри лужи (×; 1.6 = +60%)
    puddleBoss: false, // действует ли лужа на боссов
  },

  // Газ: шарик выпускает облако не снарядом, а облаком у цели. Облако разрастается
  // до radius за spread секунд, держится duration и каждые tick секунд жжёт врагов внутри.
  gas: {
    radius: 50, // радиус облака при полном разлёте, px (было 80: газ был вдвое сильнее остальных)
    spread: 0.5, // секунд на разлёт облака до полного радиуса
    duration: 2, // сколько секунд облака держится (было 3.2)
    tick: 0.6, // раз в сколько секунд облако жжёт врагов внутри (было 0.4)
    slow: 0.6, // скорость врагов внутри облака (×; 0.6 = на 40% медленнее)
  },

  // Мина: ставится на трассе впереди врага, взрывается, когда враг подходит близко.
  mine: {
    radius: 62, // радиус взрыва, px
    dmg: 3, // урон взрыва по всем врагам в радиусе
    arm: 0.4, // с: сколько мина взводится после установки
    trigger: 26, // px: враг ближе этого (плюс его радиус) подрывает мину
    life: 25, // с: сколько мина лежит на трассе
    ahead: 70, // px по трассе впереди цели, куда ставится мина
  },

  // Бомба: разбрасывается по всей трассе и лежит. Когда враг подходит ближе trigger
  // (плюс его радиус), запускается фитиль fuse, и бомба взрывается. Без врагов гаснет через life.
  bomb: {
    radius: 85, // радиус взрыва, px
    dmg: 6, // урон взрыва
    fuse: 1.5, // с: задержка от касания врага до взрыва
    trigger: 40, // px: враг ближе этого (плюс его радиус) запускает фитиль
    life: 25, // с: сколько бомба лежит на трассе, если враг не пришёл
  },

  // Резонанс: снаряд метит врага. Помеченный враг получает больше урона от всех источников.
  resonance: {
    dmg: 1, // урон снаряда
    mul: 1.1, // урон по помеченному врагу (×; 1.1 = +10%; было +2% — почти ничего)
    dur: 3, // с: сколько держится метка
  },

  // Бенгальский: снаряд летит к врагу, поджигает его и по пути выпускает искры
  // в три стороны (тремя лучами, вращаясь). Искры жгут врагов на своём пути.
  bengal: {
    hit: 2, // урон попадания снаряда (до уровней и дерева)
    burnDps: 0.8, // поджог: урон во времени в секунду (было 1)
    burnDur: 2, // поджог: сколько секунд держится (было 2.5)
    spark: 1, // урон одной искры при касании
    sparkSpeed: 340, // скорость искр, px/с (быстрые)
    sparkLife: 0.5, // сколько искра живёт (дальность = скорость × жизнь)
    emitRate: 12, // залпов искр в секунду у летящего снаряда (каждый залп — три искры; было 16)
    spin: 11, // скорость вращения «лучей» искр, рад/с
    burst: 6, // искр при попадании (разлетаются по кругу)
    cap: 240, // максимум искр на поле (защита от лагов)
  },

  // Обменщик: меняется местами с соседним шариком. Сам не стреляет.
  swap: {
    cd: 4, // с: перезарядка обмена
  },

  // Активатор: раз в cd сам запускает атаку всех соседних шариков (их перезарядка не нужна).
  trigger: {
    cd: 6, // с: перезарядка активатора
    shots: 2, // снарядов у каждого соседа за срабатывание (до уровня и дерева)
  },
};

// Радиус облака газа в момент c.age: быстро разрастается и останавливается
export function gasRadius(c: { age: number; rMax: number }): number {
  const t = Math.min(1, Math.max(0, c.age / CONFIG.gas.spread));
  return c.rMax * (1 - (1 - t) * (1 - t));
}

// Множитель урона залпа заряженного шарика (только для заряда 2 и выше)
export function accumMul(level: number): number {
  return level >= 2 ? 1 + level * CONFIG.accumDmgPerLevel : 1;
}

// Множитель шарика, слитого способностью: каждое слияние удваивает, потолок burstCap (50x).
// units — сколько базовых шариков слито в этот (1 = не сливали).
export function burstMul(units: number | undefined): number {
  const n = units ?? 1;
  return n <= 1 ? 1 : Math.min(CONFIG.burstCap, 2 ** (n - 1));
}

// ---------- Характеристики типов по уровням ----------
// Улучшение теперь по типам: зажатый на поле шарик исчезает, а уровень
// ЕГО ТИПА растёт (стоит фиксированные CONFIG.upgradeCost эссенции).
// lvl = 1 — базовый уровень. Одни и те же формулы использует движок
// (сила эффектов) и панель колоды (показ статов «сейчас» и «будет»).
export function typeStatValue(t: OrbType, stat: string, lvl: number): number {
  const g = Math.max(0, lvl - 1);
  switch (t) {
    case 'fire':
      return stat === 'dmg' ? 3 + g : 1; // основной урон / урон соседям
    case 'ice':
      // slow = множитель скорости врага (0.55 = враг идёт на 55%)
      return stat === 'slow' ? Math.max(0.15, 0.55 - 0.05 * g) : stat === 'dur' ? 2.3 + 0.4 * g : 1;
    case 'bolt':
      return stat === 'dmg' ? 2 + g : stat === 'chain' ? 1 + g : 150 + 30 * g;
    case 'poison':
      return stat === 'dps' ? 1.2 + 0.6 * g : stat === 'dur' ? 4 + 0.5 * g : 1;
    case 'spiky':
      return 4 + g; // иглы
    case 'amp':
      return stat === 'dmg' ? 1 + g : 2; // урон собственного эхо-снаряда / множитель залпа соседа
    case 'nova':
      return stat === 'dmg' ? 3 + g : 85 + 20 * g;
    case 'stun':
      return 1.2 + 0.4 * g; // длительность паралича, с
    case 'pierce':
      return stat === 'dmg' ? 2 + g : 2 + g; // урон / сколько врагов пробивает
    case 'vampire':
      return stat === 'dmg' ? 1 + g : 1; // урон / эссенция за попадание
    case 'barrage':
      return 5 + g; // снарядов в залпе
    case 'gas':
      // rad — радиус облака; dur — длительность; dmg — урон за тик; slow — скорость врагов внутри
      if (stat === 'rad') return CONFIG.gas.radius;
      if (stat === 'dur') return CONFIG.gas.duration + 0.4 * g;
      if (stat === 'dmg') return 1 + g;
      if (stat === 'slow') return CONFIG.gas.slow;
      return 1;
    case 'mine':
      // dmg — урон взрыва; rad — радиус; arm — время взвода, с
      if (stat === 'dmg') return CONFIG.mine.dmg + g;
      if (stat === 'rad') return CONFIG.mine.radius;
      if (stat === 'arm') return CONFIG.mine.arm;
      return 1;
    case 'bomb':
      // dmg — урон взрыва; rad — радиус; dur — задержка до взрыва, с
      if (stat === 'dmg') return CONFIG.bomb.dmg + g;
      if (stat === 'rad') return CONFIG.bomb.radius;
      if (stat === 'dur') return CONFIG.bomb.fuse;
      return 1;
    case 'resonance':
      // dmg — урон снаряда; mul — урон по помеченному врагу (×); dur — длительность метки
      if (stat === 'dmg') return CONFIG.resonance.dmg + g;
      if (stat === 'mul') return CONFIG.resonance.mul + 0.004 * g;
      if (stat === 'dur') return CONFIG.resonance.dur;
      return 1;
    case 'swap':
      return stat === 'cd' ? Math.max(1.5, CONFIG.swap.cd - 0.5 * g) : 1;
    case 'copy':
      // combo — бонус комбо к снарядам копии (от уровня)
      return stat === 'combo' ? g : stat === 'cd' ? CONFIG.cooldown : 1;
    case 'trigger':
      return stat === 'cd' ? CONFIG.trigger.cd : stat === 'shots' ? CONFIG.trigger.shots + g : 1;
    case 'bengal':
      // dmg — урон попадания; dps — поджог в секунду; dur — длительность поджога;
      // sdmg — урон искры; rng — дальность искр, px
      if (stat === 'dmg') return CONFIG.bengal.hit + g;
      if (stat === 'dps') return CONFIG.bengal.burnDps + 0.5 * g;
      if (stat === 'dur') return CONFIG.bengal.burnDur + 0.3 * g;
      if (stat === 'sdmg') return CONFIG.bengal.spark + g;
      if (stat === 'rng') return CONFIG.bengal.sparkSpeed * CONFIG.bengal.sparkLife;
      return 1;
    case 'mark':
      // dmg — урон попадания; dps — урон метки в секунду; dur — длительность метки;
      // cap — меток на одном враге (без дерева)
      if (stat === 'dmg') return 1 + g;
      if (stat === 'dps') return 1 + 0.5 * g;
      if (stat === 'dur') return 3.5 + 0.5 * g;
      if (stat === 'cap') return 2;
      return 1;
    default:
      return 1;
  }
}

function fmtStat(v: number): string {
  const r = Math.round(v * 10) / 10;
  return Number.isInteger(r) ? `${r}` : r.toFixed(1).replace('.', ',');
}

// Строка характеристики для панели колоды: next пустой, если значение
// при следующем улучшении не изменится.
export interface StatRow {
  label: string;
  cur: string;
  next: string;
}

export function typeStatRows(t: OrbType, lvl: number): StatRow[] {
  const g = Math.max(0, lvl - 1);
  const v = (stat: string) => typeStatValue(t, stat, lvl);
  const n = (stat: string) => typeStatValue(t, stat, lvl + 1);
  const R = (label: string, cur: number, next: number, unit = ''): StatRow => ({
    label,
    cur: fmtStat(cur) + unit,
    next: Math.abs(next - cur) > 1e-9 ? fmtStat(next) + unit : '',
  });
  switch (t) {
    case 'fire':
      return [R('Урон', v('dmg'), n('dmg')), R('Урон соседним врагам', 1, 1)];
    case 'ice':
      return [
        R('Урон', 1, 1),
        R('Скорость врага', v('slow') * 100, n('slow') * 100, '%'),
        R('Длительность замедления', v('dur'), n('dur'), ' с'),
      ];
    case 'bolt':
      return [R('Урон', v('dmg'), n('dmg')), R('Целей в цепи', v('chain'), n('chain')), R('Радиус цепи', v('rad'), n('rad'))];
    case 'poison':
      return [R('Урон', 1, 1), R('Яд, урон во времени', v('dps'), n('dps')), R('Длительность яда', v('dur'), n('dur'), ' с')];
    case 'spiky':
      return [
        R('Игл при взрыве', v('x'), n('x')),
        R('Урон иглы врагам', 1 + g, 2 + g),
      ];
    case 'amp':
      return [
        R('Урон эхо-снаряда', v('dmg'), n('dmg')),
        { label: 'Снаряды соседнего шарика', cur: 'в два раза больше', next: '' },
      ];
    case 'nova':
      return [R('Урон', v('dmg'), n('dmg')), R('Радиус взрыва', v('rad'), n('rad'))];
    case 'stun':
      return [R('Урон', 1, 1), R('Длительность паралича', v('dur'), n('dur'), ' с')];
    case 'pierce':
      return [R('Урон', v('dmg'), n('dmg')), R('Пробивает врагов', v('p'), n('p'))];
    case 'vampire':
      return [R('Урон', v('dmg'), n('dmg')), R('Эссенция за попадание', 1, 1)];
    case 'barrage':
      return [R('Снарядов в залпе', v('x'), n('x')), R('Урон снаряда', 1, 1)];
    case 'gas':
      return [
        R('Урон за тик', v('dmg'), n('dmg')),
        R('Тик урона', CONFIG.gas.tick, CONFIG.gas.tick, ' с'),
        R('Радиус облака', v('rad'), n('rad')),
        R('Длительность облака', v('dur'), n('dur'), ' с'),
        R('Скорость врагов в облаке', v('slow') * 100, n('slow') * 100, '%'),
      ];
    case 'mine':
      return [
        R('Урон взрыва', v('dmg'), n('dmg')),
        R('Радиус взрыва', v('rad'), n('rad')),
        R('Взводится за', CONFIG.mine.arm, CONFIG.mine.arm, ' с'),
      ];
    case 'bomb':
      return [
        R('Урон взрыва', v('dmg'), n('dmg')),
        R('Радиус взрыва', v('rad'), n('rad')),
        R('Взрыв через', v('dur'), v('dur'), ' с'),
      ];
    case 'resonance':
      return [
        R('Урон', v('dmg'), n('dmg')),
        R('Урон по помеченному врагу', (v('mul') - 1) * 100, (n('mul') - 1) * 100, '%'),
        R('Длительность метки', v('dur'), n('dur'), ' с'),
      ];
    case 'swap':
      return [R('Перезарядка обмена', v('cd'), n('cd'), ' с')];
    case 'copy':
      return [
        { label: 'Копирует', cur: 'самого сильного соседа', next: '' },
        R('Бонус комбо', v('combo'), n('combo')),
      ];
    case 'trigger':
      return [
        R('Перезарядка', v('cd'), v('cd'), ' с'),
        R('Снарядов у каждого соседа', v('shots'), n('shots')),
      ];
    case 'bengal':
      return [
        R('Урон попадания', v('dmg'), n('dmg')),
        R('Поджог, урон в секунду', v('dps'), n('dps')),
        R('Длительность поджога', v('dur'), n('dur'), ' с'),
        R('Урон искры', v('sdmg'), n('sdmg')),
        R('Дальность искр', v('rng'), v('rng'), ' px'),
      ];
    case 'mark':
      return [
        R('Урон попадания', v('dmg'), n('dmg')),
        R('Урон метки в секунду', v('dps'), n('dps')),
        R('Длительность метки', v('dur'), n('dur'), ' с'),
        R('Меток на одном враге', v('cap'), v('cap')),
      ];
    default:
      return [];
  }
}
