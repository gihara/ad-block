document.addEventListener('DOMContentLoaded', () => {
  const statusElement = document.getElementById('status');
  const toggleButton = document.getElementById('toggleButton');

  // 初期状態を読み込み
  chrome.storage.local.get(['isBlockingEnabled'], (result) => {
    let isBlockingEnabled = result.isBlockingEnabled !== false; // デフォルトは有効
    updateUI(isBlockingEnabled);
  });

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
});