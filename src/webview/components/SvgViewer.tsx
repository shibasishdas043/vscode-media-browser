import React, { useState, useEffect } from 'react';
import { Copy, Check, Eye, Code, Grid, Sun, Moon } from 'lucide-react';
import { MediaItem } from '../../types';
import { vscode } from '../vscode';

interface SvgViewerProps {
  item: MediaItem;
  svgCode?: string;
}

export const SvgViewer: React.FC<SvgViewerProps> = ({ item, svgCode }) => {
  const [activeTab, setActiveTab] = useState<'visual' | 'code'>('visual');
  const [bgMode, setBgMode] = useState<'checker' | 'dark' | 'light'>('checker');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // Request SVG content from extension host
    vscode.postMessage({
      type: 'getSvgContent',
      path: item.path,
    });
  }, [item.path]);

  const copySvg = () => {
    if (svgCode) {
      vscode.postMessage({
        type: 'copyToClipboard',
        text: svgCode,
        message: 'Copied SVG XML code to clipboard',
      });
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
      }}
    >
      {/* Top SVG Bar */}
      <div
        style={{
          position: 'absolute',
          top: 16,
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          background: 'rgba(15, 15, 24, 0.88)',
          backdropFilter: 'blur(10px)',
          padding: '6px 14px',
          borderRadius: 'var(--mb-radius-xl)',
          border: '1px solid rgba(255, 255, 255, 0.15)',
          zIndex: 30,
        }}
      >
        <div style={{ display: 'flex', gap: 4 }}>
          <button
            className={`btn-icon ${activeTab === 'visual' ? 'active' : ''}`}
            onClick={() => setActiveTab('visual')}
            title="Visual Vector Preview"
          >
            <Eye size={14} />
          </button>
          <button
            className={`btn-icon ${activeTab === 'code' ? 'active' : ''}`}
            onClick={() => setActiveTab('code')}
            title="Inspect SVG Source Code"
          >
            <Code size={14} />
          </button>
        </div>

        {activeTab === 'visual' && (
          <>
            <div style={{ width: 1, height: 16, background: 'rgba(255,255,255,0.2)', margin: '0 4px' }} />
            <button
              className={`btn-icon ${bgMode === 'checker' ? 'active' : ''}`}
              onClick={() => setBgMode('checker')}
              title="Checkerboard Background"
            >
              <Grid size={14} />
            </button>
            <button
              className={`btn-icon ${bgMode === 'dark' ? 'active' : ''}`}
              onClick={() => setBgMode('dark')}
              title="Dark Background"
            >
              <Moon size={14} />
            </button>
            <button
              className={`btn-icon ${bgMode === 'light' ? 'active' : ''}`}
              onClick={() => setBgMode('light')}
              title="Light Background"
            >
              <Sun size={14} />
            </button>
          </>
        )}

        {svgCode && (
          <>
            <div style={{ width: 1, height: 16, background: 'rgba(255,255,255,0.2)', margin: '0 4px' }} />
            <button className="btn btn-secondary" onClick={copySvg} style={{ padding: '4px 8px', fontSize: 11 }}>
              {copied ? <Check size={13} color="#34d399" /> : <Copy size={13} />}
              <span>{copied ? 'Copied' : 'Copy SVG'}</span>
            </button>
          </>
        )}
      </div>

      {/* Main Area */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'auto',
          padding: 40,
        }}
      >
        {activeTab === 'visual' ? (
          <div
            className={
              bgMode === 'checker'
                ? 'checkerboard-bg'
                : bgMode === 'light'
                ? 'checkerboard-bg-light'
                : ''
            }
            style={{
              padding: 24,
              borderRadius: 12,
              backgroundColor: bgMode === 'dark' ? '#111' : bgMode === 'light' ? '#fff' : undefined,
              boxShadow: '0 10px 40px rgba(0,0,0,0.5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <img
              src={item.webviewUri}
              alt={item.name}
              style={{
                maxWidth: '75vw',
                maxHeight: '65vh',
                display: 'block',
              }}
            />
          </div>
        ) : (
          <div
            style={{
              width: '90%',
              maxWidth: 800,
              maxHeight: '70vh',
              overflow: 'auto',
              background: 'rgba(10, 10, 16, 0.95)',
              padding: 20,
              borderRadius: 8,
              border: '1px solid rgba(255,255,255,0.1)',
              fontFamily: 'monospace',
              fontSize: 12,
              lineHeight: 1.6,
              color: '#34d399',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-all',
              userSelect: 'text',
              WebkitUserSelect: 'text',
            }}
          >
            {svgCode || 'Loading SVG XML...'}
          </div>
        )}
      </div>
    </div>
  );
};

