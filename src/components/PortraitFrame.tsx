import { useEffect, useState } from 'react';
import { getPortraitSrc } from '../lib/dndCalc';

interface PortraitFrameProps {
  portraitKey: string;
  customSrc?: string;
  name: string;
  className?: string;
  fallbackLabel?: string;
}

export function PortraitFrame({ portraitKey, customSrc, name, className = '', fallbackLabel }: PortraitFrameProps) {
  const [failed, setFailed] = useState(false);
  const src = getPortraitSrc(portraitKey, customSrc);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const initials = (name || 'Г')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  if (!src || failed) {
    return (
      <div
        className={`bg-gradient-to-br from-[#2B2723] via-[#3A302B] to-[#4A2527] text-[#F4EFE6] flex flex-col items-center justify-center select-none ${className}`}
        aria-label={name}
      >
        <span className="font-serif text-4xl font-bold tracking-wider">{initials || 'Г'}</span>
        {fallbackLabel && (
          <span className="mt-1.5 text-xs text-[#D6CEC2] tracking-wide">{fallbackLabel}</span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`Портрет: ${name}`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover object-top ${className}`}
    />
  );
}
