import React, { useId } from 'react';

interface WindowsYellowFolderIconProps {
  hasFiles?: boolean;
  className?: string;
}

/**
 * أيقونة مجلد ويندوز أصفر مطابقة لتصميم مستعرض الأقسام الرئيسي
 */
export const WindowsYellowFolderIcon: React.FC<WindowsYellowFolderIconProps> = ({
  hasFiles = false,
  className = 'w-24 h-20',
}) => {
  const uid = useId().replace(/:/g, '');
  const backGradId = `winFolderBack-${uid}`;
  const frontGradId = `winFolderFront-${uid}`;

  return (
    <svg
      viewBox="0 0 96 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={backGradId} x1="0" y1="8" x2="0" y2="68" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E6A817" />
          <stop offset="100%" stopColor="#C4880D" />
        </linearGradient>
        <linearGradient id={frontGradId} x1="48" y1="22" x2="48" y2="74" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE169" />
          <stop offset="55%" stopColor="#F8C630" />
          <stop offset="100%" stopColor="#E5A910" />
        </linearGradient>
      </defs>

      {/* الظل الأرضي للمجلد */}
      <ellipse cx="48" cy="74" rx="38" ry="3.5" fill="rgba(0,0,0,0.35)" />

      {/* الغلاف الخلفي مع لسان المجلد */}
      <path
        d="M8 14C8 10.6863 10.6863 8 14 8H33.5C35.8 8 37.9 9.2 39.1 11.1L42.2 16H82C85.3137 16 88 18.6863 88 22V65C88 68.3137 85.3137 71 82 71H14C10.6863 71 8 68.3137 8 65V14Z"
        fill={`url(#${backGradId})`}
      />

      {/* أوراق بيضاء بارزة داخل المجلد في حال احتوائه على ملفات */}
      {hasFiles && (
        <g>
          <rect
            x="16"
            y="18"
            width="64"
            height="20"
            rx="2"
            fill="#E2E8F0"
            transform="rotate(-1.5 48 28)"
          />
          <rect x="18" y="20" width="60" height="22" rx="2" fill="#FFFFFF" />
          <line x1="25" y1="25" x2="55" y2="25" stroke="#CBD5E1" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      )}

      {/* الغلاف الأمامي الأصفر المميز لويندوز */}
      <path
        d="M6 27C6 24.2386 8.23858 22 11 22H85C87.7614 22 90 24.2386 90 27L87.5 66C87.3 69.1 84.7 71.5 81.6 71.5H14.4C11.3 71.5 8.7 69.1 8.5 66L6 27Z"
        fill={`url(#${frontGradId})`}
      />

      {/* لمعة حافة الغلاف الأمامي */}
      <path
        d="M8 23.5H88"
        stroke="#FFF3B0"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.85"
      />
    </svg>
  );
};
