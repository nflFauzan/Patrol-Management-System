import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

interface PrintPortalProps {
  children: React.ReactNode;
}

/**
 * Mounts print-only DOM directly under document.body (#patrol-print-portal),
 * completely outside #root and any animated/transformed modal containers.
 * In @media print, #root is set to display:none so printed pages are always
 * clean, unclipped, top-aligned, and free of ghost extra sheets.
 */
export const PrintPortal: React.FC<PrintPortalProps> = ({ children }) => {
  const [portalEl, setPortalEl] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    let existing = document.getElementById('patrol-print-portal') as HTMLDivElement | null;
    if (!existing) {
      existing = document.createElement('div');
      existing.id = 'patrol-print-portal';
      document.body.appendChild(existing);
    }
    setPortalEl(existing);

    return () => {
      // Keep the reusable portal container clean when unmounted
      if (existing && existing.childNodes.length === 0) {
        existing.remove();
      }
    };
  }, []);

  if (!portalEl) return null;
  return createPortal(children, portalEl);
};
