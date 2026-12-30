// Главное меню. Верхняя панель с рекордом и валютой; внизу один ряд
// одинаковых кнопок-плиток (тёмный скруглённый квадрат с иконкой и подписью,
// как «Магазин»). Центр экрана свободен.
import { useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Backpack, Coins, Dices, Menu, Sparkles, Store, Swords, Users } from 'lucide-react';
import { AccountDrawer, type AccountView } from './AccountDrawer';
import { MenuBackground } from './MenuBackground';
import { META_CFG, chestReady, deckReady, todayKey, type MetaState } from '../game/meta';
import { Roulette } from './Roulette';
import { CurrencyChips } from './common';
import { MenuDrawer } from './MenuDrawer';
import { isSoundOn, setMuted } from '../game/audio';
import { loadSettings, saveSettings, type GameSettings } from '../game/settings';
import { orbSpriteUrl } from './GameStage';
import type { OrbType } from '../game/config';

// Места шариков колоды в центре: разбросаны по полю, без ряда.
// x и y в процентах области, rot — наклон в градусах, d — задержка покачивания.
const SCATTER = [
  { x: 24, y: 22, rot: -10, size: 64, d: 0 },
  { x: 70, y: 16, rot: 8, size: 58, d: 0.6 },
  { x: 50, y: 46, rot: -4, size: 76, d: 1.2 },
  { x: 18, y: 68, rot: 12, size: 60, d: 0.3 },
  { x: 78, y: 62, rot: -8, size: 66, d: 0.9 },
  { x: 46, y: 84, rot: 5, size: 56, d: 1.5 },
];

// Колода в центре меню. Пока колода не собрана, видны пустые места.
function DeckScatter({ deck, size }: { deck: OrbType[]; size: number }) {
  return (
    <div className="relative mx-auto h-full w-full max-w-[420px]">
      <style>{`@keyframes menuBob{0%,100%{transform:translateY(0) rotate(var(--r))}50%{transform:translateY(-7px) rotate(var(--r))}}`}</style>
      {/* мягкое сияние под колодой */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[70%] w-[90%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-400/10 blur-3xl" />
      {/* линии между шариками колоды: тонкий пунктир, еле заметный (координаты в процентах, как у шариков) */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        <polyline
          points={SCATTER.slice(0, size).map((p) => `${p.x},${p.y}`).join(' ')}
          fill="none"
          stroke="rgba(251,191,36,0.22)"
          strokeWidth="1"
          strokeDasharray="3 5"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {SCATTER.slice(0, size).map((pos, i) => {
        const t = deck[i];
        return (
          <div
            key={i}
            className="absolute"
            style={{
              left: `${pos.x}%`,
              top: `${pos.y}%`,
              transform: 'translate(-50%, -50%)',
            }}
          >
            {/* на ПК шарики чуть крупнее (экран от 1024 px) */}
            <div className="origin-center lg:scale-[1.15]">
              {t ? (
                <img
                  src={orbSpriteUrl(t)}
                  alt=""
                  draggable={false}
                  className="drop-shadow-[0_8px_18px_rgba(251,191,36,0.35)]"
                  style={{
                    width: pos.size,
                    height: pos.size,
                    ['--r' as string]: `${pos.rot}deg`,
                    animation: `menuBob 4.2s ease-in-out ${pos.d}s infinite`,
                  }}
                />
              ) : (
                <span
                  className="block rounded-full border border-dashed border-white/20"
                  style={{ width: pos.size * 0.8, height: pos.size * 0.8 }}
                />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Глянцевый шар для значка рекорда
const GOLD: CSSProperties = {
  background: 'radial-gradient(circle at 32% 26%, #fff6c9 0%, #f7b733 38%, #8a4b0b 100%)',
  boxShadow: '0 0 0 2px rgba(255,255,255,0.12), 0 10px 28px -6px rgba(247,183,51,0.55), inset 0 -6px 12px rgba(0,0,0,0.25)',
};

// Кнопка-плитка: тёмный скруглённый квадрат с иконкой, подпись под ним
function TileButton({
  label,
  sub,
  subTone = 'amber',
  badge,
  accent,
  disabled,
  onClick,
  children,
}: {
  label: string;
  sub?: string;
  subTone?: 'amber' | 'white';
  badge?: boolean;
  accent?: boolean; // главная кнопка: янтарный ореол
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="flex min-w-0 flex-1 flex-col items-center text-center transition enabled:active:scale-95 disabled:opacity-45"
    >
      <span
        className={`relative flex h-[64px] w-[64px] items-center justify-center rounded-2xl border bg-slate-900/70 shadow-lg shadow-black/40 ${
          accent ? 'border-amber-300/60 shadow-amber-500/30' : 'border-white/15'
        }`}
      >
        {children}
        {badge && (
          <span className="absolute -right-1.5 -top-1.5 h-3.5 w-3.5 rounded-full border-2 border-slate-950 bg-rose-500" />
        )}
      </span>
      <span className="mt-1.5 w-full truncate text-[12px] font-extrabold leading-tight text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">
        {label}
      </span>
      {sub && (
        <span
          className={`text-[11px] font-bold [text-shadow:0_1px_3px_rgba(0,0,0,0.9)] ${
            subTone === 'amber' ? 'text-amber-300' : 'text-white/70'
          }`}
        >
          {sub}
        </span>
      )}
    </button>
  );
}

export function MainMenu({
  meta,
  onPlay,
  onShop,
  onInventory,
  onCoop,
  account,
  authNotice,
  onCreateAccount,
  onSignIn,
  onLogout,
  onTutorial,
  onUpdate,
}: {
  meta: MetaState;
  onPlay: () => void;
  onShop: () => void;
  onInventory: () => void;
  onCoop: () => void;
  account: AccountView;
  authNotice: string | null;
  onCreateAccount: (login: string, password: string) => Promise<void>;
  onSignIn: (login: string, password: string) => Promise<void>;
  onLogout: () => Promise<void>;
  onTutorial: () => void;
  onUpdate: (fn: (m: MetaState) => MetaState) => void;
}) {
  const ready = deckReady(meta);
  const [accountOpen, setAccountOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [rouletteOpen, setRouletteOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(isSoundOn);
  const [settings, setSettings] = useState<GameSettings>(loadSettings);
  const changeSettings = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
  };
  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#0b0e18] text-white">
      {/* фон: космос с мягкой туманностью и звёздами */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_35%,#3b2a7a_0%,#1a1446_42%,#0b0e18_78%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_80%_70%,rgba(168,85,247,0.22),transparent_45%)]" />
      {/* интерактивный фон: янтарные шары реагируют на указатель и касание */}
      <MenuBackground animated={settings.menuMotion} />

      {/* янтарные световые пятна по краям (не в центре) */}
      <div className="pointer-events-none absolute -left-24 top-[30%] h-64 w-64 rounded-full bg-amber-400/15 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-[22%] h-72 w-72 rounded-full bg-amber-500/15 blur-3xl" />
      <div
        className="pointer-events-none absolute left-[8%] top-[62%] h-3 w-3 rounded-full"
        style={{ ...GOLD, opacity: 0.8 }}
      />
      <div
        className="pointer-events-none absolute right-[10%] top-[24%] h-4 w-4 rounded-full"
        style={{ ...GOLD, opacity: 0.7 }}
      />

      {/* верхняя панель: значок рекорда слева, валюта справа */}
      <header
        className="relative z-10 flex shrink-0 items-center justify-between gap-2 px-3"
        style={{ paddingTop: 'max(10px, env(safe-area-inset-top))' }}
      >
        {meta.spin ? (
          <button
            onClick={() => setRouletteOpen(true)}
            aria-label="Рулетка"
            title="Рулетка: монеты забега"
            className="flex items-center gap-2 rounded-2xl border border-amber-300/40 bg-slate-950/70 px-2.5 py-1.5 shadow-lg shadow-black/40 transition active:scale-95"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-400/20 text-amber-300">
              <Dices size={18} />
            </span>
            <span className="text-[13px] font-extrabold text-amber-100">Рулетка</span>
            <span className="flex items-center gap-1 text-[13px] font-extrabold tabular-nums text-amber-200">
              <Coins size={14} className="text-amber-300" />
              {meta.spin.coins}
            </span>
          </button>
        ) : (
          <span />
        )}
        <div className="ml-auto flex items-center gap-1.5">
          <CurrencyChips meta={meta} />
          <button
            onClick={() => setMenuOpen(true)}
            aria-label="Меню"
            title="Меню"
            
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-slate-950/70 text-slate-200 shadow-lg shadow-black/40 transition active:scale-95"
          >
            <Menu size={18} />
          </button>
        </div>
      </header>

      {rouletteOpen && (
        <Roulette meta={meta} onUpdate={onUpdate} onClose={() => setRouletteOpen(false)} />
      )}

      {menuOpen && (
        <MenuDrawer
          stats={{ bestWave: meta.bestWave, runs: meta.runs, tickets: meta.tickets }}
          accountLabel={account.status === 'in' ? `Вы вошли как ${account.login}` : 'Гость. Войти или создать'}
          soundOn={soundOn}
          motionOn={settings.menuMotion}
          onAccount={() => {
            setMenuOpen(false);
            setAccountOpen(true);
          }}
          onTutorial={() => {
            setMenuOpen(false);
            onTutorial();
          }}
          onToggleSound={() => {
            setMuted(soundOn);
            setSoundOn(!soundOn);
          }}
          onToggleMotion={() => changeSettings({ ...settings, menuMotion: !settings.menuMotion })}
          onClose={() => setMenuOpen(false)}
        />
      )}

      {accountOpen && (
        <AccountDrawer
          account={account}
          notice={authNotice}
          onClose={() => setAccountOpen(false)}
          onCreate={onCreateAccount}
          onSignIn={onSignIn}
          onLogout={onLogout}
        />
      )}

      {/* заголовок игры — сверху */}
      <div className="relative z-10 shrink-0 px-4 pt-3 text-center">
        <div className="font-display text-[30px] font-black tracking-[0.12em] text-amber-100 [text-shadow:0_0_28px_rgba(251,191,36,0.55),0_2px_4px_rgba(0,0,0,0.6)] sm:text-[40px]">
          AngryBalls
        </div>
      </div>

      {/* центр: колода разбросанными шариками */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center px-4 pb-2 pt-3">
        <div className="mb-1 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.25em] text-slate-400">
          <span>Колода</span>
          <span className={deckReady(meta) ? 'text-amber-300' : 'text-slate-500'}>
            {meta.deck.length}/{META_CFG.deckSize}
          </span>
        </div>
        <div className="relative min-h-0 w-full flex-1">
          <DeckScatter deck={meta.deck} size={META_CFG.deckSize} />
        </div>
      </div>

      {/* нижний ряд кнопок (в колонке, на широком экране не растягивается) */}
      <div
        className="relative z-10 mx-auto w-full max-w-[560px] shrink-0 px-3"
        style={{ paddingBottom: 'max(18px, env(safe-area-inset-bottom))' }}
      >
        {!ready && (
          <div className="mb-3 flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-center text-[12px] font-bold text-amber-200">
            <Sparkles size={14} className="shrink-0" />
            Соберите колоду из {META_CFG.deckSize} шариков в инвентаре, чтобы играть
          </div>
        )}
        <div className="flex items-start justify-between gap-1">
          <TileButton label="Магазин" badge={chestReady(meta, todayKey())} onClick={onShop}>
            <Store size={34} className="text-amber-300" />
          </TileButton>
          <TileButton
            label="Инвентарь"
            sub={`${meta.deck.length}/${META_CFG.deckSize}`}
            subTone="white"
            onClick={onInventory}
          >
            <Backpack size={32} className="text-sky-300" />
          </TileButton>
          <TileButton label="Играть" accent disabled={!ready} onClick={onPlay}>
            <Swords size={34} className="text-amber-300" />
          </TileButton>
          {/* гость: нажатие сразу открывает вход в аккаунт (без входа вдвоём не играют) */}
          <TileButton
            label="Кооперация"
            sub={account.status === 'in' ? 'по сети' : 'войти'}
            subTone={account.status === 'in' ? 'white' : 'amber'}
            onClick={account.status === 'in' ? onCoop : () => setAccountOpen(true)}
          >
            <Users size={32} className="text-emerald-300" />
          </TileButton>
        </div>
      </div>
    </div>
  );
}
