import { useState, useEffect, useCallback, useRef } from 'react';
import {
  ExtensionToWebviewMessage,
  MediaItem,
  MediaStats,
  SubfolderInfo,
} from '../../types';
import { vscode } from '../vscode';
import { thumbnailManager } from '../utils/thumbnailManager';
import {
  FolderHistoryState,
  AnchoredRootState,
  createInitialFolderHistory,
  createInitialAnchoredRoot,
  recordFolderVisit,
  updateAnchoredRoot,
  stepFolderHistory,
  canGoBack as canStepBack,
  canGoForward as canStepForward,
  getBackFolder,
  getForwardFolder,
  getFolderDisplayName,
} from '../utils/folderHistory';

const initialStats: MediaStats = {
  totalCount: 0,
  totalSize: 0,
  formattedTotalSize: '0 B',
  countsByType: {
    image: 0,
    video: 0,
    audio: 0,
    svg: 0,
    font: 0,
    '3d': 0,
    other: 0,
  },
};

export function useMediaData() {
  const [folder, setFolder] = useState<string>('');
  const [folderName, setFolderName] = useState<string>('');
  const [items, setItems] = useState<MediaItem[]>([]);
  const [subfolders, setSubfolders] = useState<SubfolderInfo[]>([]);
  const [workspaceFolders, setWorkspaceFolders] = useState<{ name: string; path: string }[]>([]);
  const [stats, setStats] = useState<MediaStats>(initialStats);
  const [loading, setLoading] = useState<boolean>(true);
  const [scanProgressCount, setScanProgressCount] = useState<number>(0);
  const [svgCodes, setSvgCodes] = useState<Record<string, string>>({});
  const [historyState, setHistoryState] = useState<FolderHistoryState>(() =>
    createInitialFolderHistory()
  );
  const [anchoredRoot, setAnchoredRoot] = useState<AnchoredRootState>(() =>
    createInitialAnchoredRoot()
  );
  const currentFolderRef = useRef<string>('');
  const historyRef = useRef<FolderHistoryState>(historyState);
  const anchoredRootRef = useRef<AnchoredRootState>(anchoredRoot);

  useEffect(() => {
    const handleMessage = (event: MessageEvent<ExtensionToWebviewMessage>) => {
      const message = event.data;
      switch (message.type) {
        case 'scanProgress': {
          setScanProgressCount(message.count);
          break;
        }
        case 'scanResult': {
          if (currentFolderRef.current && currentFolderRef.current !== message.folder) {
            thumbnailManager.clearAll();
          }
          currentFolderRef.current = message.folder;
          const isRootReset = Boolean(message.isExplicitRoot);
          const nextHistory = recordFolderVisit(
            historyRef.current,
            message.folder,
            isRootReset
          );
          if (nextHistory !== historyRef.current) {
            historyRef.current = nextHistory;
            setHistoryState(nextHistory);
          }
          const nextAnchor = updateAnchoredRoot(
            anchoredRootRef.current,
            message.folder,
            message.subfolders,
            isRootReset
          );
          if (nextAnchor !== anchoredRootRef.current) {
            anchoredRootRef.current = nextAnchor;
            setAnchoredRoot(nextAnchor);
          }
          setFolder(message.folder);
          setFolderName(message.folderName);
          setItems(message.items);
          setSubfolders(message.subfolders);
          setStats(message.stats);
          setWorkspaceFolders(message.workspaceFolders);
          setScanProgressCount(0);
          setLoading(false);
          break;
        }
        case 'svgContent': {
          setSvgCodes((prev) => ({
            ...prev,
            [message.path]: message.content,
          }));
          break;
        }
        case 'subfoldersResult': {
          setSubfolders(message.subfolders);
          break;
        }
        case 'visibilityChanged': {
          if (!message.visible) {
            thumbnailManager.trimIdleMemory();
          }
          break;
        }
        case 'cacheCleared': {
          thumbnailManager.clearAll();
          break;
        }
        case 'imageFallbackData': {
          thumbnailManager.handleFallbackData(message);
          break;
        }
        case 'error': {
          setLoading(false);
          setScanProgressCount(0);
          break;
        }
      }
    };

    window.addEventListener('message', handleMessage);
    vscode.postMessage({ type: 'ready' });

    return () => {
      window.removeEventListener('message', handleMessage);
      thumbnailManager.clearAll();
    };
  }, []);

  const rescan = useCallback((targetFolder: string, recursive: boolean) => {
    setLoading(true);
    setScanProgressCount(0);
    vscode.postMessage({
      type: 'scanFolder',
      folderPath: targetFolder,
      recursive,
      navigationMode: 'preserve',
    });
  }, []);

  const stepHistory = useCallback(
    (delta: -1 | 1, recursive: boolean) => {
      const { nextState, targetFolder } = stepFolderHistory(historyRef.current, delta);
      if (!targetFolder) return;
      historyRef.current = nextState;
      setHistoryState(nextState);
      rescan(targetFolder, recursive);
    },
    [rescan]
  );

  const goBack = useCallback(
    (recursive: boolean) => {
      stepHistory(-1, recursive);
    },
    [stepHistory]
  );

  const goForward = useCallback(
    (recursive: boolean) => {
      stepHistory(1, recursive);
    },
    [stepHistory]
  );

  const canGoBack = canStepBack(historyState);
  const canGoForward = canStepForward(historyState);
  const backFolderName = getFolderDisplayName(getBackFolder(historyState));
  const forwardFolderName = getFolderDisplayName(getForwardFolder(historyState));

  return {
    folder,
    folderName,
    items,
    subfolders,
    anchorRootFolder: anchoredRoot.rootFolder,
    anchorSubfolders: anchoredRoot.subfolders,
    workspaceFolders,
    stats,
    loading,
    scanProgressCount,
    svgCodes,
    rescan,
    canGoBack,
    canGoForward,
    backFolderName,
    forwardFolderName,
    goBack,
    goForward,
  };
}
