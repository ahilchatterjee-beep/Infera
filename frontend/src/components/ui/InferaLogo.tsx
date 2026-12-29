import { cn } from '../../utils/cn';

interface InferaLogoProps {
  size?: number;
  className?: string;
  glow?: boolean;
}

/**
 * Orbital multi-ring quantum-core emblem matching Infera's spatial cockpit UI.
 * Scales crisply from 18px inline avatars to 64px hero badges.
 */
export function InferaLogo({ size = 32, className, glow = false }: InferaLogoProps) {
  const gradId = `infera-orb-grad-${size}`;
  const coreId = `infera-orb-core-${size}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0', className)}
      style={glow ? { filter: 'drop-shadow(0 0 12px rgba(56,232,255,0.52))' } : undefined}
    >
      <defs>
        <linearGradient id={gradId} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38E8FF" />
          <stop offset="50%" stopColor="#818CF8" />
          <stop offset="100%" stopColor="#C084FC" />
        </linearGradient>
        <radialGradient id={coreId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
          <stop offset="35%" stopColor="#38E8FF" stopOpacity="0.82" />
          <stop offset="75%" stopColor="#A78BFA" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#040812" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Outer orbital halo */}
      <circle cx="32" cy="32" r="26" stroke={`url(#${gradId})`} strokeWidth="1.2" strokeOpacity="0.35" strokeDasharray="4 4" />

      {/* Three intersecting gyroscope rings */}
      <ellipse cx="32" cy="32" rx="25" ry="10.5" transform="rotate(-32 32 32)" stroke={`url(#${gradId})`} strokeWidth="2.2" />
      <ellipse cx="32" cy="32" rx="25" ry="10.5" transform="rotate(32 32 32)" stroke={`url(#${gradId})`} strokeWidth="2.2" strokeOpacity="0.9" />
      <ellipse cx="32" cy="32" rx="10.5" ry="25" stroke="#38E8FF" strokeWidth="1.6" strokeOpacity="0.72" />

      {/* Orbiting amber & cyan token nodes */}
      <circle cx="53" cy="19" r="2.6" fill="#FBBF24" />
      <circle cx="11" cy="45" r="2.4" fill="#38E8FF" />

      {/* Luminous core singularity */}
      <circle cx="32" cy="32" r="11" fill={`url(#${coreId})`} />
      <circle cx="32" cy="32" r="3.6" fill="#F8FAFC" />
    </svg>
  );
}
