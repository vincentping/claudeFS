// update-notice.js — "the extension was updated" notice, shared by background.js (service
// worker, via importScripts) and popup.js (via a script tag). Not a content script.
//
// Store updates are silent: the browser shows nothing when a new version installs. So after
// an update the toolbar icon gets a small dot badge, and the popup shows one line with the new
// version, a short summary and a link to the README history. Opening the popup clears both.
// No tab is opened on update.
//
// The pending notice is kept in IndexedDB of the extension's own origin, because the badge
// text is lost when the browser restarts and chrome.storage would need a new manifest
// permission (a permission change can make the browser disable the extension until the
// user re-approves it). Nothing here needs a permission.
(function () {
  const DB_NAME = 'claudefs-meta';
  const STORE = 'kv';
  const KEY = 'pendingUpdateNotice';
  // The browser fixes the badge font size; the badge only gets smaller with shorter text,
  // so a single dot is used instead of a word.
  const BADGE_TEXT = '•';
  const BADGE_COLOR = '#188038';

  // onInstalled also fires with reason "update" when an unpacked extension is reloaded
  // without a version change, and for browser updates; only a real version change counts.
  function shouldNotify(details, currentVersion) {
    return !!(
      details &&
      details.reason === 'update' &&
      details.previousVersion &&
      currentVersion &&
      details.previousVersion !== currentVersion
    );
  }

  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function withStore(mode, fn) {
    const db = await openDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(req.result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }

  // { from: '0.2.0', to: '0.3.0' } or undefined
  function getPending() {
    return withStore('readonly', (s) => s.get(KEY));
  }
  function setPending(notice) {
    return withStore('readwrite', (s) => s.put(notice, KEY));
  }
  function clearPending() {
    return withStore('readwrite', (s) => s.delete(KEY));
  }

  async function showBadge() {
    await chrome.action.setBadgeBackgroundColor({ color: BADGE_COLOR });
    await chrome.action.setBadgeText({ text: BADGE_TEXT });
  }
  function clearBadge() {
    return chrome.action.setBadgeText({ text: '' });
  }

  self.ClaudefsUpdateNotice = { shouldNotify, getPending, setPending, clearPending, showBadge, clearBadge };
})();
