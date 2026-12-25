(() => {
  const PROFILE_KEY = "mcq_profile_v1";

  const ADJECTIVES = [
    "Thông Thái",
    "Ham Học",
    "Nhanh Nhẹn",
    "Chăm Chỉ",
    "Tò Mò",
    "Sáng Suốt",
    "Bình Tĩnh",
    "Kiên Nhẫn",
    "Tự Tin",
    "Lạc Quan",
    "Tinh Anh",
    "Bền Bỉ",
  ];

  const ANIMALS = [
    "Cú Mèo",
    "Cáo Đỏ",
    "Mèo Mun",
    "Gấu Trúc",
    "Rái Cá",
    "Hải Ly",
    "Sóc Nâu",
    "Thỏ Trắng",
    "Chim Én",
    "Cá Heo",
    "Hươu Sao",
    "Vẹt Xanh",
  ];

  function randomId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function randomName() {
    const animal = ANIMALS[Math.floor(Math.random() * ANIMALS.length)];
    const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
    const num = String(Math.floor(100 + Math.random() * 900));
    return `${animal} ${adj} #${num}`;
  }

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
      if (saved && saved.id && saved.name) return saved;
    } catch (_) {}
    const profile = { id: randomId(), name: randomName() };
    save(profile);
    return profile;
  }

  function save(profile) {
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    } catch (_) {}
  }

  function rerollName() {
    const profile = load();
    profile.name = randomName();
    save(profile);
    return profile;
  }

  function getLocalProgress() {
    const subjects = window.MCQ_SUBJECTS || [];
    const bySubject = {};
    let totalAnswered = 0;
    let totalQuestions = 0;
    let totalCorrect = 0;

    subjects.forEach((s) => {
      let answered = 0;
      try {
        const st = JSON.parse(localStorage.getItem(s.storageKey) || "{}");
        answered = Object.keys(st.answers || {}).length;
      } catch (_) {}
      const pct = s.count ? Math.min(100, Math.round((answered / s.count) * 100)) : 0;
      bySubject[s.id] = { answered, total: s.count, pct };
      totalAnswered += answered;
      totalQuestions += s.count;
    });

    const overallPct = totalQuestions ? Math.min(100, Math.round((totalAnswered / totalQuestions) * 100)) : 0;
    return {
      bySubject,
      totalAnswered,
      totalQuestions,
      totalCorrect,
      overallPct,
      updatedAt: new Date().toISOString(),
    };
  }

  let syncTimer = null;

  function syncUrl() {
    const cfg = window.MCQ_CONFIG || {};
    return cfg.reportUrl || "";
  }

  function syncProgress(force) {
    const url = syncUrl();
    if (!url) return Promise.resolve(false);
    const profile = load();
    const prog = getLocalProgress();
    const sig = JSON.stringify({
      id: profile.id,
      name: profile.name,
      bySubject: prog.bySubject,
      totalAnswered: prog.totalAnswered,
    });
    const LAST_KEY = "mcq_profile_last_sync_sig";
    try {
      if (!force && localStorage.getItem(LAST_KEY) === sig) {
        return Promise.resolve(false);
      }
    } catch (_) {}

    const payload = {
      type: "progress",
      id: profile.id,
      name: profile.name,
      bySubject: prog.bySubject,
      totalAnswered: prog.totalAnswered,
      totalQuestions: prog.totalQuestions,
      overallPct: prog.overallPct,
      updatedAt: prog.updatedAt,
    };

    return fetch(url, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
    })
      .then(() => {
        try { localStorage.setItem(LAST_KEY, sig); } catch (_) {}
        return true;
      })
      .catch(() => false);
  }

  function scheduleSync(delayMs) {
    if (!syncUrl()) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncProgress(false);
    }, delayMs || 4000);
  }

  window.MCQ_PROFILE = { load, save, rerollName, getLocalProgress, syncProgress, scheduleSync };
})();
