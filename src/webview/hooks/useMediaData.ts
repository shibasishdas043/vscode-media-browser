import { useState, useEffect, useCallback } from 'react';
import {
  ExtensionToWebviewMessage,
  MediaItem,
  MediaStats,
  SubfolderInfo,
} from '../../types';
import { vscode } from '../vscode';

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
  const [svgCodes, setSvgCodes] = useState<Record<string, string>>({});

  useEffect(() => {
    const handleMessage = (event: MessageEvent<ExtensionToWebviewMessage>) => {
      const message = event.data;
      switch (message.type) {
        case 'scanResult': {
          setFolder(message.folder);
          setFolderName(message.folderName);
          setItems(message.items);
          setSubfolders(message.subfolders);
          setStats(message.stats);
          setWorkspaceFolders(message.workspaceFolders);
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
      }
    };

    window.addEventListener('message', handleMessage);
    vscode.postMessage({ type: 'ready' });

    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const rescan = useCallback((targetFolder: string, recursive: boolean) => {
    setLoading(true);
    vscode.postMessage({
      type: 'scanFolder',
      folderPath: targetFolder,
      recursive,
    });
  }, []);

  return {
    folder,
    folderName,
    items,
    subfolders,
    workspaceFolders,
    stats,
    loading,
    svgCodes,
    rescan,
  };
}

