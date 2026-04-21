'use client';

import { useCallback, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

interface UsePageTransitionOptions {
  duration?: number;
  delay?: number;
}

export function usePageTransition(options: UsePageTransitionOptions = {}) {
  const { duration = 300, delay = 0 } = options;
  const router = useRouter();
  const [isTransitioning, setIsTransitioning] = useState(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  const navigateWithTransition = useCallback(
    (href: string) => {
      if (isTransitioning) return;

      setIsTransitioning(true);

      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }

      timeoutRef.current = setTimeout(() => {
        router.push(href);
        setTimeout(() => {
          setIsTransitioning(false);
        }, duration);
      }, delay);
    },
    [router, isTransitioning, duration, delay]
  );

  return {
    navigateWithTransition,
    isTransitioning,
  };
}
