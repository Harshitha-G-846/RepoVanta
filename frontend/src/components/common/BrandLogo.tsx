import React from 'react';

interface BrandLogoProps {
  className?: string;
  showText?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ 
  className = '', 
  showText = true, 
  size = 'md' 
}) => {
  const sizeMap = {
    sm: { box: 'w-7 h-7 text-xs', text: 'text-base' },
    md: { box: 'w-9 h-9 text-sm', text: 'text-xl' },
    lg: { box: 'w-12 h-12 text-lg', text: 'text-2xl' },
  };

  const currentSize = sizeMap[size];

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      {/* Centralized RV Monogram - easily swapped with an image when provided */}
      <div 
        className={`${currentSize.box} rounded-lg bg-rv-gold text-rv-ivory font-mono font-bold flex items-center justify-center shadow-sm select-none tracking-tight ring-1 ring-rv-gold/20`}
        title="RepoVanta"
      >
        RV
      </div>
      {showText && (
        <div className="flex flex-col">
          <span className={`font-bold tracking-tight text-rv-brown dark:text-rv-darkText font-mono ${currentSize.text}`}>
            Repo<span className="text-rv-gold">Vanta</span>
          </span>
          <span className="text-[10px] -mt-1 font-medium text-rv-brown/60 dark:text-rv-darkMuted uppercase tracking-wider">
            Codebase Intelligence
          </span>
        </div>
      )}
    </div>
  );
};
