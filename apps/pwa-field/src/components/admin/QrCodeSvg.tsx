import React, { useMemo } from 'react';
import QRCode from 'qrcode';

interface QrCodeSvgProps {
  value: string;
  size?: number;
  className?: string;
  bgColor?: string;
  fgColor?: string;
}

/**
 * ISO/IEC 18004 compliant QR Code SVG generator.
 * Uses errorCorrectionLevel 'M' and a 4-module quiet zone for reliable
 * camera and html5-qrcode scanning on both screens and A4 printouts.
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

export const QrCodeSvg: React.FC<QrCodeSvgProps> = ({
  value,
  size = 180,
  className = '',
  bgColor = '#FFFFFF',
  fgColor = '#000000',
}) => {
  const safeValue = value || 'N/A';
  const matrix = useMemo(() => {
    try {
      return generateQrMatrix(safeValue);
    } catch {
      return generateQrMatrix('INVALID');
    }
  }, [safeValue]);

  const moduleCount = matrix.length;
  const padding = 4;
  const totalModules = moduleCount + padding * 2;
  const cellSize = 10;
  const viewBoxSize = totalModules * cellSize;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
      width={size}
      height={size}
      role="img"
      aria-label={`QR Code untuk ${safeValue}`}
      data-qr-value={safeValue}
      shapeRendering="crispEdges"
      className={`inline-block select-none ${className}`}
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
        }),
      )}
    </svg>
  );
};
