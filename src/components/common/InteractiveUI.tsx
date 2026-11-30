import React, { useEffect, useId, useRef, useState } from 'react';

interface InfoPopoverProps {
  /** Trigger element rendered inline */
  children: React.ReactNode;
  /** Floating popup breakdown content */
  content: React.ReactNode;
  /** Optional wrapper classes */
  className?: string;
  /** Preferred popup alignment relative to trigger */
  align?: 'left' | 'right' | 'center';
  /** Preferred side */
  side?: 'top' | 'bottom';
  /** Accessible label for touch toggle */
  ariaLabel?: string;
}

/**
 * Accessible floating hover / focus / touch popup card.
 * Opens smoothly on desktop mouse hover or keyboard focus, and toggles on tap for mobile/touch users.
 */
export const InfoPopover: React.FC<InfoPopoverProps> = ({
  children,
  content,
  className = '',
  align = 'left',
  side = 'bottom',
  ariaLabel = 'More details',
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!open) return;
    const handleDocClick = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleDocClick);
    document.addEventListener('touchstart', handleDocClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleDocClick);
      document.removeEventListener('touchstart', handleDocClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const scheduleOpen = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    setOpen(true);
  };

  const scheduleClose = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => setOpen(false), 120);
  };

  const horizontalPos =
    align === 'right'
      ? 'right-0'
      : align === 'center'
      ? 'left-1/2 -translate-x-1/2'
      : 'left-0';

  const verticalPos = side === 'top' ? 'bottom-full mb-2' : 'top-full mt-2';

  return (
    <div
      ref={rootRef}
      className={`relative ${className}`}
      onMouseEnter={scheduleOpen}
      onMouseLeave={scheduleClose}
      onFocus={scheduleOpen}
      onBlur={(e) => {
        if (rootRef.current && !rootRef.current.contains(e.relatedTarget as Node)) {
          setOpen(false);
        }
      }}
    >
      <div
        role="button"
        tabIndex={0}
        aria-expanded={open}
        aria-controls={popoverId}
        aria-label={ariaLabel}
        onClick={(e) => {
          // Only toggle popup if click didn't originate on an inner button/link/input
          const target = e.target as HTMLElement;
          if (!target.closest('button, a, input, select, textarea')) {
            setOpen((v) => !v);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            const target = e.target as HTMLElement;
            if (target === e.currentTarget) {
              e.preventDefault();
              setOpen((v) => !v);
            }
          }
        }}
        className="outline-hidden focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-xl"
      >
        {children}
      </div>

      {open && (
        <div
          id={popoverId}
          role="tooltip"
          className={`eco-popover absolute z-40 w-72 max-w-[85vw] rounded-2xl border border-slate-200 bg-white/95 p-3.5 text-xs text-slate-800 shadow-xl backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-100 ${horizontalPos} ${verticalPos}`}
        >
          {content}
        </div>
      )}
    </div>
  );
};

interface AnimatedMetricValueProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}

/**
 * Smoothly interpolates display from 0 or prior real value to current backend value.
 */
export const AnimatedMetricValue: React.FC<AnimatedMetricValueProps> = ({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
}) => {
  const [display, setDisplay] = useState<number>(value);
  const prevRef = useRef<number>(value);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      prevRef.current = value;
      setDisplay(value);
      return;
    }

    const startVal = prevRef.current;
    const endVal = value;
    if (Math.abs(endVal - startVal) < 0.001) {
      setDisplay(endVal);
      return;
    }

    const durationMs = 340;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(startVal + (endVal - startVal) * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevRef.current = endVal;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return (
    <span className={className}>
      {prefix}
      {display.toFixed(decimals)}
      {suffix}
    </span>
  );
};
