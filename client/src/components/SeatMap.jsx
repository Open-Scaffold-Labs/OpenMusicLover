import React, { useState } from 'react';

/**
 * SVG Seat Map component
 * Renders a visual seat map based on venue type and section data.
 * Sections are interactive — clicking highlights them and fires onSelectSection.
 */

// ── Arena layout (e.g., Chase Center, MSG) ──
function ArenaMap({ sections, selectedSection, onSelectSection, venueName }) {
  // Sort sections by typical arena layout: floor → lower → club/mid → upper → suites
  const typeOrder = { standing: 0, seated: 1, suite: 3 };
  const sorted = [...sections].sort((a, b) => (a.sort_order ?? typeOrder[a.section_type] ?? 2) - (b.sort_order ?? typeOrder[b.section_type] ?? 2));

  return (
    <svg viewBox="0 0 600 400" className="w-full h-auto">
      <defs>
        <filter id="glow">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>

      {/* Background */}
      <rect width="600" height="400" rx="16" fill="#0a0a0f" />

      {/* Stage */}
      <rect x="200" y="30" width="200" height="40" rx="20" fill="#1e293b" stroke="#334155" strokeWidth="1" />
      <text x="300" y="55" textAnchor="middle" fill="#64748b" fontSize="12" fontWeight="600" letterSpacing="3">STAGE</text>

      {/* Floor / GA (innermost) */}
      {sorted[0] && (
        <g className="cursor-pointer" onClick={() => onSelectSection?.(sorted[0])}>
          <rect
            x="175" y="85" width="250" height="80" rx="8"
            fill={selectedSection?.id === sorted[0].id ? sorted[0].color || '#3B82F6' : `${sorted[0].color || '#3B82F6'}30`}
            stroke={sorted[0].color || '#3B82F6'}
            strokeWidth={selectedSection?.id === sorted[0].id ? 2.5 : 1.5}
            opacity={selectedSection && selectedSection.id !== sorted[0].id ? 0.4 : 1}
            filter={selectedSection?.id === sorted[0].id ? 'url(#glow)' : undefined}
          />
          <text x="300" y="120" textAnchor="middle" fill="white" fontSize="11" fontWeight="600">{sorted[0].name}</text>
          <text x="300" y="138" textAnchor="middle" fill="#94a3b8" fontSize="9">
            {sorted[0].capacity?.toLocaleString()} {sorted[0].section_type === 'standing' ? 'standing' : 'seats'}
          </text>
        </g>
      )}

      {/* Lower Bowl (left arc) */}
      {sorted[1] && (
        <g className="cursor-pointer" onClick={() => onSelectSection?.(sorted[1])}>
          <path
            d="M 90 90 Q 90 200, 175 260 L 175 85 Q 90 85, 90 90 Z"
            fill={selectedSection?.id === sorted[1].id ? sorted[1].color || '#F59E0B' : `${sorted[1].color || '#F59E0B'}25`}
            stroke={sorted[1].color || '#F59E0B'}
            strokeWidth={selectedSection?.id === sorted[1].id ? 2.5 : 1}
            opacity={selectedSection && selectedSection.id !== sorted[1].id ? 0.4 : 1}
            filter={selectedSection?.id === sorted[1].id ? 'url(#glow)' : undefined}
          />
          {/* Lower Bowl (right arc) */}
          <path
            d="M 510 90 Q 510 200, 425 260 L 425 85 Q 510 85, 510 90 Z"
            fill={selectedSection?.id === sorted[1].id ? sorted[1].color || '#F59E0B' : `${sorted[1].color || '#F59E0B'}25`}
            stroke={sorted[1].color || '#F59E0B'}
            strokeWidth={selectedSection?.id === sorted[1].id ? 2.5 : 1}
            opacity={selectedSection && selectedSection.id !== sorted[1].id ? 0.4 : 1}
          />
          {/* Lower Bowl bottom */}
          <rect
            x="175" y="170" width="250" height="50" rx="4"
            fill={selectedSection?.id === sorted[1].id ? sorted[1].color || '#F59E0B' : `${sorted[1].color || '#F59E0B'}25`}
            stroke={sorted[1].color || '#F59E0B'}
            strokeWidth={selectedSection?.id === sorted[1].id ? 2.5 : 1}
            opacity={selectedSection && selectedSection.id !== sorted[1].id ? 0.4 : 1}
          />
          <text x="300" y="200" textAnchor="middle" fill="white" fontSize="10" fontWeight="600">{sorted[1].name}</text>
          <text x="300" y="213" textAnchor="middle" fill="#94a3b8" fontSize="8">{sorted[1].capacity?.toLocaleString()}</text>
        </g>
      )}

      {/* Mid-level / Club (wider arc) */}
      {sorted[2] && (
        <g className="cursor-pointer" onClick={() => onSelectSection?.(sorted[2])}>
          <path
            d="M 55 85 Q 55 225, 160 290 L 175 260 Q 90 200, 90 90 L 90 85 Z"
            fill={selectedSection?.id === sorted[2].id ? sorted[2].color || '#8B5CF6' : `${sorted[2].color || '#8B5CF6'}20`}
            stroke={sorted[2].color || '#8B5CF6'}
            strokeWidth={selectedSection?.id === sorted[2].id ? 2.5 : 1}
            opacity={selectedSection && selectedSection.id !== sorted[2].id ? 0.4 : 1}
            filter={selectedSection?.id === sorted[2].id ? 'url(#glow)' : undefined}
          />
          <path
            d="M 545 85 Q 545 225, 440 290 L 425 260 Q 510 200, 510 90 L 510 85 Z"
            fill={selectedSection?.id === sorted[2].id ? sorted[2].color || '#8B5CF6' : `${sorted[2].color || '#8B5CF6'}20`}
            stroke={sorted[2].color || '#8B5CF6'}
            strokeWidth={selectedSection?.id === sorted[2].id ? 2.5 : 1}
            opacity={selectedSection && selectedSection.id !== sorted[2].id ? 0.4 : 1}
          />
          <rect
            x="160" y="225" width="280" height="40" rx="4"
            fill={selectedSection?.id === sorted[2].id ? sorted[2].color || '#8B5CF6' : `${sorted[2].color || '#8B5CF6'}20`}
            stroke={sorted[2].color || '#8B5CF6'}
            strokeWidth={selectedSection?.id === sorted[2].id ? 2.5 : 1}
            opacity={selectedSection && selectedSection.id !== sorted[2].id ? 0.4 : 1}
          />
          <text x="300" y="250" textAnchor="middle" fill="white" fontSize="10" fontWeight="600">{sorted[2].name}</text>
        </g>
      )}

      {/* Upper Bowl (outermost) */}
      {sorted[3] && (
        <g className="cursor-pointer" onClick={() => onSelectSection?.(sorted[3])}>
          <path
            d="M 25 80 Q 25 255, 145 320 L 160 290 Q 55 225, 55 85 L 55 80 Z"
            fill={selectedSection?.id === sorted[3].id ? sorted[3].color || '#3B82F6' : `${sorted[3].color || '#3B82F6'}15`}
            stroke={sorted[3].color || '#3B82F6'}
            strokeWidth={selectedSection?.id === sorted[3].id ? 2.5 : 1}
            opacity={selectedSection && selectedSection.id !== sorted[3].id ? 0.4 : 1}
            filter={selectedSection?.id === sorted[3].id ? 'url(#glow)' : undefined}
          />
          <path
            d="M 575 80 Q 575 255, 455 320 L 440 290 Q 545 225, 545 85 L 545 80 Z"
            fill={selectedSection?.id === sorted[3].id ? sorted[3].color || '#3B82F6' : `${sorted[3].color || '#3B82F6'}15`}
            stroke={sorted[3].color || '#3B82F6'}
            strokeWidth={selectedSection?.id === sorted[3].id ? 2.5 : 1}
            opacity={selectedSection && selectedSection.id !== sorted[3].id ? 0.4 : 1}
          />
          <rect
            x="145" y="270" width="310" height="35" rx="4"
            fill={selectedSection?.id === sorted[3].id ? sorted[3].color || '#3B82F6' : `${sorted[3].color || '#3B82F6'}15`}
            stroke={sorted[3].color || '#3B82F6'}
            strokeWidth={selectedSection?.id === sorted[3].id ? 2.5 : 1}
            opacity={selectedSection && selectedSection.id !== sorted[3].id ? 0.4 : 1}
          />
          <text x="300" y="292" textAnchor="middle" fill="white" fontSize="10" fontWeight="600">{sorted[3].name}</text>
        </g>
      )}

      {/* Suites (top corners) */}
      {sorted[4] && (
        <g className="cursor-pointer" onClick={() => onSelectSection?.(sorted[4])}>
          <rect
            x="25" y="330" width="110" height="35" rx="6"
            fill={selectedSection?.id === sorted[4].id ? sorted[4].color || '#10B981' : `${sorted[4].color || '#10B981'}20`}
            stroke={sorted[4].color || '#10B981'}
            strokeWidth={selectedSection?.id === sorted[4].id ? 2.5 : 1}
            opacity={selectedSection && selectedSection.id !== sorted[4].id ? 0.4 : 1}
            filter={selectedSection?.id === sorted[4].id ? 'url(#glow)' : undefined}
          />
          <text x="80" y="352" textAnchor="middle" fill="white" fontSize="9" fontWeight="600">{sorted[4].name}</text>
          <rect
            x="465" y="330" width="110" height="35" rx="6"
            fill={selectedSection?.id === sorted[4].id ? sorted[4].color || '#10B981' : `${sorted[4].color || '#10B981'}20`}
            stroke={sorted[4].color || '#10B981'}
            strokeWidth={selectedSection?.id === sorted[4].id ? 2.5 : 1}
            opacity={selectedSection && selectedSection.id !== sorted[4].id ? 0.4 : 1}
          />
          <text x="520" y="352" textAnchor="middle" fill="white" fontSize="9" fontWeight="600">{sorted[4].name}</text>
        </g>
      )}

      {/* Venue name */}
      <text x="300" y="388" textAnchor="middle" fill="#475569" fontSize="10">{venueName}</text>
    </svg>
  );
}

// ── Club layout (e.g., Brooklyn Steel, Bowery Ballroom, Fillmore) ──
function ClubMap({ sections, selectedSection, onSelectSection, venueName }) {
  const sorted = [...sections].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

  return (
    <svg viewBox="0 0 500 320" className="w-full h-auto">
      <defs>
        <filter id="glow-club">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>

      {/* Background */}
      <rect width="500" height="320" rx="16" fill="#0a0a0f" />

      {/* Stage */}
      <rect x="100" y="20" width="300" height="35" rx="17" fill="#1e293b" stroke="#334155" strokeWidth="1" />
      <text x="250" y="42" textAnchor="middle" fill="#64748b" fontSize="11" fontWeight="600" letterSpacing="3">STAGE</text>

      {/* Sound booth indicator */}
      <rect x="215" y="280" width="70" height="20" rx="4" fill="#1e293b" stroke="#334155" strokeWidth="0.5" />
      <text x="250" y="294" textAnchor="middle" fill="#475569" fontSize="8">SOUND</text>

      {/* Main Floor / GA */}
      {sorted[0] && (
        <g className="cursor-pointer" onClick={() => onSelectSection?.(sorted[0])}>
          <rect
            x="50" y="70" width="400" height="160" rx="10"
            fill={selectedSection?.id === sorted[0].id ? sorted[0].color || '#3B82F6' : `${sorted[0].color || '#3B82F6'}20`}
            stroke={sorted[0].color || '#3B82F6'}
            strokeWidth={selectedSection?.id === sorted[0].id ? 2.5 : 1.5}
            opacity={selectedSection && selectedSection.id !== sorted[0].id ? 0.4 : 1}
            filter={selectedSection?.id === sorted[0].id ? 'url(#glow-club)' : undefined}
          />
          {/* Draw crowd dots to suggest standing room */}
          {Array.from({ length: 40 }).map((_, i) => (
            <circle
              key={i}
              cx={80 + (i % 10) * 38}
              cy={105 + Math.floor(i / 10) * 32}
              r="3"
              fill={`${sorted[0].color || '#3B82F6'}40`}
            />
          ))}
          <text x="250" y="145" textAnchor="middle" fill="white" fontSize="13" fontWeight="700">{sorted[0].name}</text>
          <text x="250" y="163" textAnchor="middle" fill="#94a3b8" fontSize="10">
            {sorted[0].capacity?.toLocaleString()} {sorted[0].section_type === 'standing' ? 'standing' : 'seats'}
          </text>
        </g>
      )}

      {/* Balcony / Mezzanine / VIP (upper section) */}
      {sorted[1] && (
        <g className="cursor-pointer" onClick={() => onSelectSection?.(sorted[1])}>
          <rect
            x="50" y="245" width="400" height="40" rx="8"
            fill={selectedSection?.id === sorted[1].id ? sorted[1].color || '#F59E0B' : `${sorted[1].color || '#F59E0B'}20`}
            stroke={sorted[1].color || '#F59E0B'}
            strokeWidth={selectedSection?.id === sorted[1].id ? 2.5 : 1.5}
            opacity={selectedSection && selectedSection.id !== sorted[1].id ? 0.4 : 1}
            filter={selectedSection?.id === sorted[1].id ? 'url(#glow-club)' : undefined}
          />
          {/* Railing line */}
          <line x1="60" y1="245" x2="440" y2="245" stroke={sorted[1].color || '#F59E0B'} strokeWidth="0.5" opacity="0.5" />
          <text x="250" y="269" textAnchor="middle" fill="white" fontSize="11" fontWeight="600">{sorted[1].name}</text>
          <text x="440" y="269" textAnchor="end" fill="#94a3b8" fontSize="9">{sorted[1].capacity?.toLocaleString()}</text>
        </g>
      )}

      {/* Third section if exists (e.g., Terminal 5 VIP Mezzanine) */}
      {sorted[2] && (
        <g className="cursor-pointer" onClick={() => onSelectSection?.(sorted[2])}>
          <rect
            x="350" y="70" width="100" height="160" rx="8"
            fill={selectedSection?.id === sorted[2].id ? sorted[2].color || '#8B5CF6' : `${sorted[2].color || '#8B5CF6'}20`}
            stroke={sorted[2].color || '#8B5CF6'}
            strokeWidth={selectedSection?.id === sorted[2].id ? 2.5 : 1.5}
            opacity={selectedSection && selectedSection.id !== sorted[2].id ? 0.4 : 1}
            filter={selectedSection?.id === sorted[2].id ? 'url(#glow-club)' : undefined}
          />
          <text x="400" y="148" textAnchor="middle" fill="white" fontSize="10" fontWeight="600" transform="rotate(-90 400 148)">
            {sorted[2].name}
          </text>
        </g>
      )}

      {/* Venue name */}
      <text x="250" y="312" textAnchor="middle" fill="#475569" fontSize="9">{venueName}</text>
    </svg>
  );
}

// ── Amphitheatre layout (e.g., Red Rocks, The Greek) ──
function AmphitheatreMap({ sections, selectedSection, onSelectSection, venueName }) {
  const sorted = [...sections].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

  return (
    <svg viewBox="0 0 600 380" className="w-full h-auto">
      <defs>
        <filter id="glow-amp">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        {/* Stars for outdoor feel */}
        <pattern id="stars" width="60" height="60" patternUnits="userSpaceOnUse">
          <circle cx="10" cy="15" r="0.7" fill="#475569" opacity="0.5" />
          <circle cx="45" cy="8" r="0.5" fill="#475569" opacity="0.4" />
          <circle cx="30" cy="40" r="0.6" fill="#475569" opacity="0.3" />
          <circle cx="55" cy="50" r="0.5" fill="#475569" opacity="0.4" />
        </pattern>
      </defs>

      {/* Background with stars */}
      <rect width="600" height="380" rx="16" fill="#06060c" />
      <rect width="600" height="380" rx="16" fill="url(#stars)" />

      {/* Mountain / rock silhouettes for outdoor feel */}
      <path d="M 0 380 L 0 200 Q 30 180, 60 220 Q 80 180, 100 200 L 100 380 Z" fill="#111118" />
      <path d="M 500 380 L 500 180 Q 530 160, 560 190 Q 580 170, 600 200 L 600 380 Z" fill="#111118" />

      {/* Stage */}
      <rect x="175" y="35" width="250" height="40" rx="20" fill="#1e293b" stroke="#334155" strokeWidth="1" />
      <text x="300" y="60" textAnchor="middle" fill="#64748b" fontSize="12" fontWeight="600" letterSpacing="3">STAGE</text>

      {/* Orchestra Pit / Front section */}
      {sorted[0] && (
        <g className="cursor-pointer" onClick={() => onSelectSection?.(sorted[0])}>
          <path
            d={`M 170 90 Q 300 85, 430 90 L 440 170 Q 300 180, 160 170 Z`}
            fill={selectedSection?.id === sorted[0].id ? sorted[0].color || '#EF4444' : `${sorted[0].color || '#EF4444'}25`}
            stroke={sorted[0].color || '#EF4444'}
            strokeWidth={selectedSection?.id === sorted[0].id ? 2.5 : 1.5}
            opacity={selectedSection && selectedSection.id !== sorted[0].id ? 0.4 : 1}
            filter={selectedSection?.id === sorted[0].id ? 'url(#glow-amp)' : undefined}
          />
          <text x="300" y="130" textAnchor="middle" fill="white" fontSize="11" fontWeight="600">{sorted[0].name}</text>
          <text x="300" y="148" textAnchor="middle" fill="#94a3b8" fontSize="9">
            {sorted[0].capacity?.toLocaleString()} {sorted[0].section_type === 'standing' ? 'standing' : 'seats'}
          </text>
        </g>
      )}

      {/* Reserved / Main seating (terraced rows) */}
      {sorted[1] && (
        <g className="cursor-pointer" onClick={() => onSelectSection?.(sorted[1])}>
          {/* Draw terraced rows */}
          {[0, 1, 2, 3, 4, 5].map(row => (
            <path
              key={row}
              d={`M ${145 - row * 8} ${185 + row * 22} Q 300 ${180 + row * 22}, ${455 + row * 8} ${185 + row * 22} L ${455 + row * 8} ${200 + row * 22} Q 300 ${195 + row * 22}, ${145 - row * 8} ${200 + row * 22} Z`}
              fill={selectedSection?.id === sorted[1].id ? sorted[1].color || '#3B82F6' : `${sorted[1].color || '#3B82F6'}${18 + row * 3}`}
              stroke={sorted[1].color || '#3B82F6'}
              strokeWidth={selectedSection?.id === sorted[1].id ? 1.5 : 0.5}
              opacity={selectedSection && selectedSection.id !== sorted[1].id ? 0.4 : 1}
            />
          ))}
          <text x="300" y="245" textAnchor="middle" fill="white" fontSize="11" fontWeight="600">{sorted[1].name}</text>
          <text x="300" y="260" textAnchor="middle" fill="#94a3b8" fontSize="9">{sorted[1].capacity?.toLocaleString()} seats</text>
          {selectedSection?.id === sorted[1].id && (
            <rect x="130" y="182" width="340" height="140" rx="8" fill="none" stroke={sorted[1].color || '#3B82F6'} strokeWidth="2" filter="url(#glow-amp)" />
          )}
        </g>
      )}

      {/* Lawn / Back section */}
      {sorted[2] && (
        <g className="cursor-pointer" onClick={() => onSelectSection?.(sorted[2])}>
          <path
            d={`M 105 330 Q 300 320, 495 330 L 505 365 Q 300 370, 95 365 Z`}
            fill={selectedSection?.id === sorted[2].id ? sorted[2].color || '#10B981' : `${sorted[2].color || '#10B981'}20`}
            stroke={sorted[2].color || '#10B981'}
            strokeWidth={selectedSection?.id === sorted[2].id ? 2.5 : 1.5}
            opacity={selectedSection && selectedSection.id !== sorted[2].id ? 0.4 : 1}
            filter={selectedSection?.id === sorted[2].id ? 'url(#glow-amp)' : undefined}
          />
          {/* Grass texture dots */}
          {Array.from({ length: 15 }).map((_, i) => (
            <circle key={i} cx={140 + i * 24} cy={345 + (i % 3) * 5} r="1.5" fill={`${sorted[2].color || '#10B981'}30`} />
          ))}
          <text x="300" y="350" textAnchor="middle" fill="white" fontSize="11" fontWeight="600">{sorted[2].name}</text>
        </g>
      )}

      {/* Venue name */}
      <text x="300" y="378" textAnchor="middle" fill="#475569" fontSize="9">{venueName}</text>
    </svg>
  );
}

// ── Main SeatMap component ──
export default function SeatMap({ venueType, sections = [], venueName = '', selectedSection, onSelectSection }) {
  const mapProps = { sections, selectedSection, onSelectSection, venueName };

  if (!sections || sections.length === 0) {
    return (
      <div className="bg-black/30 rounded-xl p-8 text-center">
        <p className="text-gray-500 text-sm">No seating map available for this venue.</p>
      </div>
    );
  }

  switch (venueType) {
    case 'arena':
      return <ArenaMap {...mapProps} />;
    case 'amphitheatre':
      return <AmphitheatreMap {...mapProps} />;
    case 'club':
    default:
      return <ClubMap {...mapProps} />;
  }
}
