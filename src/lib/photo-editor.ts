import { browserAdminTranslator } from "./browser-language";
import { maxPhotoBytes } from "./photo-limits";

type Crop = "original" | "square" | "wide";
type Point = { x: number; y: number };
type PhotoRect = Point & { width: number; height: number };

const presets = {
  neutral: { brightness: 1, saturation: 1 },
  bright: { brightness: 1.14, saturation: 1.16 },
  soft: { brightness: 1.05, saturation: .68 },
  mono: { brightness: 1, saturation: 0 },
};
type Preset = keyof typeof presets;
type PhotoSettings = {
  crop: Crop;
  turn: number;
  angle: number;
  selection: PhotoRect;
  brightness: number;
  saturation: number;
  preset: Preset;
};

const adjustments = {
  angle: { min: -45, max: 45, step: 5, unit: "°" },
  brightness: { min: 55, max: 150, step: 5, unit: "%" },
  saturation: { min: 0, max: 175, step: 5, unit: "%" },
};
type Adjustment = keyof typeof adjustments;

const arrowOffsets: Record<string, Point | undefined> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowRight: { x: 1, y: 0 },
};
const ratios = { original: 0, square: 1, wide: 16 / 10 };
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function photoBounds(photo: HTMLImageElement, turn: number): PhotoRect {
  const { naturalWidth, naturalHeight } = photo;
  return turn % 180
    ? { x: 0, y: 0, width: naturalHeight, height: naturalWidth }
    : { x: 0, y: 0, width: naturalWidth, height: naturalHeight };
}

function fitInside(rect: PhotoRect, ratio: number): PhotoRect {
  if (!ratio) return rect;
  const width = Math.min(rect.width, rect.height * ratio);
  const height = width / ratio;
  return { x: rect.x + (rect.width - width) / 2, y: rect.y + (rect.height - height) / 2, width, height };
}

function changeRatio(rect: PhotoRect, bounds: PhotoRect, ratio: number): PhotoRect {
  if (!ratio) return rect;
  const width = Math.min(Math.sqrt(rect.width * rect.height * ratio), bounds.width, bounds.height * ratio);
  const height = width / ratio;
  return {
    x: clamp(rect.x + (rect.width - width) / 2, 0, bounds.width - width),
    y: clamp(rect.y + (rect.height - height) / 2, 0, bounds.height - height),
    width,
    height,
  };
}

function resizeCrop(start: PhotoRect, bounds: PhotoRect, handle: Point, delta: Point, ratio: number): PhotoRect {
  if (!handle.x && !handle.y) {
    return {
      ...start,
      x: clamp(start.x + delta.x, 0, bounds.width - start.width),
      y: clamp(start.y + delta.y, 0, bounds.height - start.height),
    };
  }
  const anchorX = start.x + start.width * (1 - handle.x) / 2;
  const anchorY = start.y + start.height * (1 - handle.y) / 2;
  const limit = (anchor: number, length: number, side: number) => {
    if (side > 0) return length - anchor;
    if (side < 0) return anchor;
    return 2 * Math.min(anchor, length - anchor);
  };
  const maxWidth = limit(anchorX, bounds.width, handle.x);
  const maxHeight = limit(anchorY, bounds.height, handle.y);
  const minWidth = Math.min(start.width, bounds.width * .14);
  const minHeight = Math.min(start.height, bounds.height * .14);
  const proposedWidth = start.width + delta.x * handle.x;
  const proposedHeight = start.height + delta.y * handle.y;
  let width = start.width;
  let height = start.height;
  if (ratio) {
    let proposed = proposedWidth;
    if (!handle.x) proposed = proposedHeight * ratio;
    else if (handle.y) proposed = (proposedWidth + proposedHeight / ratio) / (1 + 1 / (ratio * ratio));
    const maximum = Math.min(maxWidth, maxHeight * ratio);
    width = clamp(proposed, Math.min(maximum, Math.max(minWidth, minHeight * ratio)), maximum);
    height = width / ratio;
  } else {
    if (handle.x) width = clamp(proposedWidth, Math.min(minWidth, maxWidth), maxWidth);
    if (handle.y) height = clamp(proposedHeight, Math.min(minHeight, maxHeight), maxHeight);
  }
  return { x: anchorX - width * (1 - handle.x) / 2, y: anchorY - height * (1 - handle.y) / 2, width, height };
}

function canvasSize(rect: PhotoRect, limit: number) {
  const scale = Math.min(1, limit / Math.max(rect.width, rect.height));
  return { width: Math.max(1, Math.round(rect.width * scale)), height: Math.max(1, Math.round(rect.height * scale)) };
}

function colors({ brightness, saturation, preset }: PhotoSettings) {
  return { brightness: brightness * presets[preset].brightness, saturation: saturation * presets[preset].saturation };
}

function filter({ brightness, saturation }: ReturnType<typeof colors>) {
  return `brightness(${brightness}%) saturate(${saturation}%)`;
}

function draw(canvas: HTMLCanvasElement, photo: HTMLImageElement, settings: PhotoSettings, region: PhotoRect, applyColors = false) {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas unavailable");
  const { width, height } = canvas;
  const bounds = photoBounds(photo, settings.turn);
  const angle = (settings.turn + settings.angle) * Math.PI / 180;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  // Straightening keeps the underlying editing area filled, so its crop cannot include empty corners.
  const scale = Math.max(
    (bounds.width * cos + bounds.height * sin) / photo.naturalWidth,
    (bounds.width * sin + bounds.height * cos) / photo.naturalHeight,
  );
  const imageWidth = photo.naturalWidth * scale;
  const imageHeight = photo.naturalHeight * scale;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  const canvasFilter = typeof context.filter === "string";
  const tone = colors(settings);
  context.save();
  if (applyColors && canvasFilter) context.filter = filter(tone);
  context.scale(width / region.width, height / region.height);
  context.translate(bounds.width / 2 - region.x, bounds.height / 2 - region.y);
  context.rotate(angle);
  context.drawImage(photo, -imageWidth / 2, -imageHeight / 2, imageWidth, imageHeight);
  context.restore();

  if (applyColors && !canvasFilter) {
    const image = context.getImageData(0, 0, width, height);
    const brightness = tone.brightness / 100;
    const saturation = tone.saturation / 100;
    for (let i = 0; i < image.data.length; i += 4) {
      const grey = .213 * image.data[i] + .715 * image.data[i + 1] + .072 * image.data[i + 2];
      for (let channel = 0; channel < 3; channel++) {
        image.data[i + channel] = (grey + (image.data[i + channel] - grey) * saturation) * brightness;
      }
    }
    context.putImageData(image, 0, 0);
  }
}

export function bindPhotoEditor(editor: HTMLElement) {
  const t = browserAdminTranslator();
  const input = document.getElementById(editor.dataset.photoEditor ?? "");
  const dialog = editor.querySelector("dialog");
  const canvas = editor.querySelector<HTMLCanvasElement>("[data-photo-preview]");
  const frame = editor.querySelector<HTMLElement>("[data-photo-frame]");
  const cropFrame = editor.querySelector<HTMLElement>("[data-photo-selection]");
  const openButton = editor.querySelector<HTMLButtonElement>("[data-edit-photo]");
  const apply = editor.querySelector<HTMLButtonElement>("[data-photo-apply]");
  const error = editor.querySelector<HTMLElement>("[data-photo-error]");
  const editorError = editor.querySelector<HTMLElement>("[data-editor-error]");
  if (!(input instanceof HTMLInputElement) || !input.form || !dialog || !canvas || !frame || !cropFrame || !openButton || !apply) return;

  const defaultCrop = editor.dataset.crop as Crop;
  const defaultSettings = (photo: HTMLImageElement): PhotoSettings => ({
    crop: defaultCrop,
    turn: 0,
    angle: 0,
    selection: fitInside(photoBounds(photo, 0), ratios[defaultCrop]),
    brightness: 100,
    saturation: 100,
    preset: "neutral",
  });
  const tabs = [...dialog.querySelectorAll<HTMLButtonElement>("[data-photo-tab]")];
  const steppers = [...dialog.querySelectorAll<HTMLButtonElement>("[data-photo-adjust]")];
  const values = [...dialog.querySelectorAll<HTMLOutputElement>("[data-photo-value]")];
  const handles = [...cropFrame.querySelectorAll<HTMLButtonElement>("button")];
  const filters = [...dialog.querySelectorAll<HTMLButtonElement>("[data-photo-filter]")];
  const cropControl = dialog.querySelector<HTMLSelectElement>("[data-photo-crop]");
  const workspace = dialog.querySelector<HTMLElement>(".photo-workspace");
  let settings: PhotoSettings;
  let photo: HTMLImageElement | undefined;
  let edited: File | undefined;
  let saved: PhotoSettings | undefined;
  let revision = 0;
  let opening = 0;
  let pendingFrame = 0;
  let activeMode = "crop";
  let drag: { pointer: number; rect: PhotoRect; start: Point } | undefined;

  const showError = (target: HTMLElement | null, message = "") => {
    if (!target) return;
    target.textContent = message ? t(message) : "";
    target.hidden = !message;
  };

  const showCrop = (bounds: PhotoRect) => {
    const { x, y, width, height } = settings.selection;
    frame.style.setProperty("--cut-left", `${x / bounds.width * 100}%`);
    frame.style.setProperty("--cut-top", `${y / bounds.height * 100}%`);
    frame.style.setProperty("--cut-width", `${width / bounds.width * 100}%`);
    frame.style.setProperty("--cut-height", `${height / bounds.height * 100}%`);
  };

  const paint = () => {
    cancelAnimationFrame(pendingFrame);
    pendingFrame = requestAnimationFrame(() => {
      if (!photo || !dialog.open) return;
      const bounds = photoBounds(photo, settings.turn);
      const region = activeMode === "crop" ? bounds : settings.selection;
      const { width, height } = canvasSize(region, 960);
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      canvas.style.filter = filter(colors(settings));
      draw(canvas, photo, settings, region);
      if (activeMode === "crop") showCrop(bounds);
      if (activeMode !== "filter") return;
      for (const button of filters) {
        const thumbnail = button.querySelector("canvas");
        if (!thumbnail) continue;
        const sample = { ...settings, preset: button.dataset.photoFilter as Preset };
        thumbnail.style.filter = filter(colors(sample));
        draw(thumbnail, photo, sample, fitInside(settings.selection, thumbnail.width / thumbnail.height));
      }
    });
  };

  const selectTab = (selected: HTMLButtonElement) => {
    activeMode = selected.dataset.photoTab ?? "crop";
    for (const tab of tabs) {
      const isSelected = tab === selected;
      tab.setAttribute("aria-selected", String(isSelected));
      tab.tabIndex = isSelected ? 0 : -1;
      const panel = document.getElementById(tab.getAttribute("aria-controls") ?? "");
      panel?.toggleAttribute("inert", !isSelected);
    }
    frame.toggleAttribute("data-cropping", activeMode === "crop");
    paint();
  };

  const refresh = () => {
    if (!photo) return;
    if (cropControl) cropControl.value = settings.crop;
    for (const button of steppers) {
      const name = button.dataset.photoAdjust as Adjustment;
      const { min, max } = adjustments[name];
      const limit = Number(button.dataset.delta) < 0 ? min : max;
      button.setAttribute("aria-disabled", String(settings[name] === limit));
    }
    for (const output of values) {
      const name = output.dataset.photoValue as Adjustment;
      output.value = `${settings[name]}${adjustments[name].unit}`;
    }
    for (const button of filters) button.setAttribute("aria-pressed", String(button.dataset.photoFilter === settings.preset));
    paint();
  };

  const open = () => {
    if (!photo || dialog.open) return;
    opening++;
    settings = saved ? { ...saved } : defaultSettings(photo);
    showError(editorError);
    selectTab(tabs[0]);
    dialog.showModal();
    if (workspace) workspace.scrollTop = 0;
    refresh();
  };

  input.addEventListener("change", async () => {
    const current = ++revision;
    const file = input.files?.[0];
    saved = undefined;
    edited = undefined;
    photo = undefined;
    openButton.hidden = true;
    showError(error);
    if (!file) return;
    if (file.size > maxPhotoBytes) {
      showError(error, "Ukuran foto maksimal 3 MB.");
      input.value = "";
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (current !== revision) return;
      if (image.naturalWidth * image.naturalHeight > 36_000_000) throw new Error();
      photo = image;
      openButton.hidden = false;
      open();
    } catch {
      if (current === revision) showError(error, "Pratinjau foto tidak bisa dibuka. Pilih JPG, PNG, atau WebP.");
    } finally {
      URL.revokeObjectURL(url);
    }
  });

  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener("click", () => selectTab(tab));
    tab.addEventListener("keydown", (event) => {
      const targets: Record<string, number | undefined> = {
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
        ArrowRight: (index + 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      };
      const next = targets[event.key];
      if (next === undefined) return;
      event.preventDefault();
      selectTab(tabs[next]);
      tabs[next].focus();
    });
  }
  cropControl?.addEventListener("change", () => {
    if (!photo) return;
    const crop = cropControl.value as Crop;
    const bounds = photoBounds(photo, settings.turn);
    settings = { ...settings, crop, selection: changeRatio(settings.selection, bounds, ratios[crop]) };
    refresh();
  });
  dialog.querySelector("[data-photo-rotate]")?.addEventListener("click", () => {
    if (!photo) return;
    const turn = (settings.turn + 90) % 360;
    const bounds = photoBounds(photo, turn);
    const { x, y, width, height } = settings.selection;
    const rotated = { x: bounds.width - y - height, y: x, width: height, height: width };
    settings = { ...settings, turn, selection: changeRatio(rotated, bounds, ratios[settings.crop]) };
    refresh();
  });
  for (const button of steppers) {
    button.addEventListener("click", () => {
      const name = button.dataset.photoAdjust as Adjustment;
      const { min, max, step } = adjustments[name];
      settings[name] = clamp(settings[name] + step * Number(button.dataset.delta), min, max);
      refresh();
    });
  }
  const updateSelection = (button: HTMLButtonElement, rect: PhotoRect, pixels: Point) => {
    if (!photo) return;
    const bounds = photoBounds(photo, settings.turn);
    const view = canvas.getBoundingClientRect();
    if (!view.width || !view.height) return;
    const delta = { x: pixels.x * bounds.width / view.width, y: pixels.y * bounds.height / view.height };
    const handle = { x: Number(button.dataset.cropX), y: Number(button.dataset.cropY) };
    settings = { ...settings, selection: resizeCrop(rect, bounds, handle, delta, ratios[settings.crop]) };
    showCrop(bounds);
  };

  for (const button of handles) {
    button.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || !event.isPrimary || drag) return;
      drag = { pointer: event.pointerId, rect: settings.selection, start: { x: event.clientX, y: event.clientY } };
      button.setPointerCapture(event.pointerId);
    });
    button.addEventListener("pointermove", (event) => {
      if (drag?.pointer !== event.pointerId) return;
      updateSelection(button, drag.rect, { x: event.clientX - drag.start.x, y: event.clientY - drag.start.y });
    });
    button.addEventListener("lostpointercapture", (event) => {
      if (drag?.pointer === event.pointerId) drag = undefined;
    });
    button.addEventListener("keydown", (event) => {
      const offset = arrowOffsets[event.key];
      if (!offset || drag) return;
      event.preventDefault();
      const step = event.shiftKey ? 12 : 2;
      updateSelection(button, settings.selection, { x: offset.x * step, y: offset.y * step });
    });
  }
  for (const button of filters) {
    button.addEventListener("click", () => {
      settings.preset = button.dataset.photoFilter as Preset;
      refresh();
    });
  }

  openButton.addEventListener("click", open);
  dialog.querySelector("[data-photo-reset]")?.addEventListener("click", () => {
    if (!photo) return;
    settings = defaultSettings(photo);
    showError(editorError);
    refresh();
  });
  dialog.querySelector("[data-photo-cancel]")?.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    drag = undefined;
    openButton.focus({ preventScroll: true });
  });
  input.form.addEventListener("formdata", (event) => {
    if (edited) event.formData.set(input.name, edited);
  });

  apply.addEventListener("click", async () => {
    if (!photo || !input.files?.[0]) return;
    const current = revision;
    const session = opening;
    const snapshot = { ...settings };
    const original = input.files[0];
    apply.disabled = true;
    showError(editorError);
    try {
      const output = document.createElement("canvas");
      const limit = defaultCrop === "square" ? 640 : 1440;
      const { width, height } = canvasSize(snapshot.selection, limit);
      output.width = width;
      output.height = height;
      draw(output, photo, snapshot, snapshot.selection, true);
      const blob = await new Promise<Blob | null>(resolve => output.toBlob(resolve, "image/webp", 0.8));
      if (!blob || blob.size > maxPhotoBytes) throw new Error();
      if (revision !== current || opening !== session || !dialog.open) return;
      edited = new File([blob], original.name.replace(/\.[^.]+$/, "") + "-edit.webp", { type: "image/webp" });
      saved = snapshot;
      input.dispatchEvent(new CustomEvent("photo-edited", { detail: edited }));
      dialog.close();
    } catch {
      if (opening === session && dialog.open) showError(editorError, "Foto belum bisa disimpan. Coba lagi.");
    } finally {
      apply.disabled = false;
    }
  });
}
