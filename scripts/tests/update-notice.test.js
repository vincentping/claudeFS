// scripts/tests/update-notice.test.js
// node scripts/tests/update-notice.test.js
//
// Tests for the update notice: src/update-notice.js, the listeners in src/background.js and
// the popup line in src/popup.js. Each case runs the scripts in a fresh vm context with a
// small fake of the chrome APIs they use and an in-memory stand-in for IndexedDB.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { runTests } = require('./helpers/mini-test');

const SRC = path.join(__dirname, '..', '..', 'src');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
const NOTICE = read('update-notice.js');
const BACKGROUND = read('background.js');
const POPUP = read('popup.js');

// Minimal IndexedDB: one database, one store, get / put / delete. Requests and transactions
// complete on later microtasks, like the real thing.
function makeIndexedDB(data) {
  const later = (fn) => Promise.resolve().then(fn);
  function request(result) {
    const req = { result };
    later(() => req.onsuccess && req.onsuccess());
    return req;
  }
  const store = {
    get: (k) => request(data.get(k)),
    put: (v, k) => (data.set(k, v), request(k)),
    delete: (k) => (data.delete(k), request(undefined))
  };
  const db = {
    createObjectStore() {},
    close() {},
    transaction() {
      const tx = { objectStore: () => store };
      later(() => later(() => tx.oncomplete && tx.oncomplete()));
      return tx;
    }
  };
  return {
    open() {
      const req = { result: db };
      later(() => {
        if (req.onupgradeneeded) req.onupgradeneeded();
        req.onsuccess();
      });
      return req;
    }
  };
}

function makeEnv({ version = '0.3.0', lang = 'en-US', data = new Map() } = {}) {
  const calls = { badgeText: [], badgeColor: [], tabs: [] };
  const listeners = {};
  const elements = {};
  const ctx = {
    console: { log() {} },
    encodeURIComponent,
    indexedDB: makeIndexedDB(data),
    chrome: {
      action: {
        setBadgeText: async (o) => void calls.badgeText.push(o.text),
        setBadgeBackgroundColor: async (o) => void calls.badgeColor.push(o.color)
      },
      tabs: { create: async (o) => void calls.tabs.push(o.url) },
      i18n: {
        getUILanguage: () => lang,
        getMessage: (key, subs) => (subs ? `${key}:${subs.join(',')}` : key)
      },
      runtime: {
        getManifest: () => ({ version }),
        onInstalled: { addListener: (fn) => (listeners.installed = fn) },
        onStartup: { addListener: (fn) => (listeners.startup = fn) }
      }
    },
    document: {
      getElementById: (id) => (elements[id] ||= { id, textContent: '', hidden: true, href: '' })
    }
  };
  ctx.self = ctx;
  ctx.importScripts = (file) => vm.runInContext(read(file), ctx);
  vm.createContext(ctx);
  return { ctx, calls, listeners, elements, data };
}

// The popup's notice code is fire-and-forget; let its promise chain finish.
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

async function main() {
  await runTests([
    [
      'shouldNotify: only for an update that changes the version',
      async () => {
        const { ctx } = makeEnv();
        vm.runInContext(NOTICE, ctx);
        const { shouldNotify } = ctx.ClaudefsUpdateNotice;
        assert.strictEqual(shouldNotify({ reason: 'update', previousVersion: '0.2.0' }, '0.3.0'), true);
        assert.strictEqual(shouldNotify({ reason: 'update', previousVersion: '0.3.0' }, '0.3.0'), false);
        assert.strictEqual(shouldNotify({ reason: 'install' }, '0.3.0'), false);
        assert.strictEqual(shouldNotify({ reason: 'chrome_update' }, '0.3.0'), false);
        assert.strictEqual(shouldNotify({ reason: 'update' }, '0.3.0'), false);
        assert.strictEqual(shouldNotify(undefined, '0.3.0'), false);
      }
    ],
    [
      'pending notice: set, get, clear',
      async () => {
        const { ctx } = makeEnv();
        vm.runInContext(NOTICE, ctx);
        const n = ctx.ClaudefsUpdateNotice;
        assert.strictEqual(await n.getPending(), undefined);
        await n.setPending({ from: '0.2.0', to: '0.3.0' });
        assert.deepStrictEqual({ ...(await n.getPending()) }, { from: '0.2.0', to: '0.3.0' });
        await n.clearPending();
        assert.strictEqual(await n.getPending(), undefined);
      }
    ],
    [
      'background: update to a new version sets the badge and the pending notice, opens no tab',
      async () => {
        const env = makeEnv();
        vm.runInContext(BACKGROUND, env.ctx);
        await env.listeners.installed({ reason: 'update', previousVersion: '0.2.0' });
        assert.deepStrictEqual(env.calls.badgeText, ['•']);
        assert.deepStrictEqual({ ...env.data.get('pendingUpdateNotice') }, { from: '0.2.0', to: '0.3.0' });
        assert.deepStrictEqual(env.calls.tabs, []);
      }
    ],
    [
      'background: reload without a version change does nothing',
      async () => {
        const env = makeEnv();
        vm.runInContext(BACKGROUND, env.ctx);
        await env.listeners.installed({ reason: 'update', previousVersion: '0.3.0' });
        assert.deepStrictEqual(env.calls.badgeText, []);
        assert.strictEqual(env.data.size, 0);
        assert.deepStrictEqual(env.calls.tabs, []);
      }
    ],
    [
      'background: first install opens no tab and sets no badge',
      async () => {
        const env = makeEnv();
        vm.runInContext(BACKGROUND, env.ctx);
        await env.listeners.installed({ reason: 'install' });
        assert.deepStrictEqual(env.calls.tabs, []);
        assert.deepStrictEqual(env.calls.badgeText, []);
        assert.strictEqual(env.data.size, 0);
      }
    ],
    [
      'background: browser start restores the badge only while a notice is pending',
      async () => {
        const none = makeEnv();
        vm.runInContext(BACKGROUND, none.ctx);
        await none.listeners.startup();
        assert.deepStrictEqual(none.calls.badgeText, []);

        const pending = makeEnv({ data: new Map([['pendingUpdateNotice', { from: '0.2.0', to: '0.3.0' }]]) });
        vm.runInContext(BACKGROUND, pending.ctx);
        await pending.listeners.startup();
        assert.deepStrictEqual(pending.calls.badgeText, ['•']);
      }
    ],
    [
      'popup: shows a pending notice for the current version, then clears it and the badge',
      async () => {
        const env = makeEnv({ data: new Map([['pendingUpdateNotice', { from: '0.2.0', to: '0.3.0' }]]) });
        vm.runInContext(NOTICE, env.ctx);
        vm.runInContext(POPUP, env.ctx);
        await settle();
        assert.strictEqual(env.elements.updateNotice.hidden, false);
        assert.strictEqual(env.elements.updateTitle.textContent, 'updateTitle:0.3.0');
        assert.strictEqual(env.elements.updateSummary.textContent, 'updateSummary');
        assert.strictEqual(env.elements.updateLink.href, 'https://github.com/vincentping/claudeFS#history');
        assert.strictEqual(env.data.size, 0);
        assert.deepStrictEqual(env.calls.badgeText, ['']);
      }
    ],
    [
      'popup: no pending notice — nothing shown',
      async () => {
        const env = makeEnv();
        vm.runInContext(NOTICE, env.ctx);
        vm.runInContext(POPUP, env.ctx);
        await settle();
        assert.strictEqual(env.elements.updateNotice, undefined);
        assert.strictEqual(env.elements.popupName.textContent, 'extName');
      }
    ],
    [
      'popup: always shows the usage link, pointing at the README section for the UI language',
      async () => {
        const en = makeEnv();
        vm.runInContext(NOTICE, en.ctx);
        vm.runInContext(POPUP, en.ctx);
        assert.strictEqual(en.elements.usageLink.textContent, 'usageLink');
        assert.strictEqual(en.elements.usageLink.href, 'https://github.com/vincentping/claudeFS#use');

        const zh = makeEnv({ lang: 'zh-CN' });
        vm.runInContext(NOTICE, zh.ctx);
        vm.runInContext(POPUP, zh.ctx);
        assert.strictEqual(zh.elements.usageLink.href, `https://github.com/vincentping/claudeFS#${encodeURIComponent('使用')}`);
      }
    ],
    [
      'popup: a notice left over from an older version is dropped without being shown',
      async () => {
        const env = makeEnv({ version: '0.4.0', data: new Map([['pendingUpdateNotice', { from: '0.2.0', to: '0.3.0' }]]) });
        vm.runInContext(NOTICE, env.ctx);
        vm.runInContext(POPUP, env.ctx);
        await settle();
        assert.strictEqual(env.elements.updateNotice, undefined);
        assert.strictEqual(env.data.size, 0);
      }
    ],
    [
      'locales: en and zh_CN have the same keys, and the notice texts exist',
      async () => {
        const en = JSON.parse(read('_locales/en/messages.json'));
        const zh = JSON.parse(read('_locales/zh_CN/messages.json'));
        assert.deepStrictEqual(Object.keys(en).sort(), Object.keys(zh).sort());
        for (const k of ['usageLink', 'updateTitle', 'updateSummary', 'updateLink', 'contextLostNotice', 'btnRefreshPage']) {
          assert.ok(en[k].message && zh[k].message, k);
        }
      }
    ]
  ]);
}

main();
