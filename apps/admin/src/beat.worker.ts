// The browser slows the clocks of a page that nobody looks at down to one tick a minute, but not those of a worker.
// Without it a panel in the background would count as closed.
const EVERY_MS = 5_000;
setInterval(() => postMessage('beat'), EVERY_MS);

export {};
