import React, { useState, useEffect } from 'react';
import { Type } from 'lucide-react';
import { MediaItem } from '../../types';
import { registerDynamicFontFace } from '../utils/typography';

interface FontViewerProps {
  item: MediaItem;
}

export const FontViewer: React.FC<FontViewerProps> = ({ item }) => {
  const [fontSize, setFontSize] = useState(36);
  const [sampleText, setSampleText] = useState(
    'The quick brown fox jumps over the lazy dog'
  );

  // Ensure font face is registered even if opened without mounting its grid card first
  useEffect(() => {
    registerDynamicFontFace(item.id, item.webviewUri);
  }, [item.id, item.webviewUri]);

  const fontStyleFamily = `Font_${item.id.replace(/[^a-zA-Z0-9]/g, '_')}`;

  const uppercase = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const lowercase = 'abcdefghijklmnopqrstuvwxyz';
  const numbers = '0123456789';
  const symbols = '!@#$%^&*()_+-=[]{}|;:,.<>?/~`';

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '24px 32px',
        overflowY: 'auto',
        gap: 24,
      }}
    >
      {/* Font Control Bar */}
      <div
        style={{
          width: '100%',
          maxWidth: 780,
          background: '#131622',
          padding: '12px 18px',
          borderRadius: 6,
          border: '1px solid rgba(255, 255, 255, 0.1)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Type size={16} color="#cbd5e1" />
          <span style={{ fontWeight: 600, fontSize: 13, color: '#f1f5f9' }}>
            {item.name}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 11, opacity: 0.7 }}>Size: {fontSize}px</span>
          <input
            type="range"
            min={14}
            max={96}
            step={2}
            value={fontSize}
            onChange={(e) => setFontSize(Number(e.target.value))}
            style={{ width: 120, cursor: 'pointer' }}
          />
        </div>
      </div>

      {/* Interactive Editable Typography Tester */}
      <div
        style={{
          width: '100%',
          maxWidth: 780,
          background: 'rgba(20, 20, 30, 0.6)',
          borderRadius: 'var(--mb-radius-lg)',
          border: '1px solid var(--mb-border)',
          padding: 24,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <span style={{ fontSize: 11, opacity: 0.5, fontWeight: 600, textTransform: 'uppercase' }}>
          Interactive Font Tester (Editable)
        </span>
        <textarea
          value={sampleText}
          onChange={(e) => setSampleText(e.target.value)}
          rows={3}
          style={{
            width: '100%',
            background: 'transparent',
            border: 'none',
            outline: 'none',
            color: 'var(--mb-fg)',
            fontFamily: fontStyleFamily,
            fontSize: `${fontSize}px`,
            lineHeight: 1.25,
            resize: 'none',
          }}
          placeholder="Type here to test typography..."
        />
      </div>

      {/* Font Specimen Characters */}
      <div
        style={{
          width: '100%',
          maxWidth: 780,
          background: 'rgba(20, 20, 30, 0.6)',
          borderRadius: 'var(--mb-radius-lg)',
          border: '1px solid var(--mb-border)',
          padding: 24,
          display: 'flex',
          flexDirection: 'column',
          gap: 20,
        }}
      >
        <div>
          <div style={{ fontSize: 11, opacity: 0.5, marginBottom: 8, fontWeight: 600 }}>
            UPPERCASE
          </div>
          <div style={{ fontFamily: fontStyleFamily, fontSize: 22, letterSpacing: 2 }}>
            {uppercase}
          </div>
        </div>

        <div>
          <div style={{ fontSize: 11, opacity: 0.5, marginBottom: 8, fontWeight: 600 }}>
            LOWERCASE
          </div>
          <div style={{ fontFamily: fontStyleFamily, fontSize: 22, letterSpacing: 2 }}>
            {lowercase}
          </div>
        </div>

        <div>
          <div style={{ fontSize: 11, opacity: 0.5, marginBottom: 8, fontWeight: 600 }}>
            NUMERALS
          </div>
          <div style={{ fontFamily: fontStyleFamily, fontSize: 22, letterSpacing: 2 }}>
            {numbers}
          </div>
        </div>

        <div>
          <div style={{ fontSize: 11, opacity: 0.5, marginBottom: 8, fontWeight: 600 }}>
            SYMBOLS & PUNCTUATION
          </div>
          <div style={{ fontFamily: fontStyleFamily, fontSize: 22, letterSpacing: 2 }}>
            {symbols}
          </div>
        </div>
      </div>
    </div>
  );
};

