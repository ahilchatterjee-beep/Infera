import { cn } from '../../utils/cn';

/**
 * Pure architectural orbital cockpit frame overlay (pointer-events-none).
 * Draws brushed-titanium ceiling arches, side structural pillars, glowing
 * ice-cyan LED strips, and subtle corner HUD reticles around the viewport.
 */
export function CockpitCanopyFrame({ theme }: { theme: 'dark' | 'light' }) {
  const isDark = theme === 'dark';
  if (!isDark) {
    return (
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[1] overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-transparent via-cyan-600/50 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-transparent via-violet-600/35 to-transparent" />
      </div>
    );
  }

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[1] overflow-hidden">
      {/* Curved brushed-obsidian top canopy rib & glowing neon-cyan LED light bars */}
      <svg viewBox="0 0 1600 180" preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-[120px] w-full opacity-95">
        <defs>
          <linearGradient id="canopyMetal" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#050b18" stopOpacity="0.95" />
            <stop offset="65%" stopColor="#0d1b34" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#040812" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="canopyLed" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#38E8FF" stopOpacity="0.1" />
            <stop offset="18%" stopColor="#38E8FF" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#A5F3FC" stopOpacity="1" />
            <stop offset="82%" stopColor="#818CF8" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#C084FC" stopOpacity="0.1" />
          </linearGradient>
          <filter id="ledGlow" x="-10%" y="-80%" width="120%" height="260%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Canopy overhang shadow */}
        <path d="M0,0 L1600,0 L1600,66 Q800,158 0,66 Z" fill="url(#canopyMetal)" />
        {/* Side angled structural struts */}
        <path d="M0,0 L95,0 L40,180 L0,180 Z" fill="#050a16" fillOpacity="0.6" />
        <path d="M1600,0 L1505,0 L1560,180 L1600,180 Z" fill="#050a16" fillOpacity="0.6" />

        {/* Glowing panoramic cyan light tubes */}
        <path
          d="M110,64 Q800,148 1490,64"
          fill="none"
          stroke="url(#canopyLed)"
          strokeWidth="3.2"
          filter="url(#ledGlow)"
        />
        <path
          d="M260,82 Q800,142 1340,82"
          fill="none"
          stroke="#38E8FF"
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />
        {/* Segmented LED ceiling pods */}
        <line x1="210" y1="68" x2="360" y2="85" stroke="#CFFAFE" strokeWidth="5" strokeLinecap="round" filter="url(#ledGlow)" opacity="0.82" />
        <line x1="1240" y1="85" x2="1390" y2="68" stroke="#CFFAFE" strokeWidth="5" strokeLinecap="round" filter="url(#ledGlow)" opacity="0.82" />
      </svg>

      {/* Bottom panoramic metallic deck glow rim */}
      <div
        className="absolute inset-x-0 bottom-0 h-[110px]"
        style={{
          background:
            'radial-gradient(ellipse 68% 90% at 50% 105%, rgba(56,232,255,0.22) 0%, rgba(129,140,248,0.12) 38%, transparent 72%)',
        }}
      />

      {/* Left & Right sweeping pillar edge glow */}
      <div className={cn('absolute inset-y-0 left-0 w-[3px] bg-gradient-to-b from-cyan-300/60 via-cyan-400/20 to-violet-500/50')} />
      <div className={cn('absolute inset-y-0 right-0 w-[3px] bg-gradient-to-b from-violet-400/60 via-cyan-400/20 to-cyan-300/50')} />

      {/* Subtle corner HUD targeting reticles */}
      <div className="absolute left-3 top-[66px] h-5 w-5 border-l-2 border-t-2 border-cyan-300/55" />
      <div className="absolute right-3 top-[66px] h-5 w-5 border-r-2 border-t-2 border-violet-300/55" />
      <div className="absolute left-3 bottom-9 h-5 w-5 border-l-2 border-b-2 border-cyan-300/45" />
      <div className="absolute right-3 bottom-9 h-5 w-5 border-r-2 border-b-2 border-cyan-300/45" />
    </div>
  );
}
