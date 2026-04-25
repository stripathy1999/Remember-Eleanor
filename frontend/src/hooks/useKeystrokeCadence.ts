import { useCallback, useRef } from 'react';

const MAX_SAMPLES = 30;

export function useKeystrokeCadence() {
  const timings = useRef<number[]>([]);
  const lastKeyTime = useRef(0);

  const onKeyDown = useCallback(() => {
    const now = Date.now();
    if (lastKeyTime.current > 0) {
      timings.current.push(now - lastKeyTime.current);
      if (timings.current.length > MAX_SAMPLES) {
        timings.current.shift();
      }
    }

    lastKeyTime.current = now;
  }, []);

  const getEmotion = useCallback((): string => {
    if (timings.current.length < 5) return 'neutral';

    const average =
      timings.current.reduce((total, value) => total + value, 0) / timings.current.length;
    const variance =
      timings.current.reduce((total, value) => total + Math.pow(value - average, 2), 0) /
      timings.current.length;

    if (average < 120 && variance > 2000) return 'anxious';
    if (average > 350) return 'nostalgic';
    if (average < 160 && variance < 500) return 'engaged';
    return 'neutral';
  }, []);

  return { onKeyDown, getEmotion };
}
