// Настройки игры, которые хранятся в браузере (отдельно от прогресса).
const KEY = 'orbital_settings_v1';

export interface GameSettings {
  menuMotion: boolean; // анимация шариков в главном меню
}

export function loadSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw) as Partial<GameSettings>;
      return { menuMotion: d.menuMotion !== false };
    }
  } catch {
    // нет localStorage или испорченная запись — берём значения по умолчанию
  }
  return { menuMotion: true };
}

export function saveSettings(s: GameSettings): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // без localStorage настройка действует до перезагрузки
  }
}
