const LOG_1024 = Math.log(1024);
const SIZE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const i = Math.min(
    SIZE_UNITS.length - 1,
    Math.max(0, Math.floor(Math.log(bytes) / LOG_1024))
  );
  const val = bytes / Math.pow(1024, i);
  return `${val < 10 ? val.toFixed(1) : Math.round(val)} ${SIZE_UNITS[i]}`;
}

export function formatDate(timestamp: number): string {
  if (!Number.isFinite(timestamp)) return '';
  return dateFormatter.format(timestamp);
}

export function calculateAspectRatio(width: number, height: number): string {
  if (!width || !height) return '';
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const divisor = gcd(width, height);
  return `${width / divisor}:${height / divisor}`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

