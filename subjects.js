(() => {
  const SUBJECTS = [
    {
      id: "en",
      name: "Tiếng Anh 1",
      desc: "Chương 1 — ngữ pháp và từ vựng",
      icon: "📘",
      file: "data/en.js?v=7",
      storageKey: "chuong1_mcq_state_v2",
      count: 906,
    },
    {
      id: "hoa",
      name: "Hoá học",
      desc: "Bài 1–7: nguyên tử, liên kết, nhiệt động, động hóa, dung dịch, điện ly, oxy hóa - khử",
      icon: "🧪",
      file: "data/hoa.js?v=7",
      storageKey: "hoa_mcq_state_v1",
      count: 221,
    },
    {
      id: "xstk",
      name: "Xác suất thống kê",
      desc: "Biến cố, phân phối, thống kê mô tả, ước lượng, kiểm định, tương quan và hồi quy",
      icon: "📊",
      file: "data/xstk.js?v=8",
      storageKey: "xstk_mcq_state_v1",
      count: 300,
      numbering: "global",
    },
    {
      id: "shdt",
      name: "Sinh học đại cương và di truyền",
      desc: "Bài 1–10: tế bào, phân bào, phát sinh giao tử, sinh học phát triển, di truyền, NST, sinh học phân tử, sinh thái",
      icon: "🧬",
      file: "data/shdt.js?v=1",
      storageKey: "shdt_mcq_state_v1",
      count: 300,
    },
    {
      id: "tin",
      name: "Tin học",
      desc: "Windows, Word, Excel, PowerPoint, Internet — đúng/sai, trắc nghiệm và ngân hàng câu hỏi có sẵn đáp án",
      icon: "💻",
      file: "data/tin.js?v=1",
      storageKey: "tin_mcq_state_v1",
      count: 1290,
    },
  ];

  const SET_SIZE = 25;
  const params = new URLSearchParams(window.location.search);
  const current = SUBJECTS.find((s) => s.id === params.get("subject")) || SUBJECTS[0];

  function getSets(all) {
    const groups = window.MCQ_GROUPS;
    if (Array.isArray(groups) && groups.length) {
      return groups.map((g) => {
        const qs = all.filter((q) => q.bai === g.key);
        return { key: `bai_${g.key}`, label: `${g.label} (${qs.length} câu)`, questions: qs };
      });
    }
    const sets = [];
    for (let i = 0; i * SET_SIZE < all.length; i++) {
      const start = i * SET_SIZE + 1;
      const end = Math.min((i + 1) * SET_SIZE, all.length);
      sets.push({ key: `set_${i}`, label: `Bộ ${i + 1} (${start}–${end})`, questions: all.slice(i * SET_SIZE, end) });
    }
    return sets;
  }

  function qLabel(q) {
    return q.bai !== undefined && current.numbering !== "global" ? `${q.bai}.${q.orig}` : String(q.orig);
  }

  function url(page) {
    return `${page}?subject=${encodeURIComponent(current.id)}`;
  }

  window.MCQ_SUBJECTS = SUBJECTS;
  window.MCQ = { subject: current, getSets, qLabel, url };

  if (document.currentScript && document.currentScript.dataset.loadData !== undefined) {
    document.write(`<script src="${current.file}"><\/script>`);
  }
})();
