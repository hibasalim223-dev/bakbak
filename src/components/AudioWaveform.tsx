import React, { useEffect, useRef } from 'react';

interface AudioWaveformProps {
  active: boolean;
  muted?: boolean;
  levelRef: React.MutableRefObject<number>;
  speaker: 'idle' | 'user' | 'assistant';
  className?: string;
}

export const AudioWaveform: React.FC<AudioWaveformProps> = ({
  active,
  muted = false,
  levelRef,
  speaker,
  className = 'w-full h-16 sm:h-20 block',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const barCount = 36;
    const heights = new Array<number>(barCount).fill(4);
    let phase = 0;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const level = active && !muted ? Math.min(1, Math.max(0.04, levelRef.current)) : 0.02;
      phase += speaker === 'assistant' ? 0.14 : 0.1;

      const gap = 4;
      const totalGap = gap * (barCount - 1);
      const barW = Math.max(2, (w - totalGap) / barCount);
      const midY = h / 2;

      for (let i = 0; i < barCount; i++) {
        const distFromCenter = Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2);
        const envelope = Math.pow(Math.max(0, 1 - distFromCenter * distFromCenter), 0.7);
        const wave = Math.sin(phase + i * 0.42) * 0.45 + 0.55;
        const targetH =
          active && !muted
            ? Math.max(4, envelope * (h * 0.85) * level * (0.4 + 0.8 * wave))
            : 3;

        heights[i] += (targetH - heights[i]) * 0.28;
        const bh = heights[i];
        const x = i * (barW + gap);
        const y = midY - bh / 2;

        if (!active || muted) {
          ctx.fillStyle = '#1E110E33';
        } else if (speaker === 'assistant') {
          const palette = ['#F15E48', '#1E110E', '#FFA4D3', '#9CFF57'];
          ctx.fillStyle = palette[i % palette.length];
        } else if (speaker === 'user') {
          const palette = ['#9CFF57', '#1E110E', '#F15E48', '#FFA4D3'];
          ctx.fillStyle = palette[i % palette.length];
        } else {
          ctx.fillStyle = i % 2 === 0 ? '#F15E48' : '#1E110E';
        }

        const r = Math.min(barW / 2, bh / 2);
        ctx.beginPath();
        ctx.roundRect(x, y, barW, bh, r);
        ctx.fill();
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [active, muted, levelRef, speaker]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      aria-label="Live audio waveform"
    />
  );
};
