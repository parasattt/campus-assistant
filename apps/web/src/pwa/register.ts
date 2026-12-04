type OfflineState =
  "file" | "unavailable" | "preparing" | "ready" | "conflict" | "error";

export function registerOffline(update: (state: OfflineState) => void): void {
  if (location.protocol === "file:") {
    update("file");
    return;
  }
  if (
    !import.meta.env.PROD ||
    !window.isSecureContext ||
    !navigator.serviceWorker ||
    !window.caches
  ) {
    update("unavailable");
    return;
  }
  update("preparing");
  void (async () => {
    const workerURL = new URL("/sw.js", location.href).href;
    const current = await navigator.serviceWorker.getRegistration();
    if (
      [current?.active, current?.waiting, current?.installing].some(
        (worker) => worker && worker.scriptURL !== workerURL,
      )
    ) {
      update("conflict");
      return;
    }
    await navigator.serviceWorker.register(workerURL);
    await navigator.serviceWorker.ready;
    update("ready");
  })().catch((error) => {
    console.warn("Offline shell registration failed", error);
    update("error");
  });
}
