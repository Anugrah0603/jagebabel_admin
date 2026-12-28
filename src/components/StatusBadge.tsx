import React from 'react';
import { StatusKey } from '@/types';
import { Radio, Wrench, CheckCircle2 } from '@/components/icons';

interface StatusBadgeProps {
  status: StatusKey;
  size?: 'sm' | 'md';
}

/**
 * Pill status laporan seragam 1:1 dengan ReportStatusPill pada aplikasi mobile:
 * - Menunggu: ikon radar + biru (#1D4ED8 / #EEF4FF) + live dot
 * - Diproses: ikon engineering + amber (#9A5513 / #FFF4E0) + live dot
 * - Selesai: ikon verified + hijau emerald (#047857 / #E9F9F1)
 */
const STATUS_STYLE: Record<
  StatusKey,
  {
    bg: string;
    fg: string;
    dot: string;
    label: string;
    isLive: boolean;
  }
> = {
  belum_ditangani: {
    bg: '#EEF4FF',
    fg: '#1D4ED8',
    dot: '#2563EB',
    label: 'Menunggu',
    isLive: true,
  },
  sedang_ditangani: {
    bg: '#FFF4E0',
    fg: '#9A5513',
    dot: '#E07A18',
    label: 'Diproses',
    isLive: true,
  },
  sudah_ditangani: {
    bg: '#E9F9F1',
    fg: '#047857',
    dot: '#10B981',
    label: 'Selesai',
    isLive: false,
  },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  size = 'md',
}) => {
  const st = STATUS_STYLE[status] || STATUS_STYLE.belum_ditangani;
  const compact = size === 'sm';
  const iconSize = compact ? 11 : 12.5;

  const renderIcon = () => {
    if (status === 'sudah_ditangani') {
      return <CheckCircle2 size={iconSize} color={st.fg} filled />;
    }
    if (status === 'sedang_ditangani') {
      return <Wrench size={iconSize} color={st.fg} filled />;
    }
    return <Radio size={iconSize} color={st.fg} />;
  };

  return (
    <span
      className={`inline-flex items-center font-bold rounded-full shrink-0 ${
        compact
          ? 'gap-1.5 pl-1 pr-2 py-0.5 text-[10.5px]'
          : 'gap-1.5 pl-1.5 pr-2.5 py-1 text-[11.5px]'
      }`}
      style={{
        color: st.fg,
        backgroundColor: st.bg,
      }}
    >
      <span
        className={`inline-flex items-center justify-center rounded-full shrink-0 ${
          compact ? 'w-4 h-4' : 'w-5 h-5'
        }`}
        style={{ backgroundColor: `${st.dot}26` }}
      >
        {renderIcon()}
      </span>
      <span>{st.label}</span>
      {st.isLive && (
        <span
          className="inline-flex items-center justify-center w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: `${st.dot}38` }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: st.dot }}
          />
        </span>
      )}
    </span>
  );
};
