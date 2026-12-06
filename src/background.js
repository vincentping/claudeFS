// background.js — service worker. Only handles install/update notices; file access and the
// claude.ai handshake live in the content scripts.
//
//   - update to a new version: put a small dot badge on the toolbar icon and remember the
//     notice for the popup (see update-notice.js). No tab is opened, on update or on first
//     install; the popup always carries a link to the usage instructions instead.
//   - browser start: badge text does not survive a restart, so put it back if the notice
//     has not been seen yet
importScripts('update-notice.js');

const TAG = '[claudefs:background]';
const notice = self.ClaudefsUpdateNotice;

chrome.runtime.onInstalled.addListener(async (details) => {
  try {
    const current = chrome.runtime.getManifest().version;
    if (notice.shouldNotify(details, current)) {
      await notice.setPending({ from: details.previousVersion, to: current });
      await notice.showBadge();
    }
  } catch (err) {
    console.log(TAG, 'onInstalled failed:', String(err));
  }
});

chrome.runtime.onStartup.addListener(async () => {
  try {
    if (await notice.getPending()) await notice.showBadge();
  } catch (err) {
    console.log(TAG, 'onStartup failed:', String(err));
  }
});

console.log(TAG, 'service worker loaded');
