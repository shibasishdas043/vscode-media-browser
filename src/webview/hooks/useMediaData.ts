import { useState, useEffect, useCallback, useRef } from 'react';
import {
  ExtensionToWebviewMessage,
  InitialExtensionConfig,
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
  isSameFolderPath,
} from '../utils/folderHistory';

const MAX_SVG_CACHE_ENTRIES = 32;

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
  const [initialConfig, setInitialConfig] = useState<InitialExtensionConfig | null>(null);
  const [syncedRecursive, setSyncedRecursive] = useState<boolean | undefined>(undefined);
  const [historyState, setHistoryState] = useState<FolderHistoryState>(() =>
    createInitialFolderHistory()
  );
  const [anchoredRoot, setAnchoredRoot] = useState<AnchoredRootState>(() =>
    createInitialAnchoredRoot()
  );
  const currentFolderRef = useRef<string>('');
  const latestScanIdRef = useRef<number>(0);
  const historyRef = useRef<FolderHistoryState>(historyState);
  const pendingHistoryRollbackRef = useRef<FolderHistoryState | null>(null);
  const anchoredRootRef = useRef<AnchoredRootState>(anchoredRoot);

  useEffect(() => {
    const handleMessage = (event: MessageEvent<ExtensionToWebviewMessage>) => {
      const message = event.data;
      switch (message.type) {
        case 'scanProgress': {
          if (message.scanId < latestScanIdRef.current) break;
          latestScanIdRef.current = message.scanId;
          setScanProgressCount(message.count);
          break;
        }
        case 'scanResult': {
          if (message.scanId < latestScanIdRef.current) break;
          latestScanIdRef.current = message.scanId;
          pendingHistoryRollbackRef.current = null;

          if (currentFolderRef.current && !isSameFolderPath(currentFolderRef.current, message.folder)) {
            thumbnailManager.clearAll();
            setSvgCodes({});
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
          if (message.defaultConfig) {
            setInitialConfig((prev) => prev ?? message.defaultConfig ?? null);
          }
          if (typeof message.recursive === 'boolean') {
            setSyncedRecursive(message.recursive);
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
          setSvgCodes((prev) => {
            const next: Record<string, string> = {};
            const keys = Object.keys(prev);
            const start = Math.max(0, keys.length - (MAX_SVG_CACHE_ENTRIES - 1));
            for (let i = start; i < keys.length; i++) {
              const k = keys[i];
              if (k !== message.path) {
                next[k] = prev[k];
              }
            }
            next[message.path] = message.content;
            return next;
          });
          break;
        }
        case 'subfoldersResult': {
          if (isSameFolderPath(message.parentPath, currentFolderRef.current)) {
            setSubfolders(message.subfolders);
          }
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
          if (pendingHistoryRollbackRef.current) {
            const prev = pendingHistoryRollbackRef.current;
            pendingHistoryRollbackRef.current = null;
            historyRef.current = prev;
            setHistoryState(prev);
          }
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

  const postScan = useCallback((targetFolder: string, recursive: boolean) => {
    setLoading(true);
    setScanProgressCount(0);
    vscode.postMessage({
      type: 'scanFolder',
      folderPath: targetFolder,
      recursive,
      navigationMode: 'preserve',
    });
  }, []);

  const rescan = useCallback(
    (targetFolder: string, recursive: boolean) => {
      pendingHistoryRollbackRef.current = null;
      postScan(targetFolder, recursive);
    },
    [postScan]
  );

  const stepHistory = useCallback(
    (delta: -1 | 1, recursive: boolean) => {
      const { nextState, targetFolder } = stepFolderHistory(historyRef.current, delta);
      if (!targetFolder) return;
      pendingHistoryRollbackRef.current = historyRef.current;
      historyRef.current = nextState;
      setHistoryState(nextState);
      postScan(targetFolder, recursive);
    },
    [postScan]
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
    initialConfig,
    syncedRecursive,
    rescan,
    canGoBack,
    canGoForward,
    backFolderName,
    forwardFolderName,
    goBack,
    goForward,
  };
}
