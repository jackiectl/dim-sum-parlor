import React from 'react';

/**
 * Flat two-tone SVG icons. Drawn rather than imported so they stay crisp at the
 * size the CRT needs — bitmap icons blur badly once the camera pushes in.
 */

interface IconProps {
    size?: number;
}

const Svg: React.FC<IconProps & { children: React.ReactNode }> = ({
    size = 48,
    children,
}) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        shapeRendering="crispEdges"
    >
        {children}
    </svg>
);

export const SteamerIcon: React.FC<IconProps> = (p) => (
    <Svg {...p}>
        <ellipse cx="16" cy="8" rx="12" ry="4" fill="#d9a441" />
        <ellipse cx="16" cy="8" rx="8" ry="2.5" fill="#f0c674" />
        <rect x="4" y="8" width="24" height="14" fill="#c48d33" />
        <rect x="4" y="12" width="24" height="2" fill="#a06f22" />
        <rect x="4" y="17" width="24" height="2" fill="#a06f22" />
        <ellipse cx="16" cy="22" rx="12" ry="4" fill="#a06f22" />
    </Svg>
);

export const ComputerIcon: React.FC<IconProps> = (p) => (
    <Svg {...p}>
        <rect x="3" y="4" width="26" height="19" fill="#c8c8c0" />
        <rect x="5" y="6" width="22" height="14" fill="#1d4d3f" />
        <rect x="7" y="8" width="10" height="2" fill="#6ee7b7" />
        <rect x="7" y="12" width="16" height="2" fill="#3f8a70" />
        <rect x="11" y="23" width="10" height="4" fill="#a8a8a0" />
        <rect x="6" y="27" width="20" height="3" fill="#c8c8c0" />
    </Svg>
);

export const DocIcon: React.FC<IconProps> = (p) => (
    <Svg {...p}>
        <rect x="6" y="2" width="16" height="28" fill="#f4f4ef" />
        <polygon points="22,2 28,8 22,8" fill="#c8c8c0" />
        <rect x="22" y="8" width="6" height="22" fill="#f4f4ef" />
        <rect x="9" y="10" width="14" height="2" fill="#7a7a72" />
        <rect x="9" y="15" width="14" height="2" fill="#7a7a72" />
        <rect x="9" y="20" width="9" height="2" fill="#7a7a72" />
    </Svg>
);

export const SoupIcon: React.FC<IconProps> = (p) => (
    <Svg {...p}>
        <path d="M4 14 h24 a12 12 0 0 1 -24 0 z" fill="#e4e4dc" />
        <path d="M4 14 h24 v2 a12 12 0 0 1 -24 0 z" fill="#c8c8c0" />
        <rect x="14" y="4" width="2" height="6" fill="#9aa5a0" />
        <rect x="18" y="3" width="2" height="7" fill="#9aa5a0" />
        <rect x="2" y="26" width="28" height="3" fill="#a8a8a0" />
    </Svg>
);

export const TeapotIcon: React.FC<IconProps> = (p) => (
    <Svg {...p}>
        <rect x="8" y="10" width="16" height="12" fill="#8fb9a8" />
        <rect x="6" y="12" width="2" height="6" fill="#8fb9a8" />
        <rect x="24" y="13" width="4" height="2" fill="#8fb9a8" />
        <rect x="26" y="15" width="2" height="4" fill="#8fb9a8" />
        <rect x="10" y="6" width="12" height="3" fill="#6f9c8b" />
        <rect x="15" y="3" width="2" height="3" fill="#6f9c8b" />
        <rect x="7" y="22" width="18" height="3" fill="#6f9c8b" />
    </Svg>
);

export const ScrollIcon: React.FC<IconProps> = (p) => (
    <Svg {...p}>
        <rect x="4" y="4" width="24" height="24" fill="#f4f4ef" />
        <rect x="4" y="4" width="24" height="4" fill="#b03c3c" />
        <rect x="8" y="12" width="16" height="2" fill="#7a7a72" />
        <rect x="8" y="17" width="16" height="2" fill="#7a7a72" />
        <rect x="8" y="22" width="10" height="2" fill="#7a7a72" />
    </Svg>
);

export const ArcadeIcon: React.FC<IconProps> = (p) => (
    <Svg {...p}>
        <rect x="6" y="3" width="20" height="26" fill="#5c5c6a" />
        <rect x="9" y="6" width="14" height="10" fill="#1d4d3f" />
        <rect x="11" y="9" width="4" height="4" fill="#f0c674" />
        <rect x="17" y="11" width="4" height="2" fill="#6ee7b7" />
        <circle cx="12" cy="21" r="2" fill="#d94f4f" />
        <circle cx="20" cy="21" r="2" fill="#4f8fd9" />
    </Svg>
);

export const BriefcaseIcon: React.FC<IconProps> = (p) => (
    <Svg {...p}>
        <rect x="11" y="5" width="10" height="4" fill="#7a6a52" />
        <rect x="13" y="7" width="6" height="2" fill="#c8c8c0" />
        <rect x="3" y="9" width="26" height="17" fill="#9a8563" />
        <rect x="3" y="15" width="26" height="3" fill="#7a6a52" />
        <rect x="14" y="14" width="4" height="5" fill="#e4d9bd" />
    </Svg>
);

export const BooksIcon: React.FC<IconProps> = (p) => (
    <Svg {...p}>
        <rect x="4" y="6" width="6" height="21" fill="#a63f3f" />
        <rect x="11" y="4" width="6" height="23" fill="#3f6fa6" />
        <rect x="18" y="8" width="5" height="19" fill="#c9a227" />
        <rect x="24" y="10" width="5" height="17" fill="#4f8f6a" />
        <rect x="4" y="11" width="6" height="2" fill="#f4f4ef" />
        <rect x="11" y="9" width="6" height="2" fill="#f4f4ef" />
        <rect x="2" y="27" width="28" height="3" fill="#7a6a52" />
    </Svg>
);

export const MusicIcon: React.FC<IconProps> = (p) => (
    <Svg {...p}>
        <rect x="3" y="7" width="26" height="18" rx="2" fill="#5c5c6a" />
        <rect x="6" y="10" width="20" height="9" fill="#2b2b34" />
        <circle cx="11" cy="14.5" r="3" fill="#c8c8c0" />
        <circle cx="21" cy="14.5" r="3" fill="#c8c8c0" />
        <rect x="11" y="13.5" width="10" height="2" fill="#c8c8c0" />
        <rect x="8" y="21" width="16" height="2" fill="#f0c674" />
    </Svg>
);

export const SportsIcon: React.FC<IconProps> = (p) => (
    <Svg {...p}>
        <circle cx="16" cy="16" r="12" fill="#d97d3c" />
        <path d="M4 16 h24" stroke="#5c3a1c" strokeWidth="1.6" fill="none" />
        <path d="M16 4 v24" stroke="#5c3a1c" strokeWidth="1.6" fill="none" />
        <path
            d="M7 8 Q16 16 7 24 M25 8 Q16 16 25 24"
            stroke="#5c3a1c"
            strokeWidth="1.6"
            fill="none"
        />
    </Svg>
);

export const MailIcon: React.FC<IconProps> = (p) => (
    <Svg {...p}>
        <rect x="3" y="8" width="26" height="17" fill="#f4f4ef" />
        <polygon points="3,8 16,18 29,8" fill="#c8c8c0" />
        <rect x="3" y="8" width="26" height="1" fill="#7a7a72" />
    </Svg>
);
