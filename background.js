// background.js
const BLOCK_RULE_ID_START = 10000; // IDの衝突を避けるため、開始値を大きくする
let isUpdatingRules = false;

async function updateDynamicRules(isBlockingEnabled) {
  if (isUpdatingRules) {
    console.log('Rule update already in progress.');
    return;
  }
  isUpdatingRules = true;

  try {
    // 既存の動的ルールをすべて削除
    const existingRules = await chrome.declarativeNetRequest.getDynamicRules();
    const removeRuleIds = existingRules.map(rule => rule.id);

    if (removeRuleIds.length > 0) {
      await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds });
      console.log(`Removed ${removeRuleIds.length} existing dynamic rules.`);
    }

    if (isBlockingEnabled) {
      const response = await fetch('rules.txt');
      const text = await response.text();
      const domains = text.split('\n')
        .map(line => line.trim())
        .filter(line => line.length > 0 && !line.startsWith('#'));

      const rules = domains.map((domain, index) => ({
        id: BLOCK_RULE_ID_START + index,
        priority: 1,
        action: { type: "block" },
        condition: {
          urlFilter: `*://*.${domain}/*`,
          resourceTypes: ["main_frame", "sub_frame", "stylesheet", "script", "image", "font", "object", "xmlhttprequest", "ping", "media", "websocket", "other"]
        }
      }));

      // ルールを追加する前に、念のため再度既存のルールをチェックし、重複がないことを確認する
      const currentRules = await chrome.declarativeNetRequest.getDynamicRules();
      const currentRuleIds = new Set(currentRules.map(rule => rule.id));
      const rulesToAdd = rules.filter(rule => !currentRuleIds.has(rule.id));

      if (rulesToAdd.length > 0) {
        await chrome.declarativeNetRequest.updateDynamicRules({ addRules: rulesToAdd });
        console.log(`Successfully registered ${rulesToAdd.length} blocking rules.`);
      } else {
        console.log('No new rules to add or all rules already exist.');
      }
    } else {
      console.log('Blocking is currently disabled. No rules registered.');
    }

  } catch (error) {
    console.error('Error loading rules.txt or updating rules:', error);
  } finally {
    isUpdatingRules = false;
  }
}

// 拡張機能のインストール時または更新時に初期状態を設定し、ルールを更新
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(['isBlockingEnabled'], (result) => {
    const isBlockingEnabled = result.isBlockingEnabled !== false; // デフォルトは有効
    updateDynamicRules(isBlockingEnabled);
  });
});
chrome.runtime.onStartup.addListener(() => {
  chrome.storage.local.get(['isBlockingEnabled'], (result) => {
    const isBlockingEnabled = result.isBlockingEnabled !== false; // デフォルトは有効
    updateDynamicRules(isBlockingEnabled);
  });
});

// popup.js からのメッセージを受け取る
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "toggleBlocking") {
    updateDynamicRules(request.isBlockingEnabled);
  }
});