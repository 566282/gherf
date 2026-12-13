import { useEffect, type RefObject } from 'react';

/**
 * Close open <details> menus inside a container on Escape or an outside click.
 */
export function useCloseOpenDetails(ref: RefObject<HTMLElement>): void {
  useEffect(() => {
    const container = ref.current;
    if (!container) {
      return;
    }

    const close = (details: Element) => details.removeAttribute('open');

    const onPointerDown = (event: PointerEvent) => {
      container.querySelectorAll('details[open]').forEach((details) => {
        if (!details.contains(event.target as Node)) {
          close(details);
        }
      });
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        container.querySelectorAll('details[open]').forEach(close);
      }
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [ref]);
}
