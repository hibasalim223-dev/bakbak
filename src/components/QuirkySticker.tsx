import React from 'react';

export type StickerTone = 'coral' | 'sunny' | 'mint' | 'violet' | 'sky' | 'pink' | 'ink' | 'lime';

interface QuirkyStickerProps {
  label: string;
  tone?: StickerTone;
  rotate?: number;
  emoji?: string;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

/* Bold editorial sticker tags in coral, bubblegum pink, electric lime, peach & espresso */
const TONE_CLASSES: Record<StickerTone, string> = {
  coral: 'bg-[#F15E48] text-[#FFF5F0] border-[#1E110E]',
  sunny: 'bg-[#FFE2DD] text-[#1E110E] border-[#1E110E]',
  mint: 'bg-[#9CFF57] text-[#1E110E] border-[#1E110E]',
  lime: 'bg-[#9CFF57] text-[#1E110E] border-[#1E110E]',
  violet: 'bg-[#FFE0EF] text-[#1E110E] border-[#1E110E]',
  sky: 'bg-[#FFF5F0] text-[#1E110E] border-[#1E110E]',
  pink: 'bg-[#FFA4D3] text-[#1E110E] border-[#1E110E]',
  ink: 'bg-[#1E110E] text-[#FFF5F0] border-[#1E110E]',
};

export const QuirkySticker: React.FC<QuirkyStickerProps> = ({
  label,
  tone = 'lime',
  emoji,
  size = 'sm',
  className = '',
}) => {
  const pad =
    size === 'xs'
      ? 'px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider'
      : size === 'md'
      ? 'px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider'
      : 'px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider';

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border-[1.5px] select-none whitespace-nowrap shrink-0 font-display ${TONE_CLASSES[tone]} ${pad} ${className}`}
    >
      {emoji && <span aria-hidden="true" className="leading-none text-[11px]">{emoji}</span>}
      <span>{label}</span>
    </span>
  );
};

export const StarburstDoodle: React.FC<{ className?: string; color?: string }> = ({
  className = 'w-4 h-4',
  color = '#1E110E',
}) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      d="M12 1l2.8 7.2L22 11l-7.2 2.8L12 21l-2.8-7.2L2 11l7.2-2.8L12 1z"
      fill={color}
    />
  </svg>
);

export const LightningDoodle: React.FC<{ className?: string; color?: string }> = ({
  className = 'w-4 h-4',
  color = '#F15E48',
}) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path d="M13 2L4 14h7l-1 8 10-12h-7l0-8z" fill={color} />
  </svg>
);
