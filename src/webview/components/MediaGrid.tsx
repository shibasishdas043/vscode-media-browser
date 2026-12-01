import React, { memo, useRef, useEffect } from 'react';
import { MediaItem, ViewLayoutMode } from '../../types';
import { MediaCard } from './MediaCard';
import { useVirtualGrid } from '../hooks/useVirtualizer';
import { getViewLayoutOption } from './ViewMenu';

interface MediaGridProps {
  items: MediaItem[];
  viewLayout: ViewLayoutMode;
  checkerboard: boolean;
  fitMode: 'cover' | 'contain';
  scrollContainerRef: React.RefObject<HTMLElement | null>;
  gridRef?: React.RefObject<HTMLDivElement | null>;
  onOpenLightbox: (item: MediaItem) => void;
}

export const MediaGrid: React.FC<MediaGridProps> = memo(({
  items,
  viewLayout,
  checkerboard,
  fitMode,
  scrollContainerRef,
  gridRef,
  onOpenLightbox,
}) => {
  const internalRef = useRef<HTMLDivElement | null>(null);
  const containerRef = gridRef ?? internalRef;

  const layoutOpt = getViewLayoutOption(viewLayout);
  const gap = layoutOpt.gap;

  const {
    columns,
    cardHeight,
    rowPitch,
    startRow,
    endRow,
    visibleStartRow,
    visibleEndRow,
    totalHeight,
    resetScroll,
  } = useVirtualGrid(
    scrollContainerRef,
    containerRef,
    items.length,
    layoutOpt.gridMinWidth ?? 180,
    gap,
    layoutOpt.detailsHeight ?? 52,
    2,
    layoutOpt.fixedHeight,
    layoutOpt.singleColumn
  );

  // Reset scroll to top when items list or layout mode changes
  const prevItemsRef = useRef<MediaItem[]>(items);
  const prevLayoutRef = useRef<ViewLayoutMode>(viewLayout);
  useEffect(() => {
    if (prevItemsRef.current !== items || prevLayoutRef.current !== viewLayout) {
      prevItemsRef.current = items;
      prevLayoutRef.current = viewLayout;
      resetScroll();
    }
  }, [items, viewLayout, resetScroll]);

  const rows: React.ReactNode[] = [];
  if (endRow >= startRow) {
    for (let r = startRow; r <= endRow; r++) {
      const sliceStart = r * columns;
      const sliceEnd = Math.min(sliceStart + columns, items.length);
      const rowItems = items.slice(sliceStart, sliceEnd);
      const isVisibleRow = r >= visibleStartRow && r <= visibleEndRow;

      rows.push(
        <div
          key={`row-${r}`}
          className="media-grid-row"
          style={{
            height: cardHeight,
            transform: `translate3d(0, ${r * rowPitch}px, 0)`,
            gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            gap: `${gap}px`,
          }}
        >
          {rowItems.map((item, idx) => (
            <MediaCard
              key={item.id}
              item={item}
              viewLayout={viewLayout}
              orderIndex={sliceStart + idx}
              isPriority={isVisibleRow}
              checkerboard={checkerboard}
              fitMode={fitMode}
              onOpenLightbox={onOpenLightbox}
            />
          ))}
        </div>
      );
    }
  }

  return (
    <div
      ref={containerRef}
      className={`media-grid-virtual layout-${viewLayout}`}
      style={{ height: totalHeight }}
    >
      {rows}
    </div>
  );
});

MediaGrid.displayName = 'MediaGrid';
