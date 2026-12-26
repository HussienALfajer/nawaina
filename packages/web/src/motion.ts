// Movements that a script starts. Their times are in packages/brand, as `--motion-…`.

/** The person asked their device for no movement. Then everything is there at once. */
export const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** In milliseconds. A build writes `.64s` for `640ms`. */
export function timeOf(name: string): number {
  const written = getComputedStyle(document.documentElement).getPropertyValue(`--motion-${name}`).trim();
  return Number.parseFloat(written) * (written.endsWith('ms') ? 1 : 1000) || 0;
}

/** Moves an element, unless the person wants no movement. `name` is one of the times. */
export const move = (
  element: Element | null | undefined,
  frames: Keyframe[],
  name: string,
  options: KeyframeAnimationOptions = {},
): Animation | undefined =>
  !element || calm() ? undefined : element.animate(frames, { duration: timeOf(name), ...options });

/** Something that was typed is wrong. Once, and beside a text that says what. */
export const shake = (element: Element | null | undefined): Animation | undefined =>
  move(
    element,
    [0, -9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })),
    'wrong',
    { easing: 'ease-out' },
  );
