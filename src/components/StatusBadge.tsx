import React from 'react';
import { StatusKey } from '@/types';
import { STATUS_CONFIG } from '@/lib/constants';

interface StatusBadgeProps {
  status: StatusKey;
  size?: 'sm' | 'md';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'md' }) => {
  const config = STATUS_CONFIG[status] || STATUS_CONFIG.belum_ditangani;

  return (
    <span 
      className={`inline-flex items-center gap-1.5 font-semibold rounded-full border ${
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'
      }`}
      style={{
        color: config.textColor,
        backgroundColor: config.bgColor,
        borderColor: config.badgeBorder
      }}
    >
      <span 
        className="w-1.5 h-1.5 rounded-full shrink-0" 
        style={{ backgroundColor: config.textColor }}
      />
      <span>{config.label}</span>
    </span>
  );
};
