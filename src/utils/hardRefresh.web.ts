export async function hardRefresh(): Promise<void> {
  // A unique document URL bypasses the cached app shell. Bundled assets already
  // have content hashes, and our service worker does not intercept fetches.
  const url = new URL(window.location.href);
  url.searchParams.set('_refresh', String(Date.now()));
  window.location.replace(url.toString());
}
