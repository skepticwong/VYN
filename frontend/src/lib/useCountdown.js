import { useEffect, useState } from 'react';

export default function useCountdown(target) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!target) return undefined;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [target]);
  if (!target) return null;
  const s = Math.max(0, Math.floor((target - Date.now()) / 1000));
  return { done: s === 0, d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

export const fmtCountdown = (c) => (c ? `${c.d}d ${c.h}h ${c.m}m ${String(c.s).padStart(2, '0')}s` : '');
