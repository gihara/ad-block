document.addEventListener('DOMContentLoaded', () => {
  const statusElement = document.getElementById('status');
  const toggleButton = document.getElementById('toggleButton');
  const siteInfoElement = document.getElementById('siteInfo');
  const currentDomainElement = document.getElementById('currentDomain');
  const whitelistNoticeElement = document.getElementById('whitelistNotice');

  let currentTabUrl = null;
  let isWhitelisted = false;

  // 現在のタブの情報を取得
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0] && tabs[0].url) {
      currentTabUrl = tabs[0].url;

      // Check if current site is whitelisted
      chrome.runtime.sendMessage(
        { action: "checkWhitelist", url: currentTabUrl },
        (response) => {
          if (response) {
            isWhitelisted = response.isWhitelisted;
            if (response.domain) {
              currentDomainElement.textContent = response.domain;
              siteInfoElement.style.display = 'block';
            }
            if (isWhitelisted) {
              whitelistNoticeElement.style.display = 'block';
            }
            // 状態を読み込んで更新
            loadAndUpdateUI();
          }
        }
      );
    } else {
      loadAndUpdateUI();
    }
  });

  function loadAndUpdateUI() {
    chrome.storage.local.get(['isBlockingEnabled'], (result) => {
      let isBlockingEnabled = result.isBlockingEnabled !== false; // デフォルトは有効
      updateUI(isBlockingEnabled);
    });
  }

  toggleButton.addEventListener('click', () => {
    chrome.storage.local.get(['isBlockingEnabled'], (result) => {
      let isBlockingEnabled = result.isBlockingEnabled !== false;
      isBlockingEnabled = !isBlockingEnabled; // 状態を反転

      chrome.storage.local.set({ isBlockingEnabled: isBlockingEnabled }, () => {
        updateUI(isBlockingEnabled);
        // background.js にメッセージを送信
        chrome.runtime.sendMessage({ action: "toggleBlocking", isBlockingEnabled: isBlockingEnabled });
      });
    });
  });

  function updateUI(isBlockingEnabled) {
    // ホワイトリストサイトの場合は "OFF (Whitelisted)" と表示
    if (isWhitelisted) {
      if (isBlockingEnabled) {
        statusElement.textContent = 'OFF (Whitelisted)';
        statusElement.className = 'status-whitelisted';
        toggleButton.textContent = 'Turn Off Globally';
      } else {
        statusElement.textContent = 'Inactive';
        statusElement.className = 'status-inactive';
        toggleButton.textContent = 'Turn On';
      }
    } else {
      if (isBlockingEnabled) {
        statusElement.textContent = 'Active';
        statusElement.className = 'status-active';
        toggleButton.textContent = 'Turn Off';
      } else {
        statusElement.textContent = 'Inactive';
        statusElement.className = 'status-inactive';
        toggleButton.textContent = 'Turn On';
      }
    }
  }
});