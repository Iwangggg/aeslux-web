type AlertTone = "order" | "stock" | "test";

const frequencies: Record<AlertTone, [number, number]> = {
  order: [660, 880],
  stock: [660, 495],
  test: [660, 880],
};

let context: AudioContext | undefined;
let nextToneAt = 0;

export function unlockAlertSound() {
  try {
    context ??= new AudioContext();
    return context.state === "running" ? Promise.resolve() : context.resume().catch(() => {});
  } catch {
    return Promise.resolve();
  }
}

export function playAlertSound(kind: AlertTone) {
  const audio = context;
  if (!audio || audio.state !== "running" || document.hidden) return false;

  const now = audio.currentTime;
  if (now < nextToneAt) return true;
  nextToneAt = now + .8;

  frequencies[kind].forEach((frequency, index) => {
    const start = now + index * .135;
    const end = start + .16;
    const oscillator = audio.createOscillator();
    const volume = audio.createGain();
    oscillator.frequency.value = frequency;
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(.16, start + .018);
    volume.gain.linearRampToValueAtTime(0, end);
    oscillator.connect(volume);
    volume.connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(end);
    oscillator.onended = () => {
      oscillator.disconnect();
      volume.disconnect();
    };
  });
  return true;
}
