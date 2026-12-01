import { useState, useEffect, useCallback, useRef } from 'react';
import { MediaItem } from '../../types';
import { thumbnailManager, ResolvedThumbnail } from '../utils/thumbnailManager';

export function useThumbnail(item: MediaItem, orderIndex = 0, isPriority = true) {
  const [resolved, setResolved] = useState<ResolvedThumbnail | null>(() =>
    thumbnailManager.getImmediate(item)
  );
  const [bypassedError, setBypassedError] = useState(false);

  const orderRef = useRef(orderIndex);
  const priorityRef = useRef(isPriority);
  orderRef.current = orderIndex;
  priorityRef.current = isPriority;

  useEffect(() => {
    setBypassedError(false);
    const immediate = thumbnailManager.getImmediate(item);
    setResolved(immediate);

    if (item.type !== 'image') {
      return;
    }

    const release = thumbnailManager.retain(
      item,
      (res) => {
        setResolved(res);
      },
      orderRef.current,
      priorityRef.current
    );

    return () => {
      release();
    };
  }, [item]);

  useEffect(() => {
    if (item.type === 'image') {
      thumbnailManager.updatePriority(item.id, orderIndex, isPriority);
    }
  }, [item.id, item.type, orderIndex, isPriority]);

  const handleThumbError = useCallback(() => {
    if (resolved?.isCachedThumb && !bypassedError) {
      setBypassedError(true);
      thumbnailManager.invalidateDiskEntry(item);
      setResolved({
        src: item.webviewUri,
        width: item.width,
        height: item.height,
        isCachedThumb: false,
      });
      return true;
    }
    return false;
  }, [resolved, bypassedError, item]);

  return {
    thumbSrc: resolved?.src ?? null,
    thumbWidth: resolved?.width ?? item.width,
    thumbHeight: resolved?.height ?? item.height,
    handleThumbError,
  };
}
