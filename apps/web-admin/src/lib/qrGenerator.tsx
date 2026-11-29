'use client';

import React, { useMemo } from 'react';
import QRCode from 'qrcode';

/**
 * ISO/IEC 18004 compliant QR Code generator powered by `qrcode`.
 * Generates crisp, high-contrast SVG matrices for all QR versions (1-40)
 * with a standard 4-module quiet zone for reliable scanning on screens and printed labels.
 */
export function generateQrMatrix(text: string): boolean[][] {
  const qr = QRCode.create(text || 'N/A', {
    errorCorrectionLevel: 'M',
  });
  const size = qr.modules.size;
  const data = qr.modules.data;
  const matrix: boolean[][] = [];
  for (let r = 0; r < size; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < size; c++) {
      row.push(Boolean(data[r * size + c]));
    }
    matrix.push(row);
  }
  return matrix;
}

interface QrCodeSvgProps {
  value: string;
  size?: number;
  className?: string;
  bgColor?: string;
  fgColor?: string;
}

export const QrCodeSvg: React.FC<QrCodeSvgProps> = ({
  value,
  size = 180,
  className = '',
  bgColor = '#ffffff',
  fgColor = '#000000',
}) => {
  const matrix = useMemo(() => {
    try {
      return generateQrMatrix(value || 'N/A');
    } catch {
      return generateQrMatrix('INVALID');
    }
  }, [value]);

  const moduleCount = matrix.length;
  const padding = 4; // ISO/IEC 18004 standard 4-module quiet zone
  const totalModules = moduleCount + padding * 2;
  const cellSize = 10;
  const viewBoxSize = totalModules * cellSize;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      className={`inline-block ${className}`}
      style={{ imageRendering: 'pixelated' }}
    >
      <rect width={viewBoxSize} height={viewBoxSize} fill={bgColor} />
      {matrix.map((row, r) =>
        row.map((cell, c) => {
          if (!cell) return null;
          return (
            <rect
              key={`${r}-${c}`}
              x={(c + padding) * cellSize}
              y={(r + padding) * cellSize}
              width={cellSize}
              height={cellSize}
              fill={fgColor}
            />
          );
        })
      )}
    </svg>
  );
};
