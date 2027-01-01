export interface CardOriginRect {
  left: number;
  top: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
  timestamp: number;
}

export interface SharedCardOffset {
  x: number;
  y: number;
  scale: number;
}

export const SHARED_CARD_EXPAND_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 32,
  mass: 0.78,
};

export const SHARED_CARD_MAX_AGE_MS = 700;

let lastCardOrigin: CardOriginRect | null = null;
let trackerInstalled = false;

const CARD_CONTAINER_SELECTOR =
  '[data-card-expand], .grow-life-service-card, .grow-life-card-lift, article';

export function computeSharedCardOffset(
  source: Pick<CardOriginRect, 'left' | 'top' | 'width' | 'height' | 'cx' | 'cy'>,
  target: { cx: number; cy: number; width: number; height: number },
  options?: { maxX?: number; maxY?: number; minScale?: number; maxScale?: number },
): SharedCardOffset {
  const maxX = options?.maxX ?? 180;
  const maxY = options?.maxY ?? 220;
  const minScale = options?.minScale ?? 0.68;
  const maxScale = options?.maxScale ?? 0.92;

  const rawDx = source.cx - target.cx;
  const rawDy = source.cy - target.cy;
  const x = Math.round(Math.max(-maxX, Math.min(maxX, rawDx)));
  const y = Math.round(Math.max(-maxY, Math.min(maxY, rawDy)));

  const safeTargetW = Math.max(120, target.width);
  const safeTargetH = Math.max(120, target.height);
  const widthRatio = source.width / safeTargetW;
  const heightRatio = source.height / safeTargetH;
  const blendedRatio = Math.max(widthRatio, heightRatio * 0.85);
  const scale = Number(Math.max(minScale, Math.min(maxScale, blendedRatio)).toFixed(3));

  return { x, y, scale };
}

export function recordCardOriginRect(rect: {
  left: number;
  top: number;
  width: number;
  height: number;
}): void {
  if (rect.width <= 0 || rect.height <= 0) return;
  lastCardOrigin = {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    cx: rect.left + rect.width / 2,
    cy: rect.top + rect.height / 2,
    timestamp: Date.now(),
  };
}

export function captureCardOriginFromElement(el: Element | null): CardOriginRect | null {
  if (!el || typeof el.getBoundingClientRect !== 'function') return null;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  recordCardOriginRect(rect);
  return lastCardOrigin;
}

export function peekCardOrigin(maxAgeMs = SHARED_CARD_MAX_AGE_MS): CardOriginRect | null {
  if (!lastCardOrigin) return null;
  if (Date.now() - lastCardOrigin.timestamp > maxAgeMs) {
    lastCardOrigin = null;
    return null;
  }
  return lastCardOrigin;
}

export function consumeCardOrigin(maxAgeMs = SHARED_CARD_MAX_AGE_MS): CardOriginRect | null {
  const origin = peekCardOrigin(maxAgeMs);
  lastCardOrigin = null;
  return origin;
}

export function clearCardOrigin(): void {
  lastCardOrigin = null;
}

/**
 * Installs a single lightweight capture-phase listener so tapping any service card,
 * doctor profile card, story ring, or reel thumbnail automatically records its screen
 * rectangle for origin-aware shared-card expansion when a modal/sheet opens.
 */
export function installSharedCardOriginTracker(): () => void {
  if (typeof document === 'undefined' || trackerInstalled) {
    return () => {};
  }
  trackerInstalled = true;

  const handleTap = (event: Event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    // Ignore taps inside an already-open modal/dialog/sheet backdrop
    if (target.closest('[role="dialog"]')) return;

    const card = target.closest(CARD_CONTAINER_SELECTOR);
    if (card) {
      captureCardOriginFromElement(card);
      return;
    }
    const interactive = target.closest('button, a');
    if (interactive) {
      captureCardOriginFromElement(interactive);
    }
  };

  document.addEventListener('pointerdown', handleTap, { passive: true, capture: true });
  document.addEventListener('click', handleTap, { passive: true, capture: true });

  return () => {
    document.removeEventListener('pointerdown', handleTap, { capture: true });
    document.removeEventListener('click', handleTap, { capture: true });
    trackerInstalled = false;
  };
}
