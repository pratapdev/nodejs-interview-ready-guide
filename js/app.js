// Node.js Interview Accelerator — single renderer for all chapters.
// Content lives in content/chNN-*.js and calls COURSE.register({...}). Schema: see CLAUDE.md.
(() => {
  const COURSE = (window.COURSE = { chapters: {}, register(ch) { this.chapters[ch.id] = ch; } });
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem("nia:" + k)) ?? d; } catch { return d; } },
    set(k, v) { localStorage.setItem("nia:" + k, JSON.stringify(v)); },
  };
  const el = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const DAY = 86400000;

  // ---------- loading ----------
  function loadChapters() {
    const built = window.MANIFEST.filter((m) => m.file);
    return Promise.all(built.map((m) => new Promise((res) => {
      const s = document.createElement("script");
      s.src = "content/" + m.file;
      s.onload = res;
      s.onerror = () => { console.error("Failed to load", m.file); res(); };
      document.head.appendChild(s);
    })));
  }

  // ---------- progress ----------
  const done = () => store.get("done", {});
  const isDone = (key) => !!done()[key];
  function toggleDone(key) { const d = done(); d[key] ? delete d[key] : (d[key] = Date.now()); store.set("done", d); }
  function lessonsOf(ch) { return ch ? ch.lessons : []; }
  function chapterPct(ch) {
    const ls = lessonsOf(ch); if (!ls.length) return 0;
    return Math.round((ls.filter((l) => isDone(ch.id + "/" + l.id)).length / ls.length) * 100);
  }
  function noteWeak(key, title, wrong) {
    const w = store.get("weak", {});
    const cur = w[key] || { title, count: 0 };
    cur.count = Math.max(0, cur.count + (wrong ? 1 : -1));
    cur.count ? (w[key] = cur) : delete w[key];
    store.set("weak", w);
  }

  // ---------- flashcards (Leitner boxes) ----------
  const INTERVALS = [0, 0, 1, 3, 7, 16]; // days per box 1..5
  function allCards() {
    const out = [];
    for (const m of window.MANIFEST) {
      const ch = COURSE.chapters[m.id]; if (!ch) continue;
      (ch.flashcards || []).forEach((c, i) => out.push({ ...c, id: ch.id + ":" + i, ch: ch.title }));
    }
    return out;
  }
  function dueCards() {
    const st = store.get("cards", {}); const now = Date.now();
    return allCards().filter((c) => !st[c.id] || st[c.id].due <= now);
  }
  function grade(id, ok) {
    const st = store.get("cards", {}); const cur = st[id] || { box: 1 };
    cur.box = ok ? Math.min(5, cur.box + 1) : 1;
    cur.due = Date.now() + INTERVALS[cur.box] * DAY;
    st[id] = cur; store.set("cards", st);
  }

  // ---------- browser JS runner (sandboxed iframe) ----------
  function runJS(code, out) {
    out.textContent = "";
    const id = Math.random().toString(36).slice(2);
    const f = document.createElement("iframe");
    f.setAttribute("sandbox", "allow-scripts");
    f.style.display = "none";
    const onMsg = (e) => { if (e.data && e.data.id === id) out.textContent += e.data.line + "\n"; };
    const cleanup = () => { window.removeEventListener("message", onMsg); f.remove(); };
    window.addEventListener("message", onMsg);
    const boot = `const __s=(l)=>parent.postMessage({id:${JSON.stringify(id)},line:l},'*');
const __f=(a)=>a.map(x=>typeof x==='string'?x:(x instanceof Error?x.name+': '+x.message:(()=>{try{return JSON.stringify(x)}catch{return String(x)}})())).join(' ');
console.log=console.info=(...a)=>__s(__f(a));console.error=console.warn=(...a)=>__s(__f(a));
window.onerror=(m)=>__s('Uncaught '+m);window.onunhandledrejection=(e)=>__s('Unhandled rejection: '+((e.reason&&e.reason.message)||e.reason));`;
    f.srcdoc = `<script>${boot}<\/script><script>${code.replace(/<\/script/gi, "<\\/script")}<\/script>`;
    document.body.appendChild(f);
    setTimeout(cleanup, 4000); // ponytail: 4s window collects timer output; raise if lessons need longer timers
  }

  // ---------- blocks ----------
  const R = {};
  const ctx = { ch: null, lesson: null };

  R.text = (b) => el(`<div>${b.html}</div>`);
  R.heading = (b) => el(`<h2>${esc(b.text)}</h2>`);
  R.callout = (b) => el(`<div class="callout ${b.kind || ""}"><div class="callout-title">${esc(b.title || "")}</div>${b.html}</div>`);
  R.diagram = (b) => el(`<figure class="card diagram">${b.svg || b.html}<figcaption>${b.caption || ""}</figcaption></figure>`);

  R.code = (b) => {
    const box = el(`<div class="codebox"></div>`);
    if (b.run) {
      const ta = el(`<textarea class="code" spellcheck="false" aria-label="Editable code"></textarea>`);
      ta.value = b.code; ta.rows = Math.min(24, b.code.split("\n").length + 1);
      const bar = el(`<div class="codebar"><span class="label">Runs in your browser's JavaScript engine (not Node.js)</span><button class="primary">▶ Run</button><button>Reset</button><button>Copy</button></div>`);
      const out = el(`<div class="output" aria-live="polite">Press Run to see output</div>`);
      const [run, reset, copy] = bar.querySelectorAll("button");
      run.onclick = () => runJS(ta.value, out);
      reset.onclick = () => { ta.value = b.code; out.textContent = "Press Run to see output"; };
      copy.onclick = () => navigator.clipboard.writeText(ta.value).then(() => (copy.textContent = "Copied ✓"));
      box.append(ta, bar, out);
    } else {
      box.append(el(`<pre><code>${esc(b.code)}</code></pre>`));
      const bar = el(`<div class="codebar"><span class="label">${esc(b.label || (b.lang === "node" ? "Run locally with Node.js" : b.lang || ""))}</span><button>Copy</button></div>`);
      const copy = bar.querySelector("button");
      copy.onclick = () => navigator.clipboard.writeText(b.code).then(() => (copy.textContent = "Copied ✓"));
      box.append(bar);
    }
    if (b.output != null) box.append(el(`<div class="output-label">Expected output</div>`), el(`<pre class="output">${esc(b.output)}</pre>`));
    if (b.note) box.append(el(`<div>${b.note}</div>`));
    return box;
  };

  function choiceBlock(q, options, answer, explain, onResult) {
    const c = el(`<div><div>${q}</div><div class="options"></div><div class="explain hidden"></div></div>`);
    const opts = c.querySelector(".options"); const ex = c.querySelector(".explain");
    options.forEach((o, i) => {
      const btn = el(`<button>${o}</button>`); // trusted HTML like q (D23)
      btn.onclick = () => {
        if (opts.dataset.done) return; opts.dataset.done = 1;
        opts.children[answer].classList.add("right");
        if (i !== answer) btn.classList.add("wrong");
        ex.innerHTML = (i === answer ? "✅ Correct. " : "❌ Not quite. ") + explain;
        ex.classList.remove("hidden");
        onResult && onResult(i === answer);
      };
      opts.append(btn);
    });
    return c;
  }

  R.predict = (b) => {
    const c = el(`<div class="card"><div class="callout-title">🔮 Predict the output</div></div>`);
    c.append(el(`<pre class="codebox"><code>${esc(b.code)}</code></pre>`));
    c.append(choiceBlock(b.question || "What does this print?", b.options, b.answer, b.explain));
    return c;
  };

  R.quiz = (b) => {
    const c = el(`<div class="card"><div class="callout-title">✅ Knowledge check</div></div>`);
    const key = ctx.ch.id + "/" + ctx.lesson.id; const title = ctx.lesson.title;
    b.questions.forEach((q, n) => c.append(choiceBlock(`<h3>${n + 1}. ${q.q}</h3>`, q.options, q.answer, q.explain, (ok) => noteWeak(key, title, !ok))));
    return c;
  };

  R.interviewer = (b) => {
    const c = el(`<div class="card">
      <div class="meta"><span>🎤 Interviewer says…</span>${b.level ? `<span class="badge">${esc(b.level)}</span>` : ""}${b.priority ? badge(b.priority) : ""}</div>
      <p class="iv-q">“${b.q}”</p>
      <div class="codebar"><button class="primary">⏱ 60-second drill</button><button>Show answer</button><span class="timer hidden"></span></div>
      <div class="answer hidden">
        <div class="iv-section"><b>Spoken answer (30–60 s)</b>${b.short}</div>
        ${b.detail ? `<div class="iv-section"><b>Deeper explanation</b>${b.detail}</div>` : ""}
        ${b.wrong ? `<div class="iv-section"><b>Common wrong answer</b>${b.wrong}</div>` : ""}
        ${b.followup ? `<div class="iv-section"><b>Likely follow-up</b>${b.followup}</div>` : ""}
      </div></div>`);
    const [drill, show] = c.querySelectorAll("button"); const t = c.querySelector(".timer"); const ans = c.querySelector(".answer");
    let iv;
    const reveal = () => { clearInterval(iv); t.classList.add("hidden"); ans.classList.remove("hidden"); };
    show.onclick = reveal;
    drill.onclick = () => {
      clearInterval(iv); let s = 60; t.classList.remove("hidden"); t.textContent = "Answer aloud: 60s";
      iv = setInterval(() => { s--; t.textContent = `Answer aloud: ${s}s`; if (s <= 0) reveal(); }, 1000);
    };
    return c;
  };

  // Filterable question bank + timed mock mode. b.questions = interviewer fields + topic.
  R.bank = (b) => {
    const qs = b.questions;
    const opt = (xs) => [...new Set(xs)].map((x) => `<option>${esc(x)}</option>`).join("");
    const c = el(`<div class="card"><div class="callout-title">🗂 ${esc(b.title || "Question bank")}</div>
      <div class="bank-bar"><input type="search" placeholder="Filter text…" aria-label="Filter questions">
      <select aria-label="Topic"><option value="">All topics</option>${opt(qs.map((q) => q.topic))}</select>
      <select aria-label="Level"><option value="">All levels</option>${opt(qs.map((q) => q.level))}</select>
      <button class="primary">⏱ Timed mock (${b.mock || 5} random)</button></div>
      <div class="meta bank-count"></div><div class="bank-list"></div></div>`);
    const [text, topic, level] = c.querySelectorAll("input, select"); const mockBtn = c.querySelector("button");
    const list = c.querySelector(".bank-list"); const count = c.querySelector(".bank-count");
    const filtered = () => qs.filter((q) => (!topic.value || q.topic === topic.value) && (!level.value || q.level === level.value)
      && (!text.value || JSON.stringify(q).toLowerCase().includes(text.value.toLowerCase())));
    const draw = () => { const f = filtered(); count.textContent = `${f.length} of ${qs.length} questions`; list.innerHTML = ""; f.forEach((q) => list.append(R.interviewer(q))); };
    text.oninput = topic.onchange = level.onchange = draw;
    mockBtn.onclick = () => {
      const pick = filtered().map((q) => [Math.random(), q]).sort((x, y) => x[0] - y[0]).slice(0, b.mock || 5).map((p) => p[1]);
      let i = 0;
      const next = () => {
        list.innerHTML = "";
        if (i >= pick.length) { count.textContent = "Mock done. Note the questions you hesitated on and re-drill them tomorrow."; const back = el(`<button>Back to the bank</button>`); back.onclick = draw; list.append(back); return; }
        count.textContent = `Mock question ${i + 1} of ${pick.length}: answer aloud before the timer ends`;
        const card = R.interviewer(pick[i++]); list.append(card, el(`<button class="primary">Next question ▶</button>`));
        card.querySelector("button").click(); list.lastChild.onclick = next;
      };
      next();
    };
    draw();
    return c;
  };

  R.bughunt = (b) => {
    const c = el(`<div class="card"><div class="callout-title">🐞 Bug hunt</div><div>${b.html || "Find the bug."}</div></div>`);
    c.append(el(`<pre class="codebox"><code>${esc(b.code)}</code></pre>`));
    const bar = el(`<div class="codebar">${b.hint ? "<button>Hint</button>" : ""}<button class="primary">Reveal</button></div>`);
    const hint = el(`<div class="explain hidden">💡 ${b.hint || ""}</div>`); const sol = el(`<div class="explain hidden">${b.answer}</div>`);
    const btns = bar.querySelectorAll("button");
    if (b.hint) btns[0].onclick = () => hint.classList.remove("hidden");
    btns[btns.length - 1].onclick = () => sol.classList.remove("hidden");
    c.append(bar, hint, sol);
    return c;
  };

  R.exercise = (b) => {
    const c = el(`<div class="card"><div class="callout-title">🛠 ${b.kind === "independent" ? "Independent" : "Guided"} exercise: ${esc(b.title)}</div>${b.html}</div>`);
    if (b.solution) {
      const btn = el(`<button>Show solution</button>`); const sol = el(`<div class="hidden"></div>`);
      sol.append(R.code({ code: b.solution, lang: b.lang || "node", output: b.output }));
      btn.onclick = () => sol.classList.toggle("hidden");
      c.append(btn, sol);
    }
    return c;
  };

  R.list = (b) => {
    const icons = { mistakes: "⚠️", takeaways: "📌", checklist: "☑️", followups: "❓" };
    const c = el(`<div class="card"><div class="callout-title">${icons[b.style] || ""} ${esc(b.title)}</div></div>`);
    if (b.style === "checklist") {
      const ul = el(`<ul class="checklist"></ul>`); const key = "chk:" + ctx.ch.id + "/" + ctx.lesson.id; const st = store.get(key, {});
      b.items.forEach((it, i) => {
        const li = el(`<li><label><input type="checkbox"> ${it}</label></li>`); const box = li.querySelector("input");
        box.checked = !!st[i]; box.onchange = () => { st[i] = box.checked; store.set(key, st); };
        ul.append(li);
      });
      c.append(ul);
    } else c.append(el(`<ul>${b.items.map((i) => `<li>${i}</li>`).join("")}</ul>`));
    return c;
  };

  R.stepper = (b) => {
    const c = el(`<div class="card stepper"><div class="callout-title">▶ ${esc(b.title)}</div>${b.note ? `<div class="meta">${b.note}</div>` : ""}<div class="dots"></div><div class="step-body"></div><div class="codebar"><button>◀ Back</button><button class="primary">Next ▶</button><button>Restart</button></div></div>`);
    const body = c.querySelector(".step-body"); const dots = c.querySelector(".dots"); const [prev, next, restart] = c.querySelectorAll("button");
    b.steps.forEach(() => dots.append(document.createElement("span")));
    let i = 0;
    const lanesHtml = (lanes) => lanes ? `<div class="lanes">${Object.entries(lanes).map(([k, v]) => `<div class="lane"><b>${esc(k)}</b>${v.map((x) => `<span class="chip">${esc(x)}</span>`).join("")}</div>`).join("")}</div>` : "";
    const draw = () => {
      const s = b.steps[i];
      body.innerHTML = `<p><b>Step ${i + 1}/${b.steps.length}: ${esc(s.label)}</b></p>${s.html || ""}${lanesHtml(s.lanes)}`;
      [...dots.children].forEach((d, n) => d.classList.toggle("on", n <= i));
      prev.disabled = i === 0; next.disabled = i === b.steps.length - 1;
    };
    prev.onclick = () => { i--; draw(); }; next.onclick = () => { i++; draw(); }; restart.onclick = () => { i = 0; draw(); };
    draw();
    return c;
  };

  R.table = (b) => el(`<div class="card table-wrap"><table><thead><tr>${b.head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
  R.refs = (b) => el(`<div class="card"><div class="callout-title">📚 Official references</div><ul>${b.links.map((l) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.title)}</a></li>`).join("")}</ul></div>`);

  function badge(p) {
    const cls = { "Must know": "must", "Should know": "should", "Advanced awareness": "advanced" }[p] || "";
    return `<span class="badge ${cls}">${esc(p)}</span>`;
  }

  // ---------- pages ----------
  const main = () => $("#main");
  function setMain(node, title) {
    const m = main(); m.innerHTML = ""; m.append(node);
    document.title = (title ? title + " · " : "") + "Node.js Interview Accelerator";
    m.focus({ preventScroll: true }); window.scrollTo(0, 0);
  }

  function renderLesson(ch, idx) {
    const l = ch.lessons[idx]; ctx.ch = ch; ctx.lesson = l;
    const key = ch.id + "/" + l.id;
    const page = el(`<article></article>`);
    page.append(el(`<div class="meta"><a href="#/${ch.id}">${esc(ch.title)}</a> · Lesson ${idx + 1} of ${ch.lessons.length}</div>`));
    page.append(el(`<h1>${esc(l.title)}</h1>`));
    page.append(el(`<div class="meta">${badge(l.priority)}${l.crash ? '<span class="badge crash">⚡ 2-day crash route</span>' : ""}${l.minutes ? `<span>⏱ ~${l.minutes} min</span>` : ""}</div>`));
    for (const b of l.blocks) {
      const fn = R[b.type];
      page.append(fn ? fn(b) : el(`<div class="callout warn">Unknown block type: ${esc(b.type)}</div>`));
    }
    const doneBtn = el(`<button class="${isDone(key) ? "" : "primary"}">${isDone(key) ? "✓ Completed (undo)" : "Mark lesson complete"}</button>`);
    doneBtn.onclick = () => { toggleDone(key); renderNav(); renderLesson(ch, idx); };
    const nav = el(`<div class="lesson-nav"></div>`);
    nav.append(idx > 0 ? el(`<a class="pill" href="#/${ch.id}/${ch.lessons[idx - 1].id}">◀ ${esc(ch.lessons[idx - 1].title)}</a>`) : el("<span></span>"));
    nav.append(doneBtn);
    nav.append(idx < ch.lessons.length - 1 ? el(`<a class="pill" href="#/${ch.id}/${ch.lessons[idx + 1].id}">${esc(ch.lessons[idx + 1].title)} ▶</a>`)
      : el(`<a class="pill" href="#/${ch.id}/boss">🏆 Boss round ▶</a>`));
    page.append(nav);
    setMain(page, l.title);
  }

  function renderChapter(ch) {
    ctx.ch = ch; ctx.lesson = { id: "_overview", title: ch.title };
    const page = el(`<article></article>`);
    page.append(el(`<div class="meta">Day ${window.MANIFEST.find((m) => m.id === ch.id).day} · ${badge(ch.priority || "Must know")}</div>`));
    page.append(el(`<h1>${esc(ch.title)}</h1>`));
    if (ch.ticket) page.append(R.callout({ kind: "story", title: "🎫 Your ticket at TaskFlow", html: ch.ticket }));
    if (ch.intro) page.append(el(`<div>${ch.intro}</div>`));
    page.append(el(`<div class="progress" aria-label="Chapter progress"><div style="width:${chapterPct(ch)}%"></div></div>`));
    const list = el(`<ol></ol>`);
    ch.lessons.forEach((l) => list.append(el(`<li><a href="#/${ch.id}/${l.id}">${esc(l.title)}</a> ${isDone(ch.id + "/" + l.id) ? "✓" : ""} ${l.crash ? '<span class="badge crash">⚡</span>' : ""}</li>`)));
    page.append(list);
    if (ch.boss && ch.boss.length) page.append(el(`<p><a class="pill" href="#/${ch.id}/boss">🏆 Boss round: ${ch.boss.length} interview questions</a></p>`));
    setMain(page, ch.title);
  }

  function renderBoss(ch) {
    ctx.ch = ch; ctx.lesson = { id: "boss", title: ch.title + " (boss round)" };
    const page = el(`<article><div class="meta"><a href="#/${ch.id}">${esc(ch.title)}</a></div><h1>🏆 Boss round</h1>
      <p>A mini mock interview. For each question, start the 60-second drill and answer <b>aloud</b> before you reveal the model answer. If you struggled, mark the lesson for review.</p></article>`);
    (ch.boss || []).forEach((q) => page.append(R.interviewer(q)));
    setMain(page, "Boss round");
  }

  function renderReview() {
    const due = dueCards(); const page = el(`<article><h1>🧠 Flashcard review</h1><p class="meta">Spaced repetition: cards you get right come back later; misses come back soon. ${due.length} due now · ${allCards().length} total.</p></article>`);
    if (!due.length) { page.append(el(`<div class="card">Nothing due. Come back tomorrow, or finish more chapters to unlock cards. 🎉</div>`)); return setMain(page, "Review"); }
    let i = 0; const card = el(`<div class="card flash"></div>`); page.append(card);
    const draw = () => {
      if (i >= due.length) { card.innerHTML = `<p>Session done. Reviewed ${due.length} cards. ✅</p>`; updateDuePill(); return; }
      const c = due[i];
      card.innerHTML = `<div class="meta">${esc(c.ch)} · ${i + 1}/${due.length}</div><p class="iv-q">${c.q}</p><div class="ans hidden"><hr>${c.a}</div><div class="codebar"><button class="primary">Show answer</button></div>`;
      const bar = card.querySelector(".codebar");
      bar.querySelector("button").onclick = () => {
        card.querySelector(".ans").classList.remove("hidden");
        bar.innerHTML = ""; const good = el(`<button class="primary">I knew it</button>`); const bad = el(`<button>I missed it</button>`);
        good.onclick = () => { grade(c.id, true); i++; draw(); }; bad.onclick = () => { grade(c.id, false); i++; draw(); };
        bar.append(good, bad); good.focus();
      };
    };
    draw(); setMain(page, "Review");
  }

  function renderSearch(q) {
    const needle = q.toLowerCase(); const page = el(`<article><h1>Search: “${esc(q)}”</h1></article>`); const ul = el(`<ul></ul>`);
    for (const m of window.MANIFEST) {
      const ch = COURSE.chapters[m.id]; if (!ch) continue;
      ch.lessons.forEach((l) => { if (JSON.stringify(l).toLowerCase().includes(needle)) ul.append(el(`<li><a href="#/${ch.id}/${l.id}">${esc(l.title)}</a> <span class="meta">${esc(ch.title)}</span></li>`)); });
      (ch.boss || []).forEach((b) => { if (JSON.stringify(b).toLowerCase().includes(needle)) ul.append(el(`<li><a href="#/${ch.id}/boss">🎤 ${esc(b.q.replace(/<[^>]+>/g, ""))}</a> <span class="meta">${esc(ch.title)}</span></li>`)); });
    }
    page.append(ul.children.length ? ul : el(`<p>No matches in the chapters built so far.</p>`));
    setMain(page, "Search");
  }

  function renderDashboard() {
    const built = window.MANIFEST.filter((m) => COURSE.chapters[m.id]);
    const allLessons = built.flatMap((m) => COURSE.chapters[m.id].lessons.map((l) => ({ ch: COURSE.chapters[m.id], l })));
    const doneCount = allLessons.filter(({ ch, l }) => isDone(ch.id + "/" + l.id)).length;
    const pct = allLessons.length ? Math.round((doneCount / allLessons.length) * 100) : 0;
    const weak = Object.entries(store.get("weak", {})).sort((a, b) => b[1].count - a[1].count).slice(0, 6);
    const crash = allLessons.filter(({ l }) => l.crash);
    const days = [1, 2, 3, 4, 5, 6, 7].map((d) => ({ d, chs: window.MANIFEST.filter((m) => m.day === d) }));
    const page = el(`<article>
      <h1>Dashboard</h1>
      <p class="meta">${built.length} of ${window.MANIFEST.length} chapters built · ${doneCount}/${allLessons.length} lessons completed · ${dueCards().length} flashcards due</p>
      <div class="progress"><div style="width:${pct}%"></div></div>
      <div class="grid2">
        <div class="card"><div class="callout-title">🗓 7-day plan (2–3 h/day)</div>
          ${days.map(({ d, chs }) => `<div><b>Day ${d}</b>: ${chs.map((m) => COURSE.chapters[m.id] ? `<a href="#/${m.id}">${esc(m.title)}</a>` : `<span class="meta">${esc(m.title)} (not built yet)</span>`).join(" · ")}</div>`).join("")}
        </div>
        <div class="card"><div class="callout-title">⚡ 2-day crash route</div>
          <p class="meta">Only lessons tagged ⚡. Day 1: runtime, async, Express, CRUD. Day 2: data, auth, security, testing, production, mock interview.</p>
          <ol>${crash.map(({ ch, l }) => `<li><a href="#/${ch.id}/${l.id}">${esc(l.title)}</a> ${isDone(ch.id + "/" + l.id) ? "✓" : ""}</li>`).join("") || "<li>No crash lessons built yet</li>"}</ol>
        </div>
        <div class="card"><div class="callout-title">🎯 Weak topics</div>
          ${weak.length ? `<ul>${weak.map(([k, v]) => `<li><a href="#/${k.split("/")[0]}/${k.split("/")[1]}">${esc(v.title)}</a>: ${v.count} missed</li>`).join("")}</ul>` : "<p class='meta'>Wrong quiz answers show up here so you know what to revisit.</p>"}
        </div>
        <div class="card"><div class="callout-title">🧠 Daily habit</div>
          <ol><li>Do your <a href="#/review">due flashcards</a> (5 min)</li><li>One lesson: predict → read → run → explain aloud</li><li>Finish with the chapter's boss round</li></ol>
        </div>
      </div>
      <div class="callout warn"><div class="callout-title">Honesty rule</div>This course gets you interview-ready fast. It does not replace years of production experience. In interviews, say clearly what you have <i>built</i> and what you have <i>studied</i>.</div>
    </article>`);
    setMain(page, "Dashboard");
  }

  // ---------- nav + routing ----------
  function renderNav() {
    const [, cid, lid] = location.hash.split("/");
    let html = ""; let lastDay = -1;
    for (const m of window.MANIFEST) {
      if (m.day !== lastDay) { html += `<div class="nav-day">${m.day ? "Day " + m.day : "Start"}</div>`; lastDay = m.day; }
      const ch = COURSE.chapters[m.id];
      if (!ch) { html += `<span class="nav-ch planned" title="Built in a later session">${esc(m.title)}</span>`; continue; }
      const pct = chapterPct(ch);
      html += `<a class="nav-ch ${cid === m.id ? "active" : ""}" href="#/${m.id}">${esc(ch.title)}${pct === 100 ? '<span class="tick">✓</span>' : pct ? `<span class="tick">${pct}%</span>` : ""}</a>`;
      if (cid === m.id) html += `<div class="nav-lessons">${ch.lessons.map((l) => `<a class="${lid === l.id ? "active" : ""}" href="#/${m.id}/${l.id}">${isDone(m.id + "/" + l.id) ? "✓ " : ""}${esc(l.title)}</a>`).join("")}<a class="${lid === "boss" ? "active" : ""}" href="#/${m.id}/boss">🏆 Boss round</a></div>`;
    }
    $("#nav").innerHTML = html;
  }
  function updateDuePill() { $("#due-pill").textContent = `Flashcards (${dueCards().length})`; }

  function route() {
    document.body.classList.remove("nav-open");
    const [, a, b] = location.hash.split("/");
    renderNav(); updateDuePill();
    if (a === "review") return renderReview();
    if (a && a.startsWith("search")) return renderSearch(decodeURIComponent(location.hash.split("?q=")[1] || ""));
    const ch = COURSE.chapters[a];
    if (!ch) return renderDashboard();
    if (b === "boss") return renderBoss(ch);
    const idx = ch.lessons.findIndex((l) => l.id === b);
    return idx >= 0 ? renderLesson(ch, idx) : renderChapter(ch);
  }

  // ---------- boot ----------
  const theme = store.get("theme", matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  document.documentElement.dataset.theme = theme;
  $("#theme-btn").onclick = () => { const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; document.documentElement.dataset.theme = t; store.set("theme", t); };
  $(".menu-btn").onclick = (e) => { const open = document.body.classList.toggle("nav-open"); e.currentTarget.setAttribute("aria-expanded", open); };
  $("#search").addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.value.trim()) location.hash = "#/search?q=" + encodeURIComponent(e.target.value.trim()); });
  window.addEventListener("hashchange", route);
  loadChapters().then(route);
})();
