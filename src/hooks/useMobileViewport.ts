import { useEffect, useState } from 'react';

interface MobileViewportState {
  viewportHeight: number;
  isMobileViewport: boolean;
  isKeyboardOpen: boolean;
}

function isEditableElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'TEXTAREA') return true;
  if (tag === 'INPUT') {
    const type = ((el as HTMLInputElement).type || 'text').toLowerCase();
    return ['text', 'search', 'email', 'url', 'tel', 'password', 'number'].includes(type);
  }
  return (el as HTMLElement).isContentEditable;
}

export function useMobileViewport(): MobileViewportState {
  const [state, setState] = useState<MobileViewportState>(() => {
    if (typeof window === 'undefined') {
      return { viewportHeight: 800, isMobileViewport: false, isKeyboardOpen: false };
    }
    const vv = window.visualViewport;
    const height = Math.round(vv?.height || window.innerHeight);
    const isMobile = window.innerWidth < 768;
    return {
      viewportHeight: height,
      isMobileViewport: isMobile,
      isKeyboardOpen: false,
    };
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let baselineHeight = Math.round(window.visualViewport?.height || window.innerHeight);

    const handleOrientationReset = () => {
      baselineHeight = Math.round(window.visualViewport?.height || window.innerHeight);
    };

    const updateViewport = () => {
      const vv = window.visualViewport;
      const currentHeight = Math.round(vv?.height || window.innerHeight);
      const isMobile = window.innerWidth < 768;
      const focusedEditable = isEditableElement(document.activeElement);

      if (!isMobile) {
        baselineHeight = window.innerHeight;
      } else if (!focusedEditable && currentHeight > baselineHeight) {
        baselineHeight = currentHeight;
      }

      const heightShrink = baselineHeight - currentHeight;
      const keyboardDetected =
        isMobile && (heightShrink > 125 || (focusedEditable && heightShrink > 40));

      document.documentElement.style.setProperty('--app-height', `${currentHeight}px`);

      setState((prev) => {
        if (
          prev.viewportHeight === currentHeight &&
          prev.isMobileViewport === isMobile &&
          prev.isKeyboardOpen === keyboardDetected
        ) {
          return prev;
        }
        return {
          viewportHeight: currentHeight,
          isMobileViewport: isMobile,
          isKeyboardOpen: keyboardDetected,
        };
      });
    };

    updateViewport();

    const vv = window.visualViewport;
    vv?.addEventListener('resize', updateViewport);
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', handleOrientationReset);
    document.addEventListener('focusin', updateViewport);
    document.addEventListener('focusout', updateViewport);

    return () => {
      vv?.removeEventListener('resize', updateViewport);
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', handleOrientationReset);
      document.removeEventListener('focusin', updateViewport);
      document.removeEventListener('focusout', updateViewport);
    };
  }, []);

  return state;
}
