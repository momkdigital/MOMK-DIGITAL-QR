import React, { useEffect, useRef } from 'react';
import { createQrSvgElement } from '../lib/qr';

interface QrCodeSvgProps {
  value: string;
  size?: number;
  fg?: string;
  bg?: string;
  className?: string;
}

export const QrCodeSvg: React.FC<QrCodeSvgProps> = ({
  value,
  size = 180,
  fg = '#090B0E',
  bg = '#FFFFFF',
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    while (el.firstChild) el.removeChild(el.firstChild);
    try {
      const svg = createQrSvgElement(value, { size, fg, bg, quietZone: 3 });
      svg.style.width = '100%';
      svg.style.height = 'auto';
      svg.style.display = 'block';
      el.appendChild(svg);
    } catch {
      const fallback = document.createElement('p');
      fallback.className = 'text-xs text-rose-400 p-2';
      fallback.textContent = 'URL too long for QR v10';
      el.appendChild(fallback);
    }
  }, [value, size, fg, bg]);

  return <div ref={containerRef} className={className} />;
};
