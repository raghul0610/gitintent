import { useEffect, useRef } from "react";

type Props = { rayColor1?: string; rayColor2?: string; speed?: number; intensity?: number; density?: number; followMouse?: boolean; className?: string };

export default function SideRays({ rayColor1 = "#ff7417", rayColor2 = "#ffbd78", speed = 1, intensity = 1, density = 12, followMouse = true, className = "" }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const context: CanvasRenderingContext2D = ctx;
    let frame = 0;
    let width = 0;
    let height = 0;
    let pointer = 0;
    let target = 0;
    let visible = true;
    const resize = () => { const rect = canvas.getBoundingClientRect(); const dpr = Math.min(window.devicePixelRatio || 1, 1.5); width = rect.width; height = rect.height; canvas.width = Math.max(1, Math.floor(width * dpr)); canvas.height = Math.max(1, Math.floor(height * dpr)); context.setTransform(dpr, 0, 0, dpr, 0, 0); };
    const move = (event: PointerEvent) => { if (!followMouse) return; const rect = canvas.getBoundingClientRect(); target = Math.max(-.16, Math.min(.16, ((event.clientX - rect.left) / rect.width - .5) * .22)); };
    const observer = new ResizeObserver(resize); observer.observe(canvas); resize();
    const intersection = new IntersectionObserver(entries => { visible = entries.some(entry => entry.isIntersecting); if (visible && !frame) frame = requestAnimationFrame(draw); }); intersection.observe(canvas);
    window.addEventListener("pointermove", move, { passive: true });
    const start = performance.now();
    function draw(now: number) {
      frame = 0; if (!visible || document.visibilityState === "hidden") return;
      pointer += (target - pointer) * .035;
      context.clearRect(0, 0, width, height);
      const originX = width * (1.02 + pointer); const originY = -height * .04;
      const elapsed = (now - start) / 1000 * speed;
      for (let i = 0; i < density; i++) {
        const spread = (i / Math.max(1, density - 1) - .5) * 1.12;
        const sway = Math.sin(elapsed * .45 + i * .7) * .025;
        const angle = Math.PI * (.72 + spread + sway);
        const length = Math.max(width, height) * 1.5;
        const endX = originX + Math.cos(angle) * length;
        const endY = originY + Math.sin(angle) * length;
        const gradient = context.createLinearGradient(originX, originY, endX, endY);
        gradient.addColorStop(0, rayColor1 + "88"); gradient.addColorStop(.32, rayColor2 + "30"); gradient.addColorStop(1, rayColor2 + "00");
        context.beginPath(); context.moveTo(originX, originY); context.lineTo(endX, endY); context.strokeStyle = gradient; context.globalAlpha = intensity * (.16 + .18 * Math.sin(elapsed + i)); context.lineWidth = 12 + (i % 3) * 8; context.stroke();
      }
      context.globalAlpha = 1;
      const glow = context.createRadialGradient(originX, originY, 0, originX, originY, height * .9); glow.addColorStop(0, rayColor1 + "35"); glow.addColorStop(1, rayColor1 + "00"); context.fillStyle = glow; context.fillRect(0, 0, width, height);
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); intersection.disconnect(); window.removeEventListener("pointermove", move); };
  }, [rayColor1, rayColor2, speed, intensity, density, followMouse]);
  return <canvas ref={canvasRef} aria-hidden="true" className={"gitintent-side-rays " + className} />;
}
