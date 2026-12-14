/**
 * Formats a duration in seconds to 1/100 second string "SS.ss"
 * e.g., 7.456 -> "07.45"
 */
export function formatWordTimer(seconds: number): { whole: string; hundredths: string; full: string } {
  const safeSec = Math.max(0, seconds);
  const wholeSec = Math.floor(safeSec);
  const hundredthsVal = Math.floor((safeSec - wholeSec) * 100);

  const whole = wholeSec < 10 ? `0${wholeSec}` : `${wholeSec}`;
  const hundredths = hundredthsVal < 10 ? `0${hundredthsVal}` : `${hundredthsVal}`;

  return {
    whole,
    hundredths,
    full: `${whole}.${hundredths}`,
  };
}

/**
 * Formats total elapsed time in seconds to "MM:SS.ss" or "HH:MM:SS.ss"
 * e.g., 125.42 -> "02:05.42"
 */
export function formatTotalTime(seconds: number): string {
  const safeSec = Math.max(0, seconds);
  const hours = Math.floor(safeSec / 3600);
  const minutes = Math.floor((safeSec % 3600) / 60);
  const secs = Math.floor(safeSec % 60);
  const hundredths = Math.floor((safeSec - Math.floor(safeSec)) * 100);

  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);

  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(secs)}.${pad(hundredths)}`;
  }
  return `${pad(minutes)}:${pad(secs)}.${pad(hundredths)}`;
}
