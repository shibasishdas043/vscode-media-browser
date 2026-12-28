export function registerDynamicFontFace(fontId: string, fontUri: string): string {
  const safeId = fontId.replace(/[^a-zA-Z0-9]/g, '_');
  const fontName = `Font_${safeId}`;
  const styleId = `style_${fontName}`;

  if (!document.getElementById(styleId)) {
    const safeUrl = fontUri.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `@font-face { font-family: '${fontName}'; src: url('${safeUrl}'); }`;
    document.head.appendChild(style);
  }

  return fontName;
}

