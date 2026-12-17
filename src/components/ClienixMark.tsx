import React from 'react';

interface ClienixMarkProps {
  size?: 'sm' | 'md' | 'lg';
}

export const ClienixMark: React.FC<ClienixMarkProps> = ({ size = 'md' }) => {
  const box =
    size === 'sm'
      ? 'w-9 h-9 rounded-xl'
      : size === 'lg'
      ? 'w-14 h-14 rounded-2xl'
      : 'w-11 h-11 rounded-xl';
  const svgSize = size === 'sm' ? 'w-5 h-5' : size === 'lg' ? 'w-8 h-8' : 'w-6 h-6';

  return (
    <span
      aria-hidden="true"
      className={`${box} inline-flex items-center justify-center shrink-0 bg-gradient-to-br from-[#041024] to-[#0b2247] border border-sky-400/40 shadow-sm`}
    >
      <svg viewBox="0 0 100 100" className={svgSize}>
        <polygon points="50,6 91,29 91,71 50,94 9,71 9,29" fill="#0ea5e9" />
        <polygon points="50,29 69,40 69,60 50,71 31,60 31,40" fill="#041024" />
      </svg>
    </span>
  );
};
