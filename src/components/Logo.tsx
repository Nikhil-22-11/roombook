import { Calendar } from 'lucide-react';

interface LogoProps {
  size?: 'sm' | 'md';
}

export function Logo({ size = 'md' }: LogoProps) {
  const boxClass = size === 'sm' ? 'h-8 w-8' : 'h-9 w-9';
  const iconClass = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';
  const textClass = size === 'sm' ? 'text-base' : 'text-lg';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`${boxClass} rounded-lg bg-[#4F46E5] text-white flex items-center justify-center shrink-0`}
      >
        <Calendar className={iconClass} strokeWidth={2} aria-hidden="true" />
      </div>
      <span className={`${textClass} font-semibold tracking-tight text-slate-900`}>
        RoomBook
      </span>
    </div>
  );
}
