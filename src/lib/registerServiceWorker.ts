function productionBuild(): boolean {
  try {
    return Boolean(import.meta.env?.PROD);
  } catch {
    return false;
  }
}

export function registerServiceWorker(
  registrar: Pick<Navigator, 'serviceWorker'> | undefined = typeof navigator === 'undefined' ? undefined : navigator,
  isProduction = productionBuild(),
): void {
  if (!isProduction || !registrar || !('serviceWorker' in registrar) || !registrar.serviceWorker) {
    return;
  }
  const register = () => {
    void registrar.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Registration failures must not break the organizer UI.
    });
  };
  if (typeof document !== 'undefined' && document.readyState === 'complete') {
    register();
    return;
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('load', register, { once: true });
  }
}
