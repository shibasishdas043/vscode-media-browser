import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { MediaItem } from '../../types';

export function useLightbox(filteredItems: MediaItem[]) {
  const [lightboxItem, setLightboxItem] = useState<MediaItem | null>(null);

  const currentIndex = useMemo(() => {
    if (!lightboxItem) return -1;
    const byId = filteredItems.findIndex((it) => it.id === lightboxItem.id);
    if (byId !== -1) return byId;
    return filteredItems.findIndex((it) => it.path === lightboxItem.path);
  }, [lightboxItem, filteredItems]);

  // Keep lightbox item synced after in-place file edits, and close cleanly if deleted/filtered out
  useEffect(() => {
    if (!lightboxItem) return;
    if (currentIndex === -1) {
      setLightboxItem(null);
      return;
    }
    const matched = filteredItems[currentIndex];
    if (matched && matched.id !== lightboxItem.id) {
      setLightboxItem(matched);
    }
  }, [lightboxItem, currentIndex, filteredItems]);

  const currentIndexRef = useRef<number>(-1);
  currentIndexRef.current = currentIndex;

  const prevItem = useMemo(() => {
    if (filteredItems.length <= 1 || currentIndex === -1) return null;
    const prevIdx = (currentIndex - 1 + filteredItems.length) % filteredItems.length;
    return filteredItems[prevIdx];
  }, [currentIndex, filteredItems]);

  const nextItem = useMemo(() => {
    if (filteredItems.length <= 1 || currentIndex === -1) return null;
    const nextIdx = (currentIndex + 1) % filteredItems.length;
    return filteredItems[nextIdx];
  }, [currentIndex, filteredItems]);

  const handleNext = useCallback(() => {
    const idx = currentIndexRef.current;
    if (filteredItems.length === 0 || idx === -1) return;
    const nextIdx = (idx + 1) % filteredItems.length;
    setLightboxItem(filteredItems[nextIdx]);
  }, [filteredItems]);

  const handlePrev = useCallback(() => {
    const idx = currentIndexRef.current;
    if (filteredItems.length === 0 || idx === -1) return;
    const prevIdx = (idx - 1 + filteredItems.length) % filteredItems.length;
    setLightboxItem(filteredItems[prevIdx]);
  }, [filteredItems]);

  const openItem = useCallback((item: MediaItem) => {
    setLightboxItem(item);
  }, []);

  const close = useCallback(() => {
    setLightboxItem(null);
  }, []);

  return {
    lightboxItem,
    currentIndex,
    prevItem,
    nextItem,
    openItem,
    close,
    handleNext,
    handlePrev,
  };
}
