import React from 'react';

/**
 * Shrisaimotor AutoStation OS Brand Mark
 * Crisp hexagonal spares nut frame with bold geometric "S" monogram & emerald precision accent.
 */
export default function BrandLogo({ size = 36, className = '' }) {
  return (
    <div className={`relative flex items-center justify-center shrink-0 ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="transition-transform duration-200 hover:scale-105"
        aria-label="Shrisaimotor logo"
      >
        <defs>
          <linearGradient id="ssm-bg" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#18181B" />
            <stop offset="100%" stopColor="#09090B" />
          </linearGradient>
          <linearGradient id="ssm-accent" x1="12" y1="9" x2="28" y2="31" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#34D399" />
            <stop offset="100%" stopColor="#10B981" />
          </linearGradient>
        </defs>

        {/* Rounded Obsidian Badge */}
        <rect x="0.75" y="0.75" width="38.5" height="38.5" rx="10.5" fill="url(#ssm-bg)" stroke="#3F3F46" strokeWidth="1.5" />

        {/* Subtle Hexagonal Automotive Nut Frame */}
        <path
          d="M20 6.5L31.7 13.25V26.75L20 33.5L8.3 26.75V13.25L20 6.5Z"
          stroke="url(#ssm-accent)"
          strokeWidth="1.75"
          strokeOpacity="0.9"
          strokeLinejoin="round"
        />

        {/* Bold Geometric "S" Monogram (reads cleanly at 16px & 256px) */}
        <path
          d="M25.5 14.2H16.8C15.1 14.2 14 15.2 14 16.6C14 18 15.1 19 16.8 19H23.2C24.9 19 26 20 26 21.6V22.8C26 24.5 24.8 25.8 23.1 25.8H14.5"
          stroke="#FFFFFF"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Subtle Power/Battery Emerald Dot */}
        <circle cx="29.5" cy="10.5" r="2.1" fill="#10B981" />
      </svg>
    </div>
  );
}
