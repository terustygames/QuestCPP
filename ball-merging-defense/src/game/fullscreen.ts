// Полный экран на телефоне: браузер разрешает его только по нажатию пользователя.
// Включаем при первом касании. Ошибки и отсутствие поддержки (iPhone в Safari) молча пропускаем.
export function enterFullscreenOnPhone() {
  if (typeof document === 'undefined') return;
  if (document.fullscreenElement) return;
  if (typeof window.matchMedia !== 'function' || !window.matchMedia('(pointer: coarse)').matches) return;
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
  const req = el.requestFullscreen?.bind(el) ?? el.webkitRequestFullscreen?.bind(el);
  if (!req) return;
  try {
    const p = req();
    if (p && typeof (p as Promise<void>).catch === 'function') (p as Promise<void>).catch(() => {});
  } catch {
    // браузер не дал полный экран — ничего страшного
  }
}
