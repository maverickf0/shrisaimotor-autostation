import React from 'react';

/**
 * Minimalist Automotive & Precision Engineering Brand Mark
 * Clean, restrained, high-craft emblem
 */
export default function BrandLogo({ size = 36, className = "" }) {
  return (
    <div className={`relative flex items-center justify-center shrink-0 ${className}`}>
      <svg 
        width={size} 
        height={size} 
        viewBox="0 0 36 36" 
        fill="none" 
        xmlns="http://www.w3.org/2000/svg"
        className="transition-transform duration-300 hover:scale-105"
      >
        {/* Obsidian Rounded Backdrop */}
        <rect width="36" height="36" rx="9" fill="#18181B" />

        {/* Outer Precision Rotor Circle */}
        <circle cx="18" cy="18" r="10" stroke="#71717A" strokeWidth="1.5" strokeDasharray="3 2" />

        {/* Inner Hub Circle */}
        <circle cx="18" cy="18" r="5" stroke="#FFFFFF" strokeWidth="1.75" />
        <circle cx="18" cy="18" r="2.2" fill="#FFFFFF" />

        {/* 4 Precision Machine Caliper Notches */}
        <line x1="18" y1="4.5" x2="18" y2="7.5" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="18" y1="28.5" x2="18" y2="31.5" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="4.5" y1="18" x2="7.5" y2="18" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="28.5" y1="18" x2="31.5" y2="18" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    </div>
  );
}
