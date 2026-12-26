import { goTo } from './address.ts';

/** Where the link of `pnpm staff:add` leads. Its secret part stands after the #, which no server sees. */
const PATH = '/open';
const KEY = 'nawaina-link';

/** Without storage the link still works until the page is loaded again. */
const store = (change: (storage: Storage) => unknown): string | undefined => {
  try {
    const kept = change(sessionStorage);
    return typeof kept === 'string' ? kept : undefined;
  } catch {
    return undefined;
  }
};

export const linkToken = {
  /** Takes it out of the address at once, so that it is in no history and no picture of the screen. */
  read(): string | undefined {
    if (location.pathname !== PATH) return undefined;
    const token = location.hash.slice(1);
    if (!token) return store((storage) => storage.getItem(KEY));
    store((storage) => storage.setItem(KEY, token));
    history.replaceState(null, '', PATH);
    return token;
  },
  forget(): void {
    store((storage) => storage.removeItem(KEY));
    if (location.pathname === PATH) goTo('/', { instead: true });
  },
};

// Another link in the address of this same tab changes only what is after the #.
addEventListener('hashchange', () => {
  if (location.pathname === PATH && location.hash) location.reload();
});
