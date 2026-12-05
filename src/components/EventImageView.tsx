import type { RefObject } from 'react';
import type { ImageFocus } from '../types';

export const DEFAULT_IMAGE_FOCUS: ImageFocus = { x: 50, y: 50, zoom: 1 };

interface EventImageViewProps {
  src: string;
  alt: string;
  focus?: ImageFocus;
  borderRadius?: string;
  imgRef?: RefObject<HTMLImageElement | null>;
  onError?: () => void;
}

export function EventImageView({
  src,
  alt,
  focus,
  borderRadius = '12px',
  imgRef,
  onError,
}: EventImageViewProps) {
  const x = focus?.x ?? 50;
  const y = focus?.y ?? 50;
  const zoom = focus?.zoom ?? 1;

  return (
    <div
      style={{
        width: '100%',
        aspectRatio: '2 / 1',
        overflow: 'hidden',
        borderRadius,
        background: '#080b11',
      }}
    >
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        draggable={false}
        onError={onError}
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          objectFit: 'cover',
          objectPosition: `${x}% ${y}%`,
          transform: `scale(${zoom})`,
          transformOrigin: `${x}% ${y}%`,
        }}
      />
    </div>
  );
}
