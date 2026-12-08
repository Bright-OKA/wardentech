import React, { useState, useEffect } from 'react';

interface SafeImageProps {
  src: string;
  alt: string;
  fallbackText?: string;
  className?: string;
  fallbackClassName?: string;
  style?: React.CSSProperties;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  fallbackText = 'WT',
  className = '',
  fallbackClassName = '',
  style,
}) => {
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    setErrored(false);
  }, [src]);

  if (errored || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        style={style}
        className={`flex items-center justify-center bg-primary-container text-on-primary-container font-headline font-bold select-none ${fallbackClassName || className}`}
      >
        <span className="text-xs tracking-wide">{fallbackText}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setErrored(true)}
      style={style}
      className={className}
    />
  );
};

