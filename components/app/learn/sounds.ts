import { useSyncExternalStore } from "react";

type Name = "hit" | "bite" | "win";
const NOTES: Record<Name, [frequency: number, at: number, length: number][]> = {
  hit: [[620, 0, 0.09], [930, 0.07, 0.14]],
  bite: [[190, 0, 0.16], [130, 0.11, 0.22]],
  win: [[523, 0, 0.14], [659, 0.12, 0.14], [784, 0.24, 0.14], [1047, 0.36, 0.32]],
};
const KEY = "arqau-sound";
let context: AudioContext | null = null;
const listeners = new Set<() => void>();
const isOn = () => { try { return localStorage.getItem(KEY) !== "off"; } catch { return true; } };

/** Short tones made in the browser: no files, no network. Silent when switched off or not supported. */
export function play(name: Name) {
  if (typeof AudioContext === "undefined" || !isOn()) return;
  try {
    context ??= new AudioContext();
    void context.resume();
    for (const [frequency, at, length] of NOTES[name]) {
      const from = context.currentTime + at;
      const tone = context.createOscillator(), volume = context.createGain();
      tone.type = name === "bite" ? "sawtooth" : "triangle";
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(name === "bite" ? 0.05 : 0.11, from);
      volume.gain.exponentialRampToValueAtTime(0.001, from + length);
      tone.connect(volume).connect(context.destination);
      tone.start(from);
      tone.stop(from + length);
    }
  } catch { /* A battle without sound is still a battle. */ }
}

export function useSound() {
  const on = useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, isOn, () => true);
  return [on, () => {
    try { localStorage.setItem(KEY, on ? "off" : "on"); } catch { /* Stays as it is. */ }
    listeners.forEach((listener) => listener());
  }] as const;
}
