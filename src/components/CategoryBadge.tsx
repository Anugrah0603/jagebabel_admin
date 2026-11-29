import React from 'react';
import { CategoryKey } from '@/types';
import { CATEGORY_CONFIG } from '@/lib/constants';
import { 
  Trash2, 
  FlaskConical, 
  Droplet, 
  Wind, 
  Trees, 
  Leaf, 
  Mountain, 
  Waves, 
  AlertCircle 
} from 'lucide-react';

interface CategoryBadgeProps {
  category: CategoryKey;
  showIcon?: boolean;
  size?: 'sm' | 'md';
}

export const CategoryBadge: React.FC<CategoryBadgeProps> = ({ 
  category, 
  showIcon = true,
  size = 'md' 
}) => {
  const config = CATEGORY_CONFIG[category] || CATEGORY_CONFIG.lainnya;

  const renderIcon = () => {
    const iconProps = { size: size === 'sm' ? 12 : 14, color: config.color, className: 'shrink-0' };
    switch (config.iconName) {
      case 'Trash2': return <Trash2 {...iconProps} />;
      case 'FlaskConical': return <FlaskConical {...iconProps} />;
      case 'Droplet': return <Droplet {...iconProps} />;
      case 'Wind': return <Wind {...iconProps} />;
      case 'Trees': return <Trees {...iconProps} />;
      case 'Leaf': return <Leaf {...iconProps} />;
      case 'Mountain': return <Mountain {...iconProps} />;
      case 'Waves': return <Waves {...iconProps} />;
      default: return <AlertCircle {...iconProps} />;
    }
  };

  return (
    <span 
      className={`inline-flex items-center gap-1.5 font-medium rounded-md border ${
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
      style={{
        backgroundColor: config.bgSoft,
        borderColor: `${config.color}33`,
        color: config.color
      }}
    >
      {showIcon && renderIcon()}
      <span>{config.label}</span>
    </span>
  );
};
