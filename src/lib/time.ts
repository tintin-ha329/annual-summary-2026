export function formatClock(timestamp: number): string {
  const date = new Date(timestamp);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatWait(seconds: number): string {
  if (seconds <= 0) return '现在';
  if (seconds < 90) return `${seconds} 秒`;
  return `${Math.ceil(seconds / 60)} 分钟`;
}

export function formatDateTime(timestamp: number): string {
  const date = new Date(timestamp);
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return `${date.getFullYear()} 年 ${month} 月 ${day} 日 ${formatClock(timestamp)}`;
}
