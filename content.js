function hidePromotedTweets() {
  const cellInnerDivs = document.querySelectorAll('div[data-testid="cellInnerDiv"]');

  cellInnerDivs.forEach(cellInnerDiv => {
    // cellInnerDiv の内部で「Ad」または「プロモーション」というテキストを持つ span 要素を探す
    const promotedIndicator = Array.from(cellInnerDiv.querySelectorAll('span')).find(span => {
      const text = span.textContent.trim();
      return text === 'Ad' || text === 'プロモーション';
    });

    if (promotedIndicator) {
      cellInnerDiv.style.display = 'none';
      console.log('Hidden promoted tweet (via "Ad" or "プロモーション" text):', cellInnerDiv);
    }
  });
}

// 初回実行
hidePromotedTweets();

const observer = new MutationObserver(mutations => {
  mutations.forEach(mutation => {
    if (mutation.addedNodes.length > 0) {
      hidePromotedTweets();
    }
  });
});

observer.observe(document.body, { childList: true, subtree: true });