// Runs in the head of every page, before anything is drawn, so that whoever chose dark never sees a
// white flash. vite.ts writes this file into the page; it is not a module.
window.nawainaLook = {
  key: 'nawaina-look',
  /** What was chosen on this device: `light`, `dark`, or nothing, which is "as the device". */
  chosen() {
    try {
      const look = localStorage.getItem(this.key);
      return look === 'light' || look === 'dark' ? look : undefined;
    } catch {
      // The browser keeps nothing for this page. Then the device decides.
      return undefined;
    }
  },
  wear(look) {
    if (look) document.documentElement.dataset.look = look;
    else delete document.documentElement.dataset.look;
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', look ?? 'light dark');
    // The bar of the browser has one colour for each.
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
      const own = meta.getAttribute('data-look');
      const device = `(prefers-color-scheme: ${own})`;
      meta.setAttribute('media', look ? (look === own ? 'all' : 'not all') : device);
    }
  },
};
window.nawainaLook.wear(window.nawainaLook.chosen());
