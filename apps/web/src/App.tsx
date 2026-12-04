import { AppShell } from "./components/layout";
import { AuthGate } from "./features/auth/auth-gate";
import { AuthProvider } from "./features/auth/auth-provider";
import { GitHubAppCallback } from "./features/auth/github-app-callback";
import { useEffect } from "react";

type SoundKind = "tap" | "confirm" | "back";

function ClickSoundLayer() {
  useEffect(() => {
    let context: AudioContext | null = null;
    let disposed = false;

    const getContext = () => {
      if (!context) {
        const AudioContextConstructor = window.AudioContext;
        if (!AudioContextConstructor) return null;
        context = new AudioContextConstructor();
      }
      return context;
    };

    const playTone = (
      audio: AudioContext,
      frequency: number,
      startAt: number,
      duration: number,
      volume: number,
      type: OscillatorType = "triangle",
    ) => {
      const oscillator = audio.createOscillator();
      const envelope = audio.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, startAt);
      envelope.gain.setValueAtTime(0.0001, startAt);
      envelope.gain.exponentialRampToValueAtTime(volume, startAt + 0.008);
      envelope.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
      oscillator.connect(envelope);
      envelope.connect(audio.destination);
      oscillator.start(startAt);
      oscillator.stop(startAt + duration + 0.01);
    };

    const play = async (kind: SoundKind = "tap", force = false) => {
      if (!force && window.localStorage.getItem("gitintent:click-sounds") === "off") return;
      try {
        const audio = getContext();
        if (!audio || disposed) return;
        if (audio.state !== "running") await audio.resume();
        if (disposed || audio.state !== "running") return;

        const now = audio.currentTime + 0.005;
        // Short, layered arcade-style UI cues; intentionally quiet and non-blocking.
        if (kind === "confirm") {
          playTone(audio, 523.25, now, 0.09, 0.045);
          playTone(audio, 659.25, now + 0.065, 0.10, 0.04);
          playTone(audio, 783.99, now + 0.13, 0.14, 0.035);
        } else if (kind === "back") {
          playTone(audio, 440, now, 0.07, 0.035);
          playTone(audio, 329.63, now + 0.055, 0.09, 0.03);
        } else {
          playTone(audio, 587.33, now, 0.055, 0.035);
          playTone(audio, 880, now + 0.035, 0.065, 0.025);
        }
      } catch {
        // Audio is an enhancement only; it must never interrupt an interaction.
      }
    };

    const unlock = () => {
      if (window.localStorage.getItem("gitintent:click-sounds") === "off") return;
      const audio = getContext();
      if (audio?.state === "suspended") void audio.resume().catch(() => undefined);
    };

    const handleClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const control = target.closest<HTMLElement>(
        'button, a[href], [role="button"], [data-sound]',
      );
      if (!control || control.hasAttribute("disabled") || control.getAttribute("aria-disabled") === "true") return;

      const label = `${control.getAttribute("aria-label") ?? ""} ${control.textContent ?? ""}`.toLowerCase();
      const kind: SoundKind =
        /approve|save|connect|continue|create|confirm|apply|merge|submit|install/.test(label)
          ? "confirm"
          : /back|close|cancel|decline|disconnect|delete|sign out|remove/.test(label)
            ? "back"
            : "tap";
      void play(kind);
    };

    const handlePreview = () => void play("confirm", true);

    document.addEventListener("pointerdown", unlock, true);
    document.addEventListener("keydown", unlock, true);
    document.addEventListener("click", handleClick, true);
    document.addEventListener("gitintent:preview-sound", handlePreview);
    return () => {
      disposed = true;
      document.removeEventListener("pointerdown", unlock, true);
      document.removeEventListener("keydown", unlock, true);
      document.removeEventListener("click", handleClick, true);
      document.removeEventListener("gitintent:preview-sound", handlePreview);
      if (context && context.state !== "closed") void context.close();
    };
  }, []);

  return null;
}

export default function App() {
  return (
    <AuthProvider>
      <AuthGate>
        <ClickSoundLayer />
        <GitHubAppCallback />
        <AppShell />
      </AuthGate>
    </AuthProvider>
  );
}
