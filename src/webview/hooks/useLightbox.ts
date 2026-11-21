import { useState, useMemo, useCallback } from 'react';
import { MediaItem } from '../../types';

export function useLightbox(filteredItems: MediaItem[]) {
  const [lightboxItem, setLightboxItem] = useState<MediaItem | null>(null);

  const currentIndex = useMemo(() => {
    if (!lightboxItem) return -1;
    return filteredItems.findIndex((it) => it.id === lightboxItem.id);
  }, [lightboxItem, filteredItems]);

  const handleNext = useCallback(() => {
    if (filteredItems.length === 0 || currentIndex === -1) return;
    const nextIdx = (currentIndex + 1) % filteredItems.length;
    setLightboxItem(filteredItems[nextIdx]);
  }, [currentIndex, filteredItems]);

  const handlePrev = useCallback(() => {
    if (filteredItems.length === 0 || currentIndex === -1) return;
    const prevIdx = (currentIndex - 1 + filteredItems.length) % filteredItems.length;
    setLightboxItem(filteredItems[prevIdx]);
  }, [currentIndex, filteredItems]);

  const openItem = useCallback((item: MediaItem) => {
    setLightboxItem(item);
  }, []);

  const close = useCallback(() => {
    setLightboxItem(null);
  }, []);

  return {
    lightboxItem,
    currentIndex,
    openItem,
    close,
    handleNext,
    handlePrev,
  };
}

