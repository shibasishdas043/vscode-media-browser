const fs = require('fs');
const path = require('path');

const sampleDir = path.join(__dirname, '..', 'sample-media');
const subDirImages = path.join(sampleDir, 'images');
const subDirIcons = path.join(sampleDir, 'icons');
const subDirAudio = path.join(sampleDir, 'audio');
const subDirModels = path.join(sampleDir, '3d_models');

[sampleDir, subDirImages, subDirIcons, subDirAudio, subDirModels].forEach((d) => {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
});

// 1. Generate SVGs
const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
  <defs>
    <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#89b4fa;stop-opacity:1" />
      <stop offset="100%" style="stop-color:#cba6f7;stop-opacity:1" />
    </linearGradient>
  </defs>
  <rect width="200" height="200" rx="40" fill="url(#grad)" />
  <circle cx="100" cy="100" r="50" fill="#1e1e2e" />
  <polygon points="90,80 125,100 90,120" fill="#89b4fa" />
</svg>`;

const iconSunSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <circle cx="12" cy="12" r="5" />
  <line x1="12" y1="1" x2="12" y2="3" />
  <line x1="12" y1="21" x2="12" y2="23" />
  <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
  <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
  <line x1="1" y1="12" x2="3" y2="12" />
  <line x1="21" y1="12" x2="23" y2="12" />
  <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
  <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
</svg>`;

const badgeSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40" viewBox="0 0 120 40">
  <rect width="120" height="40" rx="8" fill="#10b981" />
  <text x="60" y="25" fill="#ffffff" font-family="sans-serif" font-size="14" font-weight="bold" text-anchor="middle">VERIFIED</text>
</svg>`;

fs.writeFileSync(path.join(subDirIcons, 'app-logo.svg'), logoSvg);
fs.writeFileSync(path.join(subDirIcons, 'sun-icon.svg'), iconSunSvg);
fs.writeFileSync(path.join(subDirIcons, 'badge.svg'), badgeSvg);

// 2. Generate Minimal Valid PNGs
// 1x1 red PNG
const redPngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
fs.writeFileSync(path.join(subDirImages, 'red-pixel.png'), Buffer.from(redPngBase64, 'base64'));

// 1x1 transparent PNG
const transparentPngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
fs.writeFileSync(path.join(subDirImages, 'transparent.png'), Buffer.from(transparentPngBase64, 'base64'));

// Minimal 2x2 colored PNG
const patternPngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR42mN8z8Dwn4GBgYEBiBkYAAZcAf4n8UAAAAAASUVORK5CYII=';
fs.writeFileSync(path.join(subDirImages, 'pattern.png'), Buffer.from(patternPngBase64, 'base64'));

// 3. Generate Valid PCM WAV Audio file (beep tone)
function createWavTone(durationSeconds = 1, frequency = 440, sampleRate = 22050) {
  const numChannels = 1;
  const bytesPerSample = 2; // 16-bit
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = Math.floor(durationSeconds * sampleRate) * blockAlign;
  const buffer = Buffer.alloc(44 + dataSize);

  // RIFF header
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);

  // fmt subchunk
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // Subchunk1Size (16 for PCM)
  buffer.writeUInt16LE(1, 20); // AudioFormat (1 for PCM)
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(bytesPerSample * 8, 34); // BitsPerSample

  // data subchunk
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  // Write sine wave samples
  let offset = 44;
  const numSamples = dataSize / bytesPerSample;
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    // Fade in/out envelope to avoid clicks
    const envelope = Math.sin((Math.PI * i) / numSamples);
    const sample = Math.sin(2 * Math.PI * frequency * t) * envelope * 0.5;
    const intSample = Math.max(-32768, Math.min(32767, Math.floor(sample * 32767)));
    buffer.writeInt16LE(intSample, offset);
    offset += 2;
  }

  return buffer;
}

fs.writeFileSync(path.join(subDirAudio, 'chime.wav'), createWavTone(1.2, 523.25)); // C5
fs.writeFileSync(path.join(subDirAudio, 'notification.wav'), createWavTone(0.6, 880)); // A5

// 4. Generate 3D Model (.obj file)
const cubeObj = `# Simple 3D Cube
v -1.0 -1.0  1.0
v  1.0 -1.0  1.0
v -1.0  1.0  1.0
v  1.0  1.0  1.0
v -1.0  1.0 -1.0
v  1.0  1.0 -1.0
v -1.0 -1.0 -1.0
v  1.0 -1.0 -1.0

f 1 2 4 3
f 3 4 6 5
f 5 6 8 7
f 7 8 2 1
f 2 8 6 4
f 7 1 3 5
`;
fs.writeFileSync(path.join(subDirModels, 'cube.obj'), cubeObj);

console.log('Sample media generated successfully in sample-media/');

