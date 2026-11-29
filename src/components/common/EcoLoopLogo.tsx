import React from 'react';

interface EcoLoopLogoProps {
  /**
   * 'full': shows both the interlocking loops and the 'ECOLOOP' text with tagline 'BAG IT. BANK IT.'
   * 'mark': shows only the interlocking green and blue rings (icon only)
   * 'banner': shows the full original badge
   */
  variant?: 'full' | 'mark' | 'banner';
  className?: string;
  imgClassName?: string;
  alt?: string;
}

export const EcoLoopLogo: React.FC<EcoLoopLogoProps> = ({
  variant = 'full',
  className = '',
  imgClassName = '',
  alt = 'EcoLoop - Bag It. Bank It.',
}) => {
  if (variant === 'mark') {
    return (
      <div className={`inline-flex items-center justify-center shrink-0 ${className}`}>
        <img
          src="/assets/ecoloop-icon.png"
          alt={alt}
          className={`object-contain ${imgClassName || 'h-8 w-auto'}`}
        />
      </div>
    );
  }

  if (variant === 'banner') {
    return (
      <div className={`inline-flex items-center shrink-0 ${className}`}>
        <img
          src="/assets/ecoloop-logo.jpg"
          alt={alt}
          className={`object-contain rounded-xl ${imgClassName || 'h-10 w-auto'}`}
        />
      </div>
    );
  }

  // default 'full': clean transparent logo
  return (
    <div className={`inline-flex items-center shrink-0 ${className}`}>
      <img
        src="/assets/ecoloop-logo-cropped.png"
        alt={alt}
        className={`object-contain ${imgClassName || 'h-9 w-auto'}`}
      />
    </div>
  );
};
