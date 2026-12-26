/** For cheap phones: what is not on the screen does not move (look.css pauses it). */
const observer =
  typeof IntersectionObserver === 'undefined'
    ? undefined
    : new IntersectionObserver((entries) => {
        for (const { target, isIntersecting } of entries)
          target.toggleAttribute('data-away', !isIntersecting);
      });

/** The `ref` of something that moves by itself. */
export function whileSeen(element: Element | null) {
  if (!element) return undefined;
  observer?.observe(element);
  return () => {
    observer?.unobserve(element);
  };
}
