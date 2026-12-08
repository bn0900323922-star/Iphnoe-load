import React from 'react';
import { DesktopTheme, PhoneAppId } from '../types';

interface AppIconArtProps {
  appId: PhoneAppId;
  theme: DesktopTheme;
  characterAvatar?: string;
  customIcon?: string;
}

const DOT_MATRIX = [
  [0, 1, 1, 0, 1, 1, 0],
  [1, 0, 1, 1, 0, 1, 1],
  [1, 1, 0, 1, 1, 0, 1],
];

/**
 * Monochrome graphic pattern tiles styled after Reference Image 6:
 * dark #18181b / #202024 canvases with crisp white/grey geometric & graphic motifs,
 * plus inverted light editorial tone when user switches to light_cream.
 */
export const HomeAppIconArt: React.FC<AppIconArtProps> = ({ appId, theme, customIcon }) => {
  const isLight = theme === 'light_cream';
  const bg = isLight ? '#F4F4F6' : '#1A1A1D';
  const fg = isLight ? '#232327' : '#F3F3F5';
  const muted = isLight ? '#7B7C84' : '#9698A1';

  if (customIcon) {
    return (
      <div className="relative w-full h-full overflow-hidden">
        <img src={customIcon} alt="" className="w-full h-full object-cover" />
      </div>
    );
  }

  const renderGraphic = () => {
    switch (appId) {
      // 秘密基地: hanging stars on dotted threads (Ref 6 top-left)
      case 'forum':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full">
            <rect width="64" height="64" fill={bg} />
            <g stroke={muted} strokeWidth="1.3" strokeDasharray="1.6 2.2">
              <line x1="14" y1="0" x2="14" y2="29" />
              <line x1="25" y1="0" x2="25" y2="18" />
              <line x1="36" y1="0" x2="36" y2="39" />
              <line x1="49" y1="0" x2="49" y2="25" />
            </g>
            {/* Hanging Stars */}
            <path d="M14 25 l2.2 4.4 4.8.7-3.5 3.4.8 4.8-4.3-2.3-4.3 2.3.8-4.8-3.5-3.4 4.8-.7z" fill={fg} />
            <path d="M25 14 l1.6 3.2 3.5.5-2.5 2.5.6 3.5-3.2-1.7-3.2 1.7.6-3.5-2.5-2.5 3.5-.5z" fill={fg} opacity="0.9" />
            <path d="M36 35 l2.4 4.8 5.2.8-3.8 3.7.9 5.2-4.7-2.5-4.7 2.5.9-5.2-3.8-3.7 5.2-.8z" fill={fg} />
            <path d="M49 20 l1.9 3.8 4.2.6-3 3 .7 4.2-3.8-2-3.8 2 .7-4.2-3-3 4.2-.6z" fill={fg} opacity="0.95" />
            <line x1="8" y1="56" x2="56" y2="56" stroke={muted} strokeWidth="1.2" strokeDasharray="2.5 2" opacity="0.7" />
          </svg>
        );

      // 钱包: crisp horizontal monochrome stripes (Ref 6 top-right)
      case 'wallet':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full">
            <rect width="64" height="64" fill={bg} />
            {[16, 23, 30, 37, 44, 51].map((y, idx) => (
              <rect
                key={y}
                x="0"
                y={y}
                width="64"
                height="3.6"
                fill={fg}
                opacity={idx === 0 || idx === 5 ? 0.85 : 0.96}
              />
            ))}
          </svg>
        );

      // 微信: concentric dotted ripple rings (Ref 6 row 2 left)
      case 'chat':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full">
            <rect width="64" height="64" fill={bg} />
            {[8, 13, 18, 23, 28].map((r, ringIdx) => {
              const count = 10 + ringIdx * 6;
              return Array.from({ length: count }).map((_, i) => {
                const a = (i / count) * Math.PI * 2;
                return (
                  <circle
                    key={`${r}-${i}`}
                    cx={32 + Math.cos(a) * r}
                    cy={32 + Math.sin(a) * r}
                    r={ringIdx === 0 ? 1.05 : 1.2}
                    fill={fg}
                    opacity={0.78 + (ringIdx % 2) * 0.16}
                  />
                );
              });
            })}
          </svg>
        );

      // 商城: polka dots + scalloped emblem (Ref 6 row 2 right)
      case 'shop':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full">
            <rect width="64" height="64" fill={isLight ? '#222226' : '#242428'} />
            <defs>
              <pattern id="shopPolkaPattern" width="12" height="12" patternUnits="userSpaceOnUse">
                <circle cx="3" cy="3" r="2.2" fill="#ECECEF" opacity="0.88" />
                <circle cx="9" cy="9" r="2.2" fill="#ECECEF" opacity="0.88" />
              </pattern>
            </defs>
            <rect width="64" height="64" fill="url(#shopPolkaPattern)" />
            {/* Scalloped medallion */}
            <circle cx="32" cy="32" r="19" fill="#FFFFFF" />
            {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              return <circle key={deg} cx={32 + Math.cos(rad) * 19} cy={32 + Math.sin(rad) * 19} r="4.1" fill="#FFFFFF" />;
            })}
            <path
              d="M23 28 h18 l-1.6 12 H24.6 Z M27.5 28 v-2.2 a4.5 4.5 0 0 1 9 0 V28"
              fill="none"
              stroke="#1E1E22"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );

      // 位置: rain-glass texture + crisp monochrome pin + typography (Ref 6 row 3 col 1 aesthetic)
      case 'location':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full">
            <defs>
              <linearGradient id="locGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={isLight ? '#D4D5DA' : '#A9ABB2'} />
                <stop offset="68%" stopColor={isLight ? '#A8AAB2' : '#4E5057'} />
                <stop offset="100%" stopColor={isLight ? '#666870' : '#18181B'} />
              </linearGradient>
            </defs>
            <rect width="64" height="64" fill="url(#locGrad)" />
            {/* Raindrop / glass streaks */}
            <g stroke="#FFFFFF" strokeOpacity="0.28" strokeLinecap="round">
              <line x1="12" y1="6" x2="12" y2="28" strokeWidth="1.2" />
              <line x1="20" y1="14" x2="20" y2="48" strokeWidth="1.1" />
              <line x1="29" y1="8" x2="29" y2="36" strokeWidth="1.4" />
            </g>
            {/* Monochrome Location Pin */}
            <path
              d="M25 20 c-5.5 0-10 4.4-10 9.9 0 7.2 10 17.6 10 17.6s10-10.4 10-17.6c0-5.5-4.5-9.9-10-9.9z"
              fill="#19191D"
              stroke="#FFFFFF"
              strokeWidth="1.8"
            />
            <circle cx="25" cy="29.5" r="3.4" fill="#FFFFFF" />
            <text x="48" y="23" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700" fontFamily="serif">
              位
            </text>
            <text x="48" y="36" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700" fontFamily="serif">
              置
            </text>
          </svg>
        );

      // 浏览器: minimalist dark white-grid tile (Ref 6 row 3 col 2)
      case 'browser':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full">
            <rect width="64" height="64" fill={bg} />
            <g stroke={fg} strokeWidth="1.2" opacity="0.58">
              {[10, 21, 32, 43, 54].map((p) => (
                <React.Fragment key={p}>
                  <line x1={p} y1="0" x2={p} y2="64" />
                  <line x1="0" y1={p} x2="64" y2={p} />
                </React.Fragment>
              ))}
            </g>
          </svg>
        );

      // 记忆本: dashed double star/ring halo (Ref 6 row 3 col 3)
      case 'memory':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full">
            <rect width="64" height="64" fill={bg} />
            <circle cx="32" cy="32" r="21" fill="none" stroke={fg} strokeWidth="1.9" strokeDasharray="1.8 3.2" opacity="0.92" />
            <circle cx="32" cy="32" r="14" fill="none" stroke={fg} strokeWidth="1.6" strokeDasharray="1.4 2.8" opacity="0.82" />
          </svg>
        );

      // 小游戏: EXIT glow + halftone corner dots (Ref 6 row 3 col 4)
      case 'game':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full">
            <rect width="64" height="64" fill={bg} />
            {Array.from({ length: 7 }).map((_, row) =>
              Array.from({ length: 7 }).map((__, col) =>
                row + col >= 6 ? (
                  <circle
                    key={`${row}-${col}`}
                    cx={29 + col * 5}
                    cy={29 + row * 5}
                    r="1.35"
                    fill={fg}
                    opacity="0.72"
                  />
                ) : null
              )
            )}
            <text
              x="31"
              y="35"
              textAnchor="middle"
              fill={fg}
              fontSize="20"
              fontWeight="800"
              letterSpacing="-0.5"
              fontFamily="system-ui, sans-serif"
            >
              EXIT
            </text>
          </svg>
        );

      // 日记: monochrome lace rose fabric pattern (Ref 6 row 4 col 1)
      case 'diary':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full">
            <rect width="64" height="64" fill={isLight ? '#E7E7EB' : '#B7B8BE'} />
            <defs>
              <pattern id="laceMesh" width="8" height="8" patternUnits="userSpaceOnUse">
                <path d="M0 4 L4 0 L8 4 L4 8 Z" fill="none" stroke={isLight ? '#FFFFFF' : '#73747B'} strokeWidth="0.8" opacity="0.55" />
              </pattern>
            </defs>
            <rect width="64" height="64" fill="url(#laceMesh)" />
            {/* Stylized monochrome blossoms */}
            {[
              [17, 17, 9],
              [47, 16, 8],
              [31, 35, 10],
              [14, 48, 8],
              [49, 49, 9],
            ].map(([cx, cy, r], idx) => (
              <g key={idx} transform={`translate(${cx}, ${cy})`}>
                <circle r={r} fill="#FFFFFF" opacity="0.88" />
                <circle r={r * 0.56} fill="none" stroke={isLight ? '#8A8B92' : '#7C7D84'} strokeWidth="1.2" />
                <circle r={r * 0.24} fill={isLight ? '#8A8B92' : '#6A6B72'} />
              </g>
            ))}
          </svg>
        );

      // 锁记录: rising vertical dotted light stems (Ref 6 row 4 col 2)
      case 'locks':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full">
            <rect width="64" height="64" fill={bg} />
            {[
              [9, 43],
              [16, 26],
              [23, 38],
              [31, 47],
              [39, 41],
              [46, 30],
              [54, 21],
            ].map(([x, y], idx) => (
              <g key={idx}>
                <line x1={x} y1="64" x2={x} y2={y} stroke={muted} strokeWidth="1.3" opacity="0.7" />
                <circle cx={x} cy={y} r={idx % 2 === 0 ? 2.4 : 1.9} fill={fg} />
              </g>
            ))}
          </svg>
        );

      // 引擎备份: vertical matrix binary rain (Ref 6 row 4 col 3)
      case 'engine':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full">
            <rect width="64" height="64" fill={bg} />
            {[
              { x: 10, str: '1011001' },
              { x: 23, str: '011010' },
              { x: 35, str: '1001101' },
              { x: 47, str: '010110' },
              { x: 56, str: '11001' },
            ].map((col, ci) => (
              <g key={ci}>
                {col.str.split('').map((ch, ri) => (
                  <text
                    key={ri}
                    x={col.x}
                    y={10 + ri * 8.5}
                    textAnchor="middle"
                    fill={fg}
                    opacity={0.35 + ((ri + ci) % 4) * 0.2}
                    fontSize="8"
                    fontFamily="monospace"
                    fontWeight="700"
                  >
                    {ch}
                  </text>
                ))}
              </g>
            ))}
          </svg>
        );

      // 日程: minimalist twin dot rows on clean obsidian ground (Ref 6 row 4 col 4)
      case 'schedule':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full">
            <rect width="64" height="64" fill={bg} />
            {DOT_MATRIX.slice(0, 2).map((row, rIdx) =>
              row.map((val, cIdx) => (
                <circle
                  key={`${rIdx}-${cIdx}`}
                  cx={11 + cIdx * 7}
                  cy={39 + rIdx * 8}
                  r={val ? 2.1 : 1.3}
                  fill={fg}
                  opacity={val ? 0.92 : 0.35}
                />
              ))
            )}
          </svg>
        );

      // 人设卡: crisp dark speech bubble icon (Ref 6 dock col 3)
      case 'character':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full">
            <rect width="64" height="64" fill={isLight ? '#ECECEF' : '#262629'} />
            <path
              d="M15 28 c0-8.5 7.6-15 17-15 s17 6.5 17 15 c0 8.4-7.6 15-17 15 -2.6 0-5.1-.5-7.4-1.5 L16 46 l2.5-7.5 C16.3 35.6 15 32 15 28z"
              fill={fg}
            />
            <circle cx="25.5" cy="28" r="2.2" fill={bg} />
            <circle cx="32" cy="28" r="2.2" fill={bg} />
            <circle cx="38.5" cy="28" r="2.2" fill={bg} />
          </svg>
        );

      // 许愿: midnight shooting star streak on obsidian indigo ground
      case 'wish':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full">
            <rect width="64" height="64" fill={isLight ? '#26243D' : '#11152C'} />
            <circle cx="14" cy="18" r="1.4" fill="#FDE68A" opacity="0.85" />
            <circle cx="48" cy="44" r="1.3" fill="#E0E7FF" opacity="0.8" />
            <circle cx="22" cy="48" r="1.1" fill="#C7D2FE" opacity="0.7" />
            <line x1="50" y1="14" x2="18" y2="34" stroke="#FDE68A" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M18 30 l1.8 3.6 4 .6-2.9 2.8.7 4-3.6-1.9-3.6 1.9.7-4-2.9-2.8 4-.6z" fill="#FEF3C7" />
          </svg>
        );

      // 灵感: crisp monochrome lightning/spark bulb card
      case 'inspiration':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full">
            <rect width="64" height="64" fill={bg} />
            <path
              d="M35 12 L20 35 H31 L28 52 L44 29 H33 Z"
              fill={fg}
              stroke={muted}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <circle cx="15" cy="16" r="1.8" fill={fg} opacity="0.7" />
            <circle cx="49" cy="48" r="1.8" fill={fg} opacity="0.7" />
          </svg>
        );

      // 播放器: minimalist vinyl turntable disc
      case 'music':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full">
            <rect width="64" height="64" fill={bg} />
            <circle cx="32" cy="32" r="21" fill="none" stroke={fg} strokeWidth="2.2" />
            <circle cx="32" cy="32" r="15" fill="none" stroke={muted} strokeWidth="1.1" strokeDasharray="3 2" />
            <circle cx="32" cy="32" r="10" fill="none" stroke={muted} strokeWidth="1" />
            <circle cx="32" cy="32" r="5" fill={fg} />
            <circle cx="32" cy="32" r="1.8" fill={bg} />
          </svg>
        );

      // 朋友圈: pure black tile with crisp white Moments aperture iris ring
      case 'moments':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full">
            <rect width="64" height="64" fill="#09090B" />
            <circle cx="32" cy="32" r="19" fill="none" stroke="#FFFFFF" strokeWidth="2.1" opacity="0.94" />
            <circle cx="32" cy="32" r="6.8" fill="none" stroke="#FFFFFF" strokeWidth="1.9" />
            <line x1="35" y1="25.8" x2="47.5" y2="20" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" opacity="0.92" />
            <line x1="38.5" y1="30" x2="50.5" y2="33.5" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" opacity="0.92" />
            <line x1="36.2" y1="37" x2="41.5" y2="49.5" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" opacity="0.92" />
            <line x1="29" y1="38.2" x2="16.5" y2="44" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" opacity="0.92" />
            <line x1="25.5" y1="34" x2="13.5" y2="30.5" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" opacity="0.92" />
            <line x1="27.8" y1="27" x2="22.5" y2="14.5" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" opacity="0.92" />
          </svg>
        );

      // 世界书: dark polka-dot ground with white angel wings (Ref 6 dock col 4)
      case 'worldbook':
      default:
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full">
            <rect width="64" height="64" fill={bg} />
            <defs>
              <pattern id="wingDots" width="8" height="8" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1.2" fill={fg} opacity="0.55" />
                <circle cx="6" cy="6" r="1.2" fill={fg} opacity="0.55" />
              </pattern>
            </defs>
            <rect width="64" height="64" fill="url(#wingDots)" />
            {/* Left wing */}
            <path
              d="M30 35 c-5-9-15-11-21-7 2 4 6 5 10 5 -5 2-8 4-9 6 4 2 8 2 11 1 -3 2-5 4-5 6 5 1 11-2 14-7z"
              fill={fg}
            />
            {/* Right wing */}
            <path
              d="M34 35 c5-9 15-11 21-7 -2 4-6 5-10 5 5 2 8 4 9 6 -4 2-8 2-11 1 3 2 5 4 5 6 -5 1-11-2-14-7z"
              fill={fg}
            />
          </svg>
        );
    }
  };

  return (
    <div
      className={`relative w-full h-full overflow-hidden flex items-center justify-center ${
        isLight ? 'bg-[#F4F4F6]' : 'bg-[#1A1A1D]'
      }`}
    >
      {renderGraphic()}
      <div
        aria-hidden="true"
        className={`absolute inset-0 pointer-events-none ${
          isLight
            ? 'ring-1 ring-inset ring-black/10'
            : 'bg-gradient-to-b from-white/[0.06] via-transparent to-black/25 ring-1 ring-inset ring-white/15'
        }`}
      />
    </div>
  );
};
