import React from 'react';

export const LogoMark: React.FC<{ size?: number }> = ({ size = 28 }) => (
  <svg
    className="logo-tile"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <rect width="24" height="24" rx="6" fill="#7080F3" />
    <path
      d="M7 12.5L10.5 16L17.5 8.5"
      stroke="#FFFFFF"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
