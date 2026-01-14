// background.js
const BLOCK_RULE_ID_START = 10000; // IDの衝突を避けるため、開始値を大きくする
let isUpdatingRules = false;

/**
 * Parse domain from whitelist entry
 * Handles patterns like: example.com, *.example.com, http://example.com/*
 * @param {string} entry - Whitelist entry
 * @returns {string|null} - Parsed domain or null if invalid
 */
function parseWhitelistDomain(entry) {
  let domain = entry.trim();

  // Remove protocol if present (http://, https://)
  domain = domain.replace(/^https?:\/\//, '');

  // Remove path and query string if present
  domain = domain.split('/')[0];

  // Remove leading wildcard (*.example.com -> example.com)
  // declarativeNetRequest automatically matches subdomains
  domain = domain.replace(/^\*\./, '');

  // Remove trailing wildcard if any
  domain = domain.replace(/\*$/, '');

  // Validate domain format (basic check)
  if (domain.length === 0 || domain.includes('*')) {
    return null; // Invalid or unsupported pattern
  }

  return domain;
}

/**
 * Load whitelist domains from whitelist.txt
 * @returns {Promise<string[]>} - Array of whitelisted domains
 */
async function loadWhitelist() {
  try {
    const response = await fetch('whitelist.txt');
    const text = await response.text();
    const domains = text.split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0 && !line.startsWith('#'))
      .map(parseWhitelistDomain)
      .filter(domain => domain !== null);

    console.log(`Loaded ${domains.length} whitelist domains:`, domains);
    return domains;
  } catch (error) {
    console.log('No whitelist.txt found or error loading it:', error.message);
    return [];
  }
}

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
      // Load block list
      const response = await fetch('rules.txt');
      const text = await response.text();
      const domains = text.split('\n')
        .map(line => line.trim())
        .filter(line => line.length > 0 && !line.startsWith('#'));

      // Load whitelist
      const whitelistDomains = await loadWhitelist();

      // Build rule condition with optional whitelist exclusion
      const buildCondition = (domain) => {
        const condition = {
          urlFilter: `*://*.${domain}/*`,
          resourceTypes: ["main_frame", "sub_frame", "stylesheet", "script", "image", "font", "object", "xmlhttprequest", "ping", "media", "websocket", "other"]
        };

        // Add whitelist exclusion if any domains are whitelisted
        if (whitelistDomains.length > 0) {
          condition.excludedInitiatorDomains = whitelistDomains;
        }

        return condition;
      };

      const rules = domains.map((domain, index) => ({
        id: BLOCK_RULE_ID_START + index,
        priority: 1,
        action: { type: "block" },
        condition: buildCondition(domain)
      }));

      // ルールを追加する前に、念のため再度既存のルールをチェックし、重複がないことを確認する
      const currentRules = await chrome.declarativeNetRequest.getDynamicRules();
      const currentRuleIds = new Set(currentRules.map(rule => rule.id));
      const rulesToAdd = rules.filter(rule => !currentRuleIds.has(rule.id));

      if (rulesToAdd.length > 0) {
        await chrome.declarativeNetRequest.updateDynamicRules({ addRules: rulesToAdd });
        console.log(`Successfully registered ${rulesToAdd.length} blocking rules.`);
        if (whitelistDomains.length > 0) {
          console.log(`Whitelist active for ${whitelistDomains.length} domains - blocking disabled on these sites.`);
        }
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

/**
 * Extract domain from URL
 * @param {string} url - Full URL
 * @returns {string|null} - Domain or null
 */
function extractDomain(url) {
  try {
    const urlObj = new URL(url);
    return urlObj.hostname;
  } catch {
    return null;
  }
}

/**
 * Check if a domain matches any whitelist entry
 * @param {string} domain - Domain to check
 * @param {string[]} whitelistDomains - Array of whitelisted domains
 * @returns {boolean} - True if whitelisted
 */
function isDomainWhitelisted(domain, whitelistDomains) {
  if (!domain) return false;

  for (const whitelistDomain of whitelistDomains) {
    // Exact match or subdomain match
    if (domain === whitelistDomain || domain.endsWith('.' + whitelistDomain)) {
      return true;
    }
  }
  return false;
}

// Cache whitelist for badge updates
let cachedWhitelist = [];

/**
 * Update the extension icon badge based on blocking state
 * @param {number} tabId - Tab ID to update badge for
 * @param {string} url - URL of the tab
 */
async function updateBadge(tabId, url) {
  const result = await chrome.storage.local.get(['isBlockingEnabled']);
  const isBlockingEnabled = result.isBlockingEnabled !== false;

  // Load whitelist if not cached
  if (cachedWhitelist.length === 0) {
    cachedWhitelist = await loadWhitelist();
  }

  const domain = extractDomain(url);
  const isWhitelisted = isDomainWhitelisted(domain, cachedWhitelist);

  // Determine effective state: blocked if enabled AND not whitelisted
  const isEffectivelyBlocking = isBlockingEnabled && !isWhitelisted;

  if (isEffectivelyBlocking) {
    chrome.action.setBadgeText({ text: 'ON', tabId });
    chrome.action.setBadgeBackgroundColor({ color: '#4CAF50', tabId }); // Green
  } else {
    chrome.action.setBadgeText({ text: 'OFF', tabId });
    chrome.action.setBadgeBackgroundColor({ color: '#F44336', tabId }); // Red
  }
}

/**
 * Update badge for all tabs
 */
async function updateAllBadges() {
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (tab.url) {
      await updateBadge(tab.id, tab.url);
    }
  }
}

/**
 * Refresh whitelist cache and update badges
 */
async function refreshWhitelistCache() {
  cachedWhitelist = await loadWhitelist();
  await updateAllBadges();
}

// 拡張機能のインストール時または更新時に初期状態を設定し、ルールを更新
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(['isBlockingEnabled'], (result) => {
    const isBlockingEnabled = result.isBlockingEnabled !== false; // デフォルトは有効
    updateDynamicRules(isBlockingEnabled);
    refreshWhitelistCache();
  });
});
chrome.runtime.onStartup.addListener(() => {
  chrome.storage.local.get(['isBlockingEnabled'], (result) => {
    const isBlockingEnabled = result.isBlockingEnabled !== false; // デフォルトは有効
    updateDynamicRules(isBlockingEnabled);
    refreshWhitelistCache();
  });
});

// タブがアクティブになったときにバッジを更新
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    if (tab.url) {
      await updateBadge(activeInfo.tabId, tab.url);
    }
  } catch (error) {
    console.log('Error updating badge on tab activation:', error);
  }
});

// タブのURLが変わったときにバッジを更新
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.url || changeInfo.status === 'complete') {
    if (tab.url) {
      await updateBadge(tabId, tab.url);
    }
  }
});

// popup.js からのメッセージを受け取る
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "toggleBlocking") {
    updateDynamicRules(request.isBlockingEnabled);
    updateAllBadges();
  } else if (request.action === "checkWhitelist") {
    // Check if current tab's domain is whitelisted
    (async () => {
      if (cachedWhitelist.length === 0) {
        cachedWhitelist = await loadWhitelist();
      }
      const domain = extractDomain(request.url);
      const isWhitelisted = isDomainWhitelisted(domain, cachedWhitelist);
      sendResponse({ isWhitelisted, domain });
    })();
    return true; // Keep message channel open for async response
  }
});