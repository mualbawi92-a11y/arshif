import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface PortalDropdownProps {
  isOpen: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  align?: 'right' | 'left' | 'match';
  minWidth?: number;
  maxWidth?: number;
  maxHeight?: number;
  offset?: number;
  className?: string;
  children: React.ReactNode;
}

export const PortalDropdown: React.FC<PortalDropdownProps> = ({
  isOpen,
  anchorRef,
  onClose,
  align = 'right',
  minWidth = 180,
  maxWidth = 360,
  maxHeight = 320,
  offset = 6,
  className = '',
  children,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    openUp: boolean;
    ready: boolean;
  }>({
    top: 0,
    left: 0,
    width: minWidth,
    openUp: false,
    ready: false,
  });

  const updatePosition = () => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;

    const targetWidth =
      align === 'match'
        ? Math.min(Math.max(rect.width, minWidth), maxWidth)
        : Math.min(Math.max(rect.width, minWidth), maxWidth);

    const spaceBelow = viewportH - rect.bottom - offset - 12;
    const spaceAbove = rect.top - offset - 12;
    const actualMenuH = menuRef.current ? Math.min(menuRef.current.scrollHeight, maxHeight) : Math.min(260, maxHeight);
    const openUp = spaceBelow < Math.min(actualMenuH, 210) && spaceAbove > spaceBelow;

    let left: number;
    if (align === 'left') {
      left = rect.left;
    } else if (align === 'right') {
      left = rect.right - targetWidth;
    } else {
      left = rect.left;
    }

    // Keep within viewport bounds with 8px padding
    left = Math.max(8, Math.min(left, viewportW - targetWidth - 8));

    const top = openUp
      ? Math.max(8, rect.top - offset - actualMenuH)
      : Math.min(viewportH - 80, rect.bottom + offset);

    setCoords({
      top,
      left,
      width: targetWidth,
      openUp,
      ready: true,
    });
  };

  useLayoutEffect(() => {
    if (!isOpen) {
      setCoords((prev) => ({ ...prev, ready: false }));
      return;
    }
    updatePosition();
    const raf = requestAnimationFrame(updatePosition);
    return () => cancelAnimationFrame(raf);
  }, [isOpen, align, minWidth, maxWidth, maxHeight]);

  useEffect(() => {
    if (!isOpen) return;

    const handleScrollOrResize = () => {
      updatePosition();
    };

    const handleOutsideMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (anchorRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      onClose();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (anchorRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      onClose();
    };

    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    document.addEventListener('mousedown', handleOutsideMouseDown);
    document.addEventListener('focusin', handleFocusIn);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      document.removeEventListener('mousedown', handleOutsideMouseDown);
      document.removeEventListener('focusin', handleFocusIn);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, anchorRef]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={menuRef}
      dir="rtl"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        width: align === 'match' ? `${Math.max(anchorRef.current?.getBoundingClientRect().width || minWidth, minWidth)}px` : `${coords.width}px`,
        maxWidth: `${maxWidth}px`,
        maxHeight: `${maxHeight}px`,
        zIndex: 9999,
        visibility: coords.ready ? 'visible' : 'hidden',
      }}
      className={`fin-portal-dropdown rounded-xl bg-[#1d2129] text-white border border-[#4a5262] shadow-[0_22px_55px_rgba(0,0,0,0.75)] overflow-hidden ${className}`}
    >
      {children}
    </div>,
    document.body
  );
};
