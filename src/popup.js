// popup.js — 工具栏点击弹出的极简说明页，不展示连接状态。
// popup.html 是静态 HTML，__MSG_xxx__ 语法只在 manifest.json 里自动替换，这里手动调
// chrome.i18n.getMessage() 写入 DOM，和 D24 三个 UI 文件的做法保持一致。
(function () {
  document.getElementById('popupName').textContent = chrome.i18n.getMessage('extName');
  document.getElementById('popupDescription').textContent = chrome.i18n.getMessage('extDescription');
  document.getElementById('popupHint').textContent = chrome.i18n.getMessage('popupConnectHint');

  // README section anchors differ between the English and the Chinese part.
  const README_URL = 'https://github.com/vincentping/claudeFS';
  const zh = /^zh\b/i.test(chrome.i18n.getUILanguage());
  const readmeSection = (en, cn) => `${README_URL}#${zh ? encodeURIComponent(cn) : en}`;

  const usageLink = document.getElementById('usageLink');
  usageLink.textContent = chrome.i18n.getMessage('usageLink');
  usageLink.href = readmeSection('use', '使用');

  // After an update to a new version (see update-notice.js): show what changed once, then
  // clear the notice and the toolbar badge. The summary text is written per release in
  // _locales (updateSummary); the link goes to the README history.
  (async function showUpdateNotice() {
    const notice = self.ClaudefsUpdateNotice;
    try {
      const pending = await notice.getPending();
      const current = chrome.runtime.getManifest().version;
      if (pending && pending.to === current) {
        document.getElementById('updateTitle').textContent = chrome.i18n.getMessage('updateTitle', [current]);
        document.getElementById('updateSummary').textContent = chrome.i18n.getMessage('updateSummary');
        const link = document.getElementById('updateLink');
        link.textContent = chrome.i18n.getMessage('updateLink');
        link.href = readmeSection('history', '更新历史');
        document.getElementById('updateNotice').hidden = false;
      }
      if (pending) await notice.clearPending();
      await notice.clearBadge();
    } catch (err) {
      console.log('[claudefs:popup] update notice failed:', String(err));
    }
  })();
})();
