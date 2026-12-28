import { cn } from '../../utils/cn';

interface InferaLogoProps {
  size?: number;
  className?: string;
  glow?: boolean;
}

/**
 * Geometric faceted hexagonal crystal / inference-node emblem inspired by
 * stacked Transformer layers and token flow convergence.
 */
export function InferaLogo({ size = 32, className, glow = false }: InferaLogoProps) {
  const gradId = `infera-grad-${size}`;
  const coreId = `infera-core-${size}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0', className)}
      style={glow ? { filter: 'drop-shadow(0 0 12px rgba(129,140,248,0.45))' } : undefined}
    >
      <defs>
        <linearGradient id={gradId} x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2DD4BF" />
          <stop offset="48%" stopColor="#818CF8" />
          <stop offset="100%" stopColor="#C084FC" />
        </linearGradient>
        <radialGradient id={coreId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#2DD4BF" stopOpacity="0.9" />
          <stop offset="60%" stopColor="#818CF8" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#818CF8" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Outer hexagon shell */}
      <polygon
        points="32,5 55,18.5 55,45.5 32,59 9,45.5 9,18.5"
        stroke={`url(#${gradId})`}
        strokeWidth="2.4"
        fill="rgba(129, 140, 248, 0.08)"
      />

      {/* Rotated inner lattice hexagon */}
      <polygon
        points="32,12 49,22 49,42 32,52 15,42 15,22"
        stroke={`url(#${gradId})`}
        strokeWidth="1.5"
        strokeOpacity="0.78"
        fill={`url(#${coreId})`}
      />

      {/* Faceted neural convergence struts */}
      <path
        d="M32 5 L32 21 M55 18.5 L42 26.5 M55 45.5 L42 37.5 M32 59 L32 43 M9 45.5 L22 37.5 M9 18.5 L22 26.5"
        stroke={`url(#${gradId})`}
        strokeWidth="1.3"
        strokeOpacity="0.65"
        strokeLinecap="round"
      />

      {/* Inner core hexagon */}
      <polygon
        points="32,21 42,26.5 42,37.5 32,43 22,37.5 22,26.5"
        stroke="#A5B4FC"
        strokeWidth="1.6"
        fill="rgba(11, 13, 16, 0.35)"
      />

      {/* Central token node */}
      <circle cx="32" cy="32" r="4.2" fill="#2DD4BF" />
      <circle cx="32" cy="32" r="1.8" fill="#F3F4F6" />
    </svg>
  );
}
