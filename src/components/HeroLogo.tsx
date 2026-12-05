import { useEffect, useState, type CSSProperties } from 'react';
import logoImg from '../assets/logo.png';
import './HeroLogo.css';

const SPARKS: Array<{ left: string; top: string; delay: string; dx: string }> = [
  { left: '46%', top: '42%', delay: '0s', dx: '8px' },
  { left: '58%', top: '30%', delay: '0.7s', dx: '14px' },
  { left: '70%', top: '24%', delay: '1.4s', dx: '10px' },
  { left: '82%', top: '16%', delay: '2.1s', dx: '18px' },
  { left: '30%', top: '60%', delay: '0.4s', dx: '-8px' },
  { left: '22%', top: '48%', delay: '1.8s', dx: '-12px' },
  { left: '52%', top: '64%', delay: '2.6s', dx: '12px' },
  { left: '90%', top: '34%', delay: '1.1s', dx: '16px' },
  { left: '64%', top: '70%', delay: '2.9s', dx: '-6px' },
  { left: '14%', top: '36%', delay: '0.9s', dx: '-10px' },
];

export function HeroLogo() {
  const [paused, setPaused] = useState(
    () => typeof document !== 'undefined' && document.visibilityState === 'hidden',
  );
  const isWeakDevice =
    typeof navigator !== 'undefined' &&
    ((navigator.hardwareConcurrency != null && navigator.hardwareConcurrency <= 4) ||
      ((navigator as { deviceMemory?: number }).deviceMemory != null &&
        (navigator as { deviceMemory?: number }).deviceMemory! <= 2));
  const sparks = isWeakDevice ? SPARKS.slice(0, 4) : SPARKS;

  useEffect(() => {
    const onVisibility = () => {
      setPaused(document.visibilityState === 'hidden');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  return (
    <div
      className={`hero-logo-wrap${paused ? ' hero-logo-paused' : ''}${
        isWeakDevice ? ' hero-logo-lite' : ''
      }`}
    >
      <div className="hero-logo-stage">
        <div className="hero-logo-inner">
          <img src={logoImg} alt="Cornish Store" />
          <div className="hero-logo-eye" />
          <div className="hero-logo-beam glow" />
          <div className="hero-logo-beam sweep" />
          {sparks.map((s, idx) => (
            <span
              key={idx}
              className="hero-logo-spark"
              style={
                {
                  left: s.left,
                  top: s.top,
                  animationDelay: s.delay,
                  '--dx': s.dx,
                } as CSSProperties
              }
            />
          ))}
        </div>
      </div>
      <div className="hero-logo-sub">YU-GI-OH! OTS</div>
    </div>
  );
}
