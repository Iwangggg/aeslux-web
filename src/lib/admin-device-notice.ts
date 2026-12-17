import { playAlertSound, unlockAlertSound } from "./admin-alert-sound";

const preferenceKey = "aeslux-order-device-notices";

type NativeBridge = { postMessage(message: string): void; onmessage: ((event: MessageEvent<string>) => void) | null };
type Permission = NotificationPermission | "unsupported";
type NoticeKind = "order" | "stock";

const native = (window as Window & { AesluxOrderNotices?: NativeBridge }).AesluxOrderNotices;
const web = "Notification" in window && "serviceWorker" in navigator && window.isSecureContext;
let permission: Permission = native ? "default" : web ? Notification.permission : "unsupported";
let nativeStock = false;
let deviceRegistration: Promise<ServiceWorkerRegistration> | undefined;

export function deviceNoticesEnabled() {
  try { return permission === "granted" && localStorage.getItem(preferenceKey) === "1"; }
  catch { return false; }
}

function register() {
  return deviceRegistration ??= navigator.serviceWorker.register("/order-notifications.js", { scope: "/admin/" })
    .catch(error => { deviceRegistration = undefined; throw error; });
}

export function bindDeviceNotices(button: HTMLButtonElement, status: HTMLElement, t: (key: string) => string) {
  function render() {
    const enabled = deviceNoticesEnabled();
    button.setAttribute("aria-pressed", String(enabled));
    button.title = t(permission === "denied" ? "Izin notifikasi diblokir"
      : enabled ? "Matikan notifikasi perangkat" : "Aktifkan notifikasi perangkat");
    button.hidden = permission === "unsupported";
  }

  function message(key?: string) {
    status.textContent = key ? t(key) : "";
    status.hidden = !key;
  }

  function remember(value: boolean) {
    localStorage.setItem(preferenceKey, value ? "1" : "0");
    render();
  }

  function blocked() {
    message("Izin notifikasi diblokir. Buka pengaturan notifikasi perangkat atau browser.");
  }

  if (native) {
    native.onmessage = ({ data }) => {
      const result = JSON.parse(data) as { type: "status" | "permission"; permission: NotificationPermission; stock?: boolean };
      permission = result.permission;
      nativeStock = result.stock === true;
      if (result.type === "permission") {
        button.disabled = false;
        try { remember(permission === "granted"); }
        catch { message("Notifikasi perangkat belum bisa diaktifkan."); }
        if (permission === "denied") blocked();
      }
      render();
    };
    native.postMessage(JSON.stringify({ type: "status" }));
  }

  if (!native && web) {
    // Browsers require a gesture before a page can play a notification tone.
    const prepareSound = (event: Event) => {
      if (event.isTrusted && deviceNoticesEnabled()) void unlockAlertSound();
    };
    document.addEventListener("click", prepareSound, { capture: true });
    document.addEventListener("keydown", prepareSound, { capture: true });
  }

  button.addEventListener("click", async () => {
    message();
    try {
      if (deviceNoticesEnabled()) {
        remember(false);
      } else if (native) {
        button.disabled = true;
        native.postMessage(JSON.stringify({ type: "permission" }));
      } else if (web) {
        button.disabled = true;
        permission = Notification.permission;
        const audioReady = permission === "denied" ? undefined : unlockAlertSound();
        if (permission === "default") permission = await Notification.requestPermission();
        if (permission === "granted") {
          await register();
          remember(true);
          // Do not keep permission or notification setup waiting for audio.
          void audioReady?.then(() => { if (deviceNoticesEnabled()) playAlertSound("test"); });
        } else if (permission === "denied") blocked();
        render();
      }
    } catch {
      button.disabled = false;
      message("Notifikasi perangkat belum bisa diaktifkan.");
    } finally {
      if (!native) button.disabled = false;
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    if (native) native.postMessage(JSON.stringify({ type: "status" }));
    else if (web) {
      permission = Notification.permission;
      if (permission !== "denied") message();
      render();
    }
  });
  window.addEventListener("storage", event => { if (event.key === preferenceKey) render(); });
  render();
}

export async function notifyAdminDevice(kind: NoticeKind, id: string, message: string) {
  if (!deviceNoticesEnabled()) return;
  if (native) {
    if (kind === "order" || nativeStock) native.postMessage(JSON.stringify({ type: kind, id }));
  } else if (Notification.permission === "granted") {
    const playedInPanel = document.hasFocus() && playAlertSound(kind);
    const registration = await register();
    const ready = registration.active ? registration : await navigator.serviceWorker.ready;
    await ready.showNotification("Aesluxindo", {
      body: message,
      tag: `aeslux-${kind}-${id}`,
      icon: "/favicon.svg",
      data: { kind },
      silent: playedInPanel,
    });
  }
}
