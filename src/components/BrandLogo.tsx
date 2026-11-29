import React from 'react';

interface BrandLogoProps {
  size?: number;
  showWordmark?: boolean;
  subtitle?: string;
  className?: string;
}

/** Logo JageBabel: ikon "J" aplikasi + wordmark JAGE(navy) BABEL(biru) sama seperti aplikasi mobile. */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 36,
  showWordmark = true,
  subtitle,
  className = ''
}) => (
  <div className={`flex items-center gap-2.5 min-w-0 ${className}`}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img
      src="/assets/jagebabel-app-icon.png"
      alt="JageBabel"
      width={size}
      height={size}
      decoding="async"
      className="shrink-0 rounded-[10px] shadow-sm"
      style={{ width: size, height: size }}
    />
    {showWordmark && (
      <div className="flex flex-col min-w-0 leading-tight">
        <span className="font-display font-extrabold text-[15px] tracking-tight truncate">
          <span className="text-navy">JAGE</span>
          <span className="text-primary-accent">BABEL</span>
        </span>
        {subtitle && (
          <span className="text-[10px] text-ink-muted uppercase tracking-wider font-semibold truncate">
            {subtitle}
          </span>
        )}
      </div>
    )}
  </div>
);
