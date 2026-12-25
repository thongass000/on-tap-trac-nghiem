function doPost(e) {
  var props = PropertiesService.getScriptProperties();
  var r;
  try {
    r = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply({ ok: false, error: "bad json" });
  }

  var token = props.getProperty("GITHUB_TOKEN");
  var repo = props.getProperty("GITHUB_REPO");
  var branch = props.getProperty("GITHUB_BRANCH") || "";
  if (!token || !repo) return reply({ ok: false, error: "not configured" });

  // Branch 1: Per-user progress sync for shared leaderboard
  if (r && r.type === "progress") {
    var uid = String(r.id || "").replace(/[^a-z0-9_-]/gi, "").slice(0, 40);
    if (!uid || uid.length < 6) return reply({ ok: false, error: "bad user id" });

    var name = String(r.name || "Ẩn danh").replace(/[<>]/g, "").trim().slice(0, 60) || "Ẩn danh";
    var bySubject = {};
    if (r.bySubject && typeof r.bySubject === "object") {
      Object.keys(r.bySubject).slice(0, 20).forEach(function (k) {
        var sk = String(k).replace(/[^a-z0-9_-]/gi, "").slice(0, 30);
        var v = r.bySubject[k] || {};
        var total = Math.max(0, Math.min(100000, Number(v.total) || 0));
        var answered = Math.max(0, Math.min(total || 100000, Number(v.answered) || 0));
        var pct = total ? Math.min(100, Math.round((answered / total) * 100)) : 0;
        bySubject[sk] = { answered: answered, total: total, pct: pct };
      });
    }
    var totalQuestions = Math.max(0, Math.min(1000000, Number(r.totalQuestions) || 0));
    var totalAnswered = Math.max(0, Math.min(totalQuestions || 1000000, Number(r.totalAnswered) || 0));
    var overallPct = totalQuestions ? Math.min(100, Math.round((totalAnswered / totalQuestions) * 100)) : 0;

    var clean = {
      id: uid,
      name: name,
      bySubject: bySubject,
      totalAnswered: totalAnswered,
      totalQuestions: totalQuestions,
      overallPct: overallPct,
      updatedAt: new Date().toISOString(),
    };

    var pPath = "progress/" + uid + ".json";
    var existing = ghGetJson(repo, pPath, branch, token);
    var pBody = {
      message: "progress " + uid,
      content: Utilities.base64Encode(JSON.stringify(clean, null, 1), Utilities.Charset.UTF_8),
    };
    if (branch) pBody.branch = branch;
    if (existing && existing.sha) pBody.sha = existing.sha;

    var pRes = ghFetch(repo, pPath, "put", token, pBody);
    var pCode = pRes.getResponseCode();
    if (pCode !== 200 && pCode !== 201) {
      console.error("GitHub progress commit failed", pCode, pRes.getContentText().slice(0, 300));
      return reply({ ok: false, error: "github " + pCode });
    }
    // Invalidate leaderboard cache so fresh data shows quickly
    try { CacheService.getScriptCache().remove("leaderboard_v1"); } catch (_) {}
    return reply({ ok: true });
  }

  // Branch 2: Exam-mode attempt report (existing behavior)
  if (!r || !/^[a-z0-9]{6,40}$/.test(String(r.attemptId)) || !Array.isArray(r.items) || r.items.length > 1000) {
    return reply({ ok: false, error: "bad report" });
  }
  r.subjectId = String(r.subjectId || "x").replace(/[^a-z0-9_-]/gi, "").slice(0, 30) || "x";
  delete r.name;

  var day = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
  var path = "reports/" + r.subjectId + "/" + day + "/" + r.attemptId + ".json";
  var body = {
    message: "report " + r.subjectId + " " + r.attemptId,
    content: Utilities.base64Encode(JSON.stringify(r, null, 1), Utilities.Charset.UTF_8),
  };
  if (branch) body.branch = branch;

  var res = ghFetch(repo, path, "put", token, body);
  var code = res.getResponseCode();
  if (code !== 201 && code !== 200 && code !== 422) {
    console.error("GitHub commit failed", code, res.getContentText().slice(0, 300));
    return reply({ ok: false, error: "github " + code });
  }
  return reply({ ok: true });
}

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || "";
  if (action !== "leaderboard") {
    return reply({ ok: true, service: "mcq-report" });
  }

  var cache = CacheService.getScriptCache();
  try {
    var cached = cache.get("leaderboard_v1");
    if (cached) {
      return ContentService.createTextOutput(cached).setMimeType(ContentService.MimeType.JSON);
    }
  } catch (_) {}

  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty("GITHUB_TOKEN");
  var repo = props.getProperty("GITHUB_REPO");
  var branch = props.getProperty("GITHUB_BRANCH") || "";
  if (!token || !repo) return reply({ ok: false, error: "not configured", users: [] });

  var ref = branch ? "?ref=" + encodeURIComponent(branch) : "";
  var listRes = UrlFetchApp.fetch("https://api.github.com/repos/" + repo + "/contents/progress" + ref, {
    method: "get",
    headers: ghHeaders(token),
    muteHttpExceptions: true,
  });
  if (listRes.getResponseCode() === 404) {
    return reply({ ok: true, users: [] });
  }
  if (listRes.getResponseCode() !== 200) {
    console.error("GitHub list progress failed", listRes.getResponseCode(), listRes.getContentText().slice(0, 300));
    return reply({ ok: false, error: "github " + listRes.getResponseCode(), users: [] });
  }

  var files = JSON.parse(listRes.getContentText());
  var users = [];
  if (Array.isArray(files)) {
    files.forEach(function (f) {
      if (!f || !f.download_url || !/\.json$/i.test(f.name || "")) return;
      try {
        var r = UrlFetchApp.fetch(f.download_url, {
          method: "get",
          headers: { Authorization: "Bearer " + token },
          muteHttpExceptions: true,
        });
        if (r.getResponseCode() === 200) {
          var u = JSON.parse(r.getContentText());
          if (u && u.id) users.push(u);
        }
      } catch (_) {}
    });
  }
  users.sort(function (a, b) {
    return (Number(b.totalAnswered) || 0) - (Number(a.totalAnswered) || 0) ||
           (Number(b.overallPct) || 0) - (Number(a.overallPct) || 0);
  });

  var out = JSON.stringify({ ok: true, updatedAt: new Date().toISOString(), users: users });
  try { cache.put("leaderboard_v1", out, 30); } catch (_) {}
  return ContentService.createTextOutput(out).setMimeType(ContentService.MimeType.JSON);
}

function ghHeaders(token) {
  return {
    Authorization: "Bearer " + token,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

function ghFetch(repo, path, method, token, body) {
  return UrlFetchApp.fetch("https://api.github.com/repos/" + repo + "/contents/" + path, {
    method: method,
    contentType: "application/json",
    headers: ghHeaders(token),
    payload: JSON.stringify(body),
    muteHttpExceptions: true,
  });
}

function ghGetJson(repo, path, branch, token) {
  var ref = branch ? "?ref=" + encodeURIComponent(branch) : "";
  var res = UrlFetchApp.fetch("https://api.github.com/repos/" + repo + "/contents/" + path + ref, {
    method: "get",
    headers: ghHeaders(token),
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) return null;
  try {
    return JSON.parse(res.getContentText());
  } catch (_) {
    return null;
  }
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
