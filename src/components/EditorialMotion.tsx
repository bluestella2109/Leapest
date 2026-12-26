import React, { useEffect, useRef, useState } from 'react';

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);

  return reduced;
}

/**
 * Shared passive scrollY tracker throttled to animation frames.
 */
export function useScrollY(): number {
  const [scrollY, setScrollY] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId = 0;

    const update = () => {
      rafId = 0;
      setScrollY(window.scrollY || window.pageYOffset || 0);
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return scrollY;
}

/**
 * Kinetic Typography: gently shifts display typography horizontally with scroll.
 */
interface KineticTypographyProps {
  children: React.ReactNode;
  direction?: 'left' | 'right';
  speed?: number;
  maxShift?: number;
  className?: string;
}

export const KineticTypography: React.FC<KineticTypographyProps> = ({
  children,
  direction = 'right',
  speed = 0.14,
  maxShift = 96,
  className = '',
}) => {
  const scrollY = useScrollY();
  const reduced = usePrefersReducedMotion();

  const rawShift = scrollY * speed;
  const clamped = Math.min(maxShift, Math.max(-maxShift, rawShift));
  const x = reduced ? 0 : direction === 'left' ? -clamped : clamped;

  return (
    <div
      className={`will-change-transform ${className}`}
      style={{
        transform: `translate3d(${x.toFixed(1)}px, 0, 0)`,
      }}
    >
      {children}
    </div>
  );
};

/**
 * Parallax Layer: moves background or image layers at a distinct scroll velocity.
 */
interface ParallaxLayerProps {
  children: React.ReactNode;
  speed?: number;
  maxOffset?: number;
  className?: string;
}

export const ParallaxLayer: React.FC<ParallaxLayerProps> = ({
  children,
  speed = 0.18,
  maxOffset = 120,
  className = '',
}) => {
  const scrollY = useScrollY();
  const reduced = usePrefersReducedMotion();

  const rawOffset = scrollY * speed;
  const y = reduced ? 0 : Math.min(maxOffset, Math.max(-maxOffset, rawOffset));

  return (
    <div
      className={`will-change-transform ${className}`}
      style={{
        transform: `translate3d(0, ${y.toFixed(1)}px, 0)`,
      }}
    >
      {children}
    </div>
  );
};

/**
 * Text Reveal: animates a heading smoothly character by character inside an overflow mask.
 */
interface TextRevealProps {
  text: string;
  className?: string;
  delayMs?: number;
  stepMs?: number;
}

export const TextReveal: React.FC<TextRevealProps> = ({
  text,
  className = '',
  delayMs = 40,
  stepMs = 34,
}) => {
  const reduced = usePrefersReducedMotion();
  const [inView, setInView] = useState(false);
  const hostRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    if (reduced || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [reduced]);

  const chars = Array.from(text);

  return (
    <span ref={hostRef} className={`inline-block ${className}`} aria-label={text}>
      {chars.map((char, idx) => (
        <span
          key={`${idx}-${char}`}
          aria-hidden="true"
          className="inline-block overflow-hidden align-bottom"
        >
          <span
            className={`inline-block ${
              reduced ? '' : inView ? 'motion-char-reveal' : 'opacity-0 translate-y-full'
            }`}
            style={
              reduced
                ? undefined
                : {
                    animationDelay: `${delayMs + idx * stepMs}ms`,
                  }
            }
          >
            {char === ' ' ? '\u00A0' : char}
          </span>
        </span>
      ))}
    </span>
  );
};

/**
 * Magnetic Button: subtly tracks pointer movement and springs back on leave.
 */
interface MagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  strength?: number;
  children: React.ReactNode;
}

export const MagneticButton: React.FC<MagneticButtonProps> = ({
  strength = 0.22,
  className = '',
  children,
  onMouseMove,
  onMouseLeave,
  ...rest
}) => {
  const reduced = usePrefersReducedMotion();
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0, active: false });

  const handleMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    onMouseMove?.(e);
    if (reduced || !btnRef.current) return;
    if (typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches) {
      return;
    }
    const rect = btnRef.current.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * strength;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * strength;
    const clamp = (v: number) => Math.max(-10, Math.min(10, v));
    setOffset({ x: clamp(dx), y: clamp(dy), active: true });
  };

  const handleLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
    onMouseLeave?.(e);
    setOffset({ x: 0, y: 0, active: false });
  };

  return (
    <button
      ref={btnRef}
      type={rest.type || 'button'}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={`magnetic-btn ${className}`}
      style={{
        transform: `translate3d(${offset.x.toFixed(1)}px, ${offset.y.toFixed(1)}px, 0)`,
        transition: offset.active
          ? 'transform 120ms cubic-bezier(0.22, 1, 0.36, 1)'
          : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      {...rest}
    >
      {children}
    </button>
  );
};

/**
 * Image Mask Reveal: unfolds an image via clip-path mask wipe with gentle parallax scale.
 */
interface ImageMaskRevealProps {
  src: string;
  alt?: string;
  className?: string;
  imgClassName?: string;
  parallaxSpeed?: number;
  delayMs?: number;
}

export const ImageMaskReveal: React.FC<ImageMaskRevealProps> = ({
  src,
  alt = '',
  className = '',
  imgClassName = '',
  parallaxSpeed = 0.08,
  delayMs = 120,
}) => {
  const reduced = usePrefersReducedMotion();
  const scrollY = useScrollY();
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    if (reduced || typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      return;
    }

    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [reduced]);

  const parallaxY = reduced ? 0 : Math.min(28, Math.max(-28, scrollY * parallaxSpeed - 6));

  return (
    <div
      ref={wrapRef}
      className={`relative overflow-hidden ${className} ${
        reduced ? '' : revealed ? 'motion-image-mask-in' : 'motion-image-mask-initial'
      }`}
      style={reduced ? undefined : { animationDelay: `${delayMs}ms` }}
    >
      <img
        src={src}
        alt={alt}
        className={`w-full h-full object-cover will-change-transform transition-transform duration-1000 ease-out ${imgClassName}`}
        style={{
          transform: `translate3d(0, ${parallaxY.toFixed(1)}px, 0) scale(${revealed || reduced ? 1.1 : 1.2})`,
        }}
      />
    </div>
  );
};

/**
 * Number Count-Up: smoothly increments study metrics toward their target value.
 */
interface CountUpNumberProps {
  value: number;
  duration?: number;
  format?: (val: number) => string;
  className?: string;
}

export const CountUpNumber: React.FC<CountUpNumberProps> = ({
  value,
  duration = 900,
  format = v => Math.round(v).toLocaleString(),
  className = '',
}) => {
  const reduced = usePrefersReducedMotion();
  const [display, setDisplay] = useState<number>(reduced ? value : 0);
  const prevValueRef = useRef<number>(reduced ? value : 0);

  useEffect(() => {
    if (reduced) {
      setDisplay(value);
      prevValueRef.current = value;
      return;
    }

    const from = prevValueRef.current;
    const to = value;
    if (from === to) {
      setDisplay(to);
      return;
    }

    let rafId = 0;
    let startTime = 0;

    const tick = (now: number) => {
      if (!startTime) startTime = now;
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      // Ease-out cubic for silky deceleration
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextVal = from + (to - from) * eased;
      setDisplay(nextVal);

      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setDisplay(to);
        prevValueRef.current = to;
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [value, duration, reduced]);

  return <span className={className}>{format(display)}</span>;
};
