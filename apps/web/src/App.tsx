import { AppShell } from "./components/layout";
import { AuthGate } from "./features/auth/auth-gate";
import { AuthProvider } from "./features/auth/auth-provider";
import { GitHubAppCallback } from "./features/auth/github-app-callback";
import { useEffect } from "react";

function ClickSoundLayer() {
  useEffect(() => {
    let context: AudioContext | null = null;
    const play = () => {
      if (window.localStorage.getItem("gitintent:click-sounds") === "off") return;
      try {
        context ??= new AudioContext();
        if (context.state === "suspended") void context.resume();
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(720, context.currentTime);
        oscillator.frequency.exponentialRampToValueAtTime(520, context.currentTime + 0.035);
        gain.gain.setValueAtTime(0.035, context.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.045);
        oscillator.connect(gain); gain.connect(context.destination);
        oscillator.start(); oscillator.stop(context.currentTime + 0.05);
      } catch { /* Audio is optional; interaction must never depend on it. */ }
    };
    document.addEventListener("click", play, true);
    return () => { document.removeEventListener("click", play, true); void context?.close(); };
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
