import { useState, useEffect, useLayoutEffect, useCallback, RefObject } from 'react';

export interface GridMetrics {
  columns: number;
  cardWidth: number;
  cardHeight: number;
  rowPitch: number;
}

export interface VisibleRange {
  startIndex: number;
  endIndex: number;
  totalHeight: number;
}

export function computeGridMetrics(
  containerWidth: number,
  minCardWidth: number,
  gap: number,
  detailsHeight: number,
  fixedCardHeight?: number,
  singleColumn?: boolean
): GridMetrics {
  const safeWidth = Math.max(containerWidth, minCardWidth);
  const columns = singleColumn
    ? 1
    : Math.max(1, Math.floor((safeWidth + gap) / (minCardWidth + gap)));
  const cardWidth = (safeWidth - gap * (columns - 1)) / columns;
  let cardHeight: number;
  if (typeof fixedCardHeight === 'number' && fixedCardHeight > 0) {
    cardHeight = fixedCardHeight;
  } else {
    const innerThumbWidth = Math.max(1, cardWidth - 2);
    const thumbHeight = (innerThumbWidth * 10) / 16;
    cardHeight = Math.ceil(thumbHeight + detailsHeight + 2);
  }
  const rowPitch = cardHeight + gap;

  return {
    columns,
    cardWidth,
    cardHeight,
    rowPitch,
  };
}

export function computeGridVisibleRows(
  scrollTop: number,
  viewportHeight: number,
  itemCount: number,
  columns: number,
  rowPitch: number,
  gap: number,
  overscanRows: number
): {
  startRow: number;
  endRow: number;
  visibleStartRow: number;
  visibleEndRow: number;
  totalRows: number;
  totalHeight: number;
} {
  if (itemCount <= 0 || columns <= 0) {
    return {
      startRow: 0,
      endRow: -1,
      visibleStartRow: 0,
      visibleEndRow: -1,
      totalRows: 0,
      totalHeight: 0,
    };
  }

  const totalRows = Math.ceil(itemCount / columns);
  const totalHeight = Math.max(0, totalRows * rowPitch - gap);
  const safeViewport = Math.max(viewportHeight, rowPitch);

  const visibleStartRow = Math.min(totalRows - 1, Math.floor(Math.max(0, scrollTop) / rowPitch));
  const visibleEndRow = Math.min(
    totalRows - 1,
    Math.floor(Math.max(0, scrollTop + safeViewport) / rowPitch)
  );

  const startRow = Math.max(0, visibleStartRow - overscanRows);
  const endRow = Math.min(totalRows - 1, visibleEndRow + overscanRows);

  return { startRow, endRow, visibleStartRow, visibleEndRow, totalRows, totalHeight };
}

export function computeListVisibleRange(
  scrollTop: number,
  viewportHeight: number,
  itemCount: number,
  rowHeight: number,
  headerHeight: number,
  overscanRows: number
): {
  startIndex: number;
  endIndex: number;
  visibleStartIndex: number;
  visibleEndIndex: number;
  topPad: number;
  bottomPad: number;
} {
  if (itemCount <= 0) {
    return {
      startIndex: 0,
      endIndex: -1,
      visibleStartIndex: 0,
      visibleEndIndex: -1,
      topPad: 0,
      bottomPad: 0,
    };
  }

  const effectiveScrollTop = Math.max(0, scrollTop - headerHeight);
  const safeViewport = Math.max(viewportHeight, rowHeight * 4);

  const visibleStartIndex = Math.min(itemCount - 1, Math.floor(effectiveScrollTop / rowHeight));
  const visibleEndIndex = Math.min(
    itemCount - 1,
    Math.floor((effectiveScrollTop + safeViewport) / rowHeight)
  );

  const startIndex = Math.max(0, visibleStartIndex - overscanRows);
  const endIndex = Math.min(itemCount - 1, visibleEndIndex + overscanRows);

  const topPad = startIndex * rowHeight;
  const bottomPad = Math.max(0, (itemCount - 1 - endIndex) * rowHeight);

  return {
    startIndex,
    endIndex,
    visibleStartIndex,
    visibleEndIndex,
    topPad,
    bottomPad,
  };
}

export function useVirtualGrid(
  scrollContainerRef: RefObject<HTMLElement | null>,
  widthMeasureRef: RefObject<HTMLElement | null>,
  itemCount: number,
  minCardWidth: number,
  gap = 14,
  detailsHeight = 52,
  overscanRows = 2,
  fixedCardHeight?: number,
  singleColumn?: boolean
) {
  const [containerWidth, setContainerWidth] = useState<number>(900);
  const [viewportHeight, setViewportHeight] = useState<number>(700);
  const [scrollTop, setScrollTop] = useState<number>(0);

  useLayoutEffect(() => {
    const measureEl = widthMeasureRef.current;
    const scrollEl = scrollContainerRef.current;
    if (!measureEl && !scrollEl) return;

    const updateSizes = () => {
      if (widthMeasureRef.current) {
        const w = widthMeasureRef.current.clientWidth;
        if (w > 0) setContainerWidth((prev) => (prev === w ? prev : w));
      }
      if (scrollContainerRef.current) {
        const h = scrollContainerRef.current.clientHeight;
        if (h > 0) setViewportHeight((prev) => (prev === h ? prev : h));
      }
    };

    updateSizes();

    const observer = new ResizeObserver(() => {
      updateSizes();
    });
    if (measureEl) observer.observe(measureEl);
    if (scrollEl) observer.observe(scrollEl);

    return () => observer.disconnect();
  }, [scrollContainerRef, widthMeasureRef]);

  const metrics = computeGridMetrics(
    containerWidth,
    minCardWidth,
    gap,
    detailsHeight,
    fixedCardHeight,
    singleColumn
  );

  useLayoutEffect(() => {
    const scrollEl = scrollContainerRef.current;
    if (!scrollEl) return;

    let rafId = 0;
    const safePitch = Math.max(1, metrics.rowPitch);
    const syncScroll = () => {
      rafId = 0;
      const nextTop = scrollEl.scrollTop;
      setScrollTop((prev) => {
        const prevRow = Math.floor(prev / safePitch);
        const nextRow = Math.floor(nextTop / safePitch);
        // Only trigger React state update when crossing a row boundary
        return prevRow === nextRow ? prev : nextTop;
      });
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(syncScroll);
    };

    setScrollTop(scrollEl.scrollTop);
    scrollEl.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      scrollEl.removeEventListener('scroll', onScroll);
    };
  }, [scrollContainerRef, metrics.rowPitch]);

  const resetScroll = useCallback(() => {
    if (scrollContainerRef.current && scrollContainerRef.current.scrollTop !== 0) {
      scrollContainerRef.current.scrollTop = 0;
    }
    setScrollTop(0);
  }, [scrollContainerRef]);

  const range = computeGridVisibleRows(
    scrollTop,
    viewportHeight,
    itemCount,
    metrics.columns,
    metrics.rowPitch,
    gap,
    overscanRows
  );

  return {
    ...metrics,
    ...range,
    resetScroll,
  };
}

export function useVirtualList(
  scrollContainerRef: RefObject<HTMLElement | null>,
  itemCount: number,
  rowHeight = 53,
  headerHeight = 36,
  overscanRows = 10
) {
  const [viewportHeight, setViewportHeight] = useState<number>(700);
  const [scrollTop, setScrollTop] = useState<number>(0);

  useLayoutEffect(() => {
    const scrollEl = scrollContainerRef.current;
    if (!scrollEl) return;

    const updateHeight = () => {
      const h = scrollEl.clientHeight;
      if (h > 0) setViewportHeight((prev) => (prev === h ? prev : h));
    };

    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(scrollEl);
    return () => observer.disconnect();
  }, [scrollContainerRef]);

  useLayoutEffect(() => {
    const scrollEl = scrollContainerRef.current;
    if (!scrollEl) return;

    let rafId = 0;
    const safeRowHeight = Math.max(1, rowHeight);
    const syncScroll = () => {
      rafId = 0;
      const nextTop = scrollEl.scrollTop;
      setScrollTop((prev) => {
        const prevIdx = Math.floor(prev / safeRowHeight);
        const nextIdx = Math.floor(nextTop / safeRowHeight);
        return prevIdx === nextIdx ? prev : nextTop;
      });
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(syncScroll);
    };

    setScrollTop(scrollEl.scrollTop);
    scrollEl.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      scrollEl.removeEventListener('scroll', onScroll);
    };
  }, [scrollContainerRef, rowHeight]);

  return computeListVisibleRange(
    scrollTop,
    viewportHeight,
    itemCount,
    rowHeight,
    headerHeight,
    overscanRows
  );
}
