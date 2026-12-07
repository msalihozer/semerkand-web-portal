import React from 'react';

interface BrandLogoProps {
  src: string;
  alt?: string;
  className?: string;
  style?: React.CSSProperties;
}

const VIDEO_EXT_RE = /\.(webm|mp4|mov|m4v)(\?.*)?$/i;

export const BrandLogo: React.FC<BrandLogoProps> = ({ src, alt = '', className = '', style }) => {
  if (!src) return null;
  if (VIDEO_EXT_RE.test(src)) {
    return (
      <video
        src={src}
        autoPlay
        loop
        muted
        playsInline
        aria-label={alt}
        className={className}
        style={style}
      />
    );
  }
  return <img src={src} alt={alt} className={className} style={style} />;
};
