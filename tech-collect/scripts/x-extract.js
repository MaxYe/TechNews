(function() {
  const arts = document.querySelectorAll('article');
  const tweets = [];
  const seen = new Set();

  // ---- 文本提取 ----
  // X 于 2025-12-16 起移除了 data-testid="tweetText"（反爬改版），
  // 同时 <time> 元素、data-testid 互动指标也消失。
  // 保留旧选择器优先，失败时用结构回退。
  function getText(a) {
    const t = a.querySelector('[data-testid="tweetText"]');
    if (t) return t.innerText;
    // 回退：X 的推文正文 span 带 text-[length:inherit] 类
    const spans = [...a.querySelectorAll('span')]
      .filter(e => (e.className || '').includes('text-[length:inherit]'));
    if (!spans.length) return '';
    // 取最长且不含时间戳 formatter 噪音的
    const cand = spans
      .map(e => e.innerText || '')
      .filter(s => s.trim().length > 0 && !s.includes('__xClientTextFormatters'))
      .sort((x, y) => y.length - x.length);
    return cand[0] || '';
  }

  // ---- 日期提取 ----
  // 优先 <time datetime>；否则从内联 formatter JSON 的 timestamp（13 位 ms）解析
  function getDate(a) {
    const timeEl = a.querySelector('time');
    if (timeEl && timeEl.getAttribute('datetime')) return timeEl.getAttribute('datetime');
    const txt = a.innerText || '';
    const m = txt.match(/"timestamp":(\d{13})/);
    if (m) {
      try { return new Date(parseInt(m[1])).toISOString().slice(0, 19) + 'Z'; } catch (e) {}
    }
    return '';
  }

  // ---- 互动指标 ----
  // 旧: [data-testid="reply"]/[retweet]/[like] 的 aria-label
  // 新: 任意 aria-label，形如「5169 条回复」「25713 次转帖」「118987 次点赞」「45913 次收藏」
  function metric(a, tid, label, unitWords) {
    if (tid) {
      const el = a.querySelector('[data-testid="' + tid + '"]');
      if (el) {
        const mm = (el.getAttribute('aria-label') || '').match(/([\d,\.]+)/);
        if (mm) return parseInt(mm[1].replace(/[,\\.]/g, ''));
      }
    }
    if (label && unitWords) {
      for (const el of a.querySelectorAll('[aria-label]')) {
        const al = el.getAttribute('aria-label') || '';
        if (al.indexOf(label) < 0) continue;
        // 合并串形如「5169 条回复、25713 转帖、118987 次点赞、45913 次收藏」
        // 必须按「、」分段后取含 label 的那段，否则会取到第一个数字。
        for (const seg of al.split('、')) {
          if (seg.indexOf(label) >= 0) {
            const mm = seg.match(/([\d,\.]+)/);
            if (mm) return parseInt(mm[1].replace(/[,\\.]/g, ''));
          }
        }
        // 兜底：label 在无分隔符的串里，取紧跟 label 之前的数字
        const mm2 = al.match(new RegExp('([\\d,\\.]+)\\s*' + label));
        if (mm2) return parseInt(mm2[1].replace(/[,\\.]/g, ''));
      }
    }
    return 0;
  }

  // 浏览量：旧版从「查看」aria-label 取，现已移除 → 0
  function getViews(a) {
    for (const sel of ['a[aria-label*="查看"]', 'span[aria-label*="查看"]']) {
      const el = a.querySelector(sel);
      if (el) {
        const mm = (el.getAttribute('aria-label') || '').match(/([\d,\.]+)/);
        if (mm) return parseInt(mm[1].replace(/[,\\.]/g, ''));
      }
    }
    return 0;
  }

  function getBookmarks(a) {
    if (a.querySelector('[aria-label*="书签"]')) {
      for (const el of a.querySelectorAll('[aria-label]')) {
        const al = el.getAttribute('aria-label') || '';
        if (al.indexOf('书签') >= 0) {
          for (const p of al.split('、')) {
            if (p.indexOf('书签') >= 0) {
              const mm = p.match(/([\d,\.]+)/);
              if (mm) return parseInt(mm[1].replace(/[,\\.]/g, ''));
            }
          }
        }
      }
    }
    return metric(a, null, '次收藏', true);
  }

  arts.forEach(a => {
    const link = a.querySelector('a[href*="/status/"]');
    if (!link) return;
    const m = link.getAttribute('href').match(/\/status\/(\d+)/);
    const id = m ? m[1] : null;
    if (!id || seen.has(id)) return;
    seen.add(id);

    const text = getText(a);
    if (!text) return; // skip non-tweet articles (promos etc)

    tweets.push({
      id: id,
      text: text,
      date: getDate(a),
      replies: metric(a, 'reply', '条回复', true),
      retweets: metric(a, 'retweet', '次转帖', true),
      likes: metric(a, 'like', '次点赞', true),
      bookmarks: getBookmarks(a),
      views: getViews(a),
      url: 'https://x.com' + link.getAttribute('href').split('?')[0]
    });
  });

  return JSON.stringify({count: tweets.length, tweets: tweets});
})();
