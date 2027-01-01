/**
 * Lightweight tactile feedback helper (haptic vibration + soft radial tap ripples)
 * for Android APK & mobile web touch actions.
 * Gracefully no-ops in SSR, test environments, or when reduced motion is enabled.
 */
export type HapticImpactStyle = 'selection' | 'light' | 'medium' | 'success' | 'warning';
export type TapRippleTone = 'emerald' | 'amber' | 'neutral';

const HAPTIC_PATTERNS: Record<HapticImpactStyle, number | number[]> = {
  selection: 6,
  light: 9,
  medium: 14,
  success: [10, 38, 16],
  warning: [12, 48, 18],
};

let rippleListenerInstalled = false;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function triggerHapticTap(style: HapticImpactStyle = 'light'): void {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  try {
    if (prefersReducedMotion()) {
      return;
    }
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(HAPTIC_PATTERNS[style]);
    }
  } catch {
    // Ignore vibration API restrictions or unsupported browsers
  }
}

function spawnRippleOnElement(
  host: HTMLElement,
  clientX: number,
  clientY: number,
  tone: TapRippleTone = 'neutral',
): void {
  if (typeof document === 'undefined' || prefersReducedMotion()) return;
  if ((host as HTMLButtonElement).disabled || host.getAttribute('aria-disabled') === 'true') {
    return;
  }

  const rect = host.getBoundingClientRect();
  const width = Math.max(rect.width, 40);
  const height = Math.max(rect.height, 40);
  const diameter = Math.min(260, Math.max(width, height) * 1.45);
  const x = rect.width > 0 ? clientX - rect.left : width / 2;
  const y = rect.height > 0 ? clientY - rect.top : height / 2;

  const ripple = document.createElement('span');
  ripple.className = `grow-life-tap-ripple grow-life-tap-ripple--${tone}`;
  ripple.setAttribute('aria-hidden', 'true');
  ripple.style.width = `${diameter}px`;
  ripple.style.height = `${diameter}px`;
  ripple.style.left = `${x - diameter / 2}px`;
  ripple.style.top = `${y - diameter / 2}px`;

  // Ensure clipping container without disturbing buttons that already declare positioning
  if (!host.classList.contains('grow-life-ripple')) {
    const computedPos = window.getComputedStyle(host).position;
    if (computedPos === 'static') {
      host.style.position = 'relative';
    }
    host.style.overflow = 'hidden';
  }

  host.appendChild(ripple);
  const remove = () => {
    if (ripple.parentNode) {
      ripple.parentNode.removeChild(ripple);
    }
  };
  ripple.addEventListener('animationend', remove, { once: true });
  window.setTimeout(remove, 560);
}

/**
 * Installs a single delegated pointerdown listener for soft Android-style tap ripples
 * on elements annotated with `data-ripple` or `.grow-life-ripple`.
 */
export function installGlobalTapRipple(): void {
  if (rippleListenerInstalled || typeof document === 'undefined') return;
  rippleListenerInstalled = true;

  document.addEventListener(
    'pointerdown',
    (event: PointerEvent) => {
      if (event.button > 0) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('[data-no-ripple="true"]')) return;

      const host = target.closest('[data-ripple], .grow-life-ripple');
      if (!(host instanceof HTMLElement)) return;

      const rawTone = host.getAttribute('data-ripple');
      const tone: TapRippleTone =
        rawTone === 'emerald' || rawTone === 'amber' ? rawTone : 'neutral';

      spawnRippleOnElement(host, event.clientX, event.clientY, tone);
    },
    { passive: true },
  );
}
