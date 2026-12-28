import { useMemo } from 'react';
import { encodeCode128B } from '../lib/barcode';

interface BarcodeSvgProps {
  value: string;
  height?: number;
  showText?: boolean;
  className?: string;
}

export function BarcodeSvg({ value, height = 56, showText = true, className = '' }: BarcodeSvgProps) {
  const encoded = useMemo(() => encodeCode128B(value, 10), [value]);

  return (
    <div className={`inline-flex flex-col items-center bg-white ${className}`}>
      <svg
        role="img"
        aria-label={`Barcode ${encoded.text}`}
        viewBox={`0 0 ${encoded.totalModules} ${height}`}
        preserveAspectRatio="none"
        className="w-full h-auto block"
        style={{ maxHeight: `${height}px` }}
      >
        <rect x="0" y="0" width={encoded.totalModules} height={height} fill="#FFFFFF" />
        {encoded.bars.map((bar, idx) => (
          <rect key={idx} x={bar.x} y={0} width={bar.width} height={height} fill="#0F172A" />
        ))}
      </svg>
      {showText && (
        <span className="mt-1.5 font-mono text-[11px] font-medium tracking-wider text-[#0F172A] tabular-nums select-all">
          {encoded.text}
        </span>
      )}
    </div>
  );
}
