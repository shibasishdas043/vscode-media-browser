import React, { memo } from 'react';
import { MediaItem } from '../../types';
import { MediaCard } from './MediaCard';

interface MediaGridProps {
  items: MediaItem[];
  gridSize: number;
  checkerboard: boolean;
  fitMode: 'cover' | 'contain';
  onOpenLightbox: (item: MediaItem) => void;
}

export const MediaGrid: React.FC<MediaGridProps> = memo(({
  items,
  gridSize,
  checkerboard,
  fitMode,
  onOpenLightbox,
}) => {
  return (
    <div
      className="media-grid"
      style={{ '--grid-size': `${gridSize}px` } as React.CSSProperties}
    >
      {items.map((item) => (
        <MediaCard
          key={item.id}
          item={item}
          checkerboard={checkerboard}
          fitMode={fitMode}
          onOpenLightbox={onOpenLightbox}
        />
      ))}
    </div>
  );
});

MediaGrid.displayName = 'MediaGrid';
