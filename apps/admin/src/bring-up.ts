import { calm } from '@nawaina/web';

/** On a phone the map and the list are never on the screen together. What is already seen stays still. */
export function bringUp(element: HTMLElement | null, block: 'start' | 'center') {
  const { top = 0, bottom = 0 } = element?.getBoundingClientRect() ?? {};
  if (top >= 0 && bottom <= innerHeight) return;
  element?.scrollIntoView({ block, behavior: calm() ? 'instant' : 'smooth' });
}
