// Summit: a self-paced advanced learning app. No build step, no dependencies.
// Content lives in content/*.md (copied in by the program's sync script) and is listed in content/index.json.
// Progress is stored only in this browser (localStorage), never sent anywhere.
(function () {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const app = $('#app');

  // ---------- storage ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem('summit:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('summit:' + k, JSON.stringify(v)); } catch (e) {} },
  };
  const settings = () => store.get('settings', null);
  const checks = () => store.get('checks', {});

  // ---------- content ----------
  let INDEX = null;
  const docCache = {};
  async function loadIndex() {
    if (!INDEX) INDEX = await (await fetch('content/index.json')).json();
    return INDEX;
  }
  async function getDoc(path) {
    if (docCache[path] == null) {
      const r = await fetch('content/' + path.split('/').map(encodeURIComponent).join('/'));
      if (!r.ok) throw new Error('Not found: ' + path);
      docCache[path] = await r.text();
    }
    return docCache[path];
  }
  const docInfo = path => INDEX.docs.find(d => d.path === path);

  // ---------- helpers ----------
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const slug = s => s.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-');
  function resolvePath(base, rel) {
    const parts = base.split('/'); parts.pop();
    for (const seg of rel.split('/')) {
      if (seg === '..') parts.pop();
      else if (seg !== '.' && seg !== '') parts.push(seg);
    }
    return parts.join('/') + (rel.endsWith('/') ? '/' : '');
  }
  function subjectOf(path) {
    if (/-math-/.test(path)) return ['math', 'Math'];
    if (/-ela-/.test(path)) return ['ela', 'ELA'];
    if (/-science-/.test(path)) return ['science', 'Science'];
    if (/-social-studies-/.test(path)) return ['social', 'Social'];
    if (/research/.test(path)) return ['research', 'Research'];
    return ['', 'Unit'];
  }
  const cleanTitle = t => t.replace(/^Unit Plan\s*[—–-]\s*/i, '').replace(/^Grade \d+\s+/i, '');
  function toast(msg) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), 2200);
  }
  function weekKey(d = new Date()) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
    const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return t.getUTCFullYear() + '-W' + String(Math.ceil(((t - y) / 864e5 + 1) / 7)).padStart(2, '0');
  }

  // ---------- markdown ----------
  function link(text, url, base) {
    if (/^(https?:|mailto:)/.test(url)) return `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;
    if (url.startsWith('#')) return `<a href="javascript:void(0)" data-anchor="${url.slice(1)}">${text}</a>`;
    const [p, hash] = url.split('#');
    const path = resolvePath(base, decodeURIComponent(p));
    if (path.endsWith('.md')) return `<a href="#/doc/${path}${hash ? '::' + hash : ''}">${text}</a>`;
    if (path.startsWith('curriculum/units')) return `<a href="#/units">${text}</a>`;
    return `<a href="#/library">${text}</a>`;
  }
  function inline(s, base) {
    s = esc(s);
    const codes = [];
    s = s.replace(/`([^`]+)`/g, (m, c) => { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => link(t, u.replace(/&amp;/g, '&'), base));
    s = s.replace(/\*\*([^*]+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?![\w*])/g, '$1<em>$2</em>');
    s = s.replace(/\[(KY|TN)\]/g, (m, st) => `<span class="badge ${st.toLowerCase()}">${st}</span>`);
    s = s.replace(/\u0000(\d+)\u0000/g, (m, i) => '<code>' + codes[i] + '</code>');
    return s;
  }
  const splitRow = l => {
    let t = l.trim(); if (t.startsWith('|')) t = t.slice(1); if (t.endsWith('|')) t = t.slice(0, -1);
    return t.split('|').map(c => c.trim());
  };
  const isListLine = l => /^\s*([-*+]|\d+\.)\s+/.test(l);
  const isBlockStart = (l, next) => /^#{1,6}\s/.test(l) || l.startsWith('```') || l.startsWith('>') || isListLine(l) ||
    /^(-{3,}|\*{3,})\s*$/.test(l) || (l.trim().startsWith('|') && next != null && /^\s*\|?\s*:?-{2,}/.test(next));

  // opts.unitKey: turn the "Core learning sequence" table into a checklist
  function md(src, base, opts = {}) {
    const lines = src.replace(/\r/g, '').split('\n');
    const out = []; let i = 0; let lastHeading = '';
    while (i < lines.length) {
      const l = lines[i];
      if (!l.trim()) { i++; continue; }
      if (l.startsWith('```')) {
        const buf = []; i++;
        while (i < lines.length && !lines[i].startsWith('```')) buf.push(lines[i++]);
        i++; out.push('<pre><code>' + esc(buf.join('\n')) + '</code></pre>'); continue;
      }
      const h = l.match(/^(#{1,6})\s+(.*)/);
      if (h) {
        lastHeading = h[2];
        out.push(`<h${h[1].length} id="${slug(h[2])}">${inline(h[2], base)}</h${h[1].length}>`); i++; continue;
      }
      if (/^(-{3,}|\*{3,})\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
      if (l.trim().startsWith('|') && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
        const head = splitRow(l); i += 2; const rows = [];
        while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(splitRow(lines[i++]));
        const checklist = opts.unitKey && /learning sequence/i.test(lastHeading);
        const done = checklist ? checks() : {};
        let t = '<div class="table-wrap"><table><thead><tr>' + (checklist ? '<th>✓</th>' : '') +
          head.map(c => `<th>${inline(c, base)}</th>`).join('') + '</tr></thead><tbody>';
        rows.forEach((r, ri) => {
          const key = opts.unitKey + '#' + ri;
          t += `<tr${checklist && done[key] ? ' class="done"' : ''}>` +
            (checklist ? `<td class="chk"><input type="checkbox" data-key="${esc(key)}"${done[key] ? ' checked' : ''} aria-label="Done"></td>` : '') +
            r.map(c => `<td>${inline(c, base)}</td>`).join('') + '</tr>';
        });
        out.push(t + '</tbody></table></div>'); continue;
      }
      if (l.startsWith('>')) {
        const buf = [];
        while (i < lines.length && lines[i].startsWith('>')) buf.push(lines[i++].replace(/^>\s?/, ''));
        out.push('<blockquote>' + md(buf.join('\n'), base) + '</blockquote>'); continue;
      }
      if (isListLine(l)) {
        const items = [];
        while (i < lines.length && lines[i].trim()) {
          const m = lines[i].match(/^(\s*)([-*+]|\d+\.)\s+(.*)/);
          if (m) items.push({ indent: m[1].length, type: /\d/.test(m[2]) ? 'ol' : 'ul', text: m[3] });
          else if (/^\s+\S/.test(lines[i]) && items.length) items[items.length - 1].text += ' ' + lines[i].trim();
          else break;
          i++;
        }
        let html = ''; const stack = [];
        for (const it of items) {
          while (stack.length && it.indent < stack[stack.length - 1].indent) html += '</li></' + stack.pop().type + '>';
          if (!stack.length || it.indent > stack[stack.length - 1].indent) { html += '<' + it.type + '>'; stack.push(it); }
          else html += '</li>';
          let txt = inline(it.text, base);
          txt = txt.replace(/^\[ \]\s*/, '<span class="task">☐</span>').replace(/^\[x\]\s*/i, '<span class="task">☑</span>');
          html += '<li>' + txt;
        }
        while (stack.length) html += '</li></' + stack.pop().type + '>';
        out.push(html); continue;
      }
      const buf = [l]; i++;
      while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i], lines[i + 1])) buf.push(lines[i++]);
      out.push('<p>' + inline(buf.join(' '), base) + '</p>');
    }
    return out.join('\n');
  }

  // Pull the lesson rows out of a unit's "Core learning sequence" table
  function lessonRows(src) {
    const lines = src.split('\n'); let inSeq = false;
    for (let i = 0; i < lines.length; i++) {
      if (/^#{1,6}\s/.test(lines[i])) inSeq = /learning sequence/i.test(lines[i]);
      else if (inSeq && lines[i].trim().startsWith('|') && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] || '')) {
        const rows = []; i += 2;
        while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(splitRow(lines[i++]));
        return rows;
      }
    }
    return [];
  }
  async function unitProgress(path) {
    const rows = lessonRows(await getDoc(path)); const c = checks();
    const done = rows.filter((r, i) => c[path + '#' + i]).length;
    const nextIdx = rows.findIndex((r, i) => !c[path + '#' + i]);
    return { total: rows.length, done, pct: rows.length ? Math.round(done / rows.length * 100) : 0, next: nextIdx >= 0 ? rows[nextIdx] : null };
  }
  const strip = s => s.replace(/\*\*|`|\*/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

  // ---------- deadlines (public programs; see state-alignment files) ----------
  const DEADLINES = [
    { t: 'Ask about a gifted evaluation', when: 'Any time (a parent has to ask)', grades: [6, 12], states: ['TN'], note: 'TN: "Intellectually Gifted" goes through an IEP; the school needs parent consent to test.' },
    { t: 'Ask about gifted services (GSSP)', when: 'Any time', grades: [6, 12], states: ['KY'], note: 'KY: ask the district gifted coordinator; services are written in a GSSP.' },
    { t: 'Vanderbilt Summer Academy', when: 'Applications Dec 15, 2026 to Mar 14, 2027', date: '2027-03-14', grades: [6, 11], states: ['KY', 'TN'], note: 'For rising grades 7–12 · Nashville · pty.vanderbilt.edu' },
    { t: 'WKU SCATS summer camp', when: 'Spring 2027 (check wku.edu/gifted)', date: '2027-06-01', grades: [6, 8], states: ['KY', 'TN'], note: 'Grades 6–8 · Bowling Green, KY' },
    { t: 'WKU VAMPY summer program', when: 'Spring (check wku.edu/gifted)', grades: [7, 10], states: ['KY', 'TN'], note: 'Grades 7–10 · check eligibility' },
    { t: 'TN Governor\'s Schools', when: 'Applications due in November of grade 10', grades: [10, 11], states: ['TN'], note: 'Summer programs for rising 11th & 12th graders; nominated by your high school' },
    { t: 'Gatton Academy / Craft Academy', when: 'Apply in grade 10', grades: [9, 10], states: ['KY'], note: 'Residential STEM academies for grades 11–12 · Kentucky residents' },
    { t: 'KY Governor\'s School for the Arts', when: 'Applications due in January', grades: [10, 11], states: ['KY'], note: 'Current sophomores & juniors' },
    { t: 'KY Governor\'s School for Entrepreneurs', when: 'Spring application, summer program', grades: [9, 11], states: ['KY'], note: 'Free · no GPA or test requirement' },
    { t: 'KY Governor\'s Scholars Program', when: 'Nominated in grade 11', grades: [11, 11], states: ['KY'], note: 'Summer program for rising seniors' },
    { t: 'TN Dual Enrollment Grant', when: 'Due June 30 each year', grades: [11, 12], states: ['TN'], note: 'Pays for college classes in grades 11–12' },
  ];

  const WEEK = [
    { id: 'm1', label: 'Math', when: 'Mon · 30–40 min' },
    { id: 'm2', label: 'Math', when: 'Wed · 30–40 min' },
    { id: 's1', label: 'Science or reading/writing', when: 'Tue/Thu · 30–40 min' },
    { id: 'p1', label: 'Big project or extension', when: 'Weekend · ~1 hr' },
  ];

  // ---------- views ----------
  function setNav(name) { $$('#nav a').forEach(a => a.classList.toggle('active', a.dataset.nav === name)); }

  function setupForm(s) {
    s = s || { grade: 6, state: 'both' };
    const g = [6, 7, 8, 9, 10, 11, 12].map(n => `<option value="${n}"${s.grade == n ? ' selected' : ''}>Grade ${n}</option>`).join('');
    const st = [['both', 'Both (KY & TN)'], ['KY', 'Kentucky'], ['TN', 'Tennessee']]
      .map(([v, t]) => `<option value="${v}"${s.state === v ? ' selected' : ''}>${t}</option>`).join('');
    return `<div class="row">
      <label class="field">Grade<select id="setGrade">${g}</select></label>
      <label class="field">State<select id="setState">${st}</select></label>
      <span class="spacer"></span><button class="btn" id="saveSetup">Save</button></div>`;
  }
  function bindSetup(after) {
    $('#saveSetup').onclick = () => {
      store.set('settings', { grade: +$('#setGrade').value, state: $('#setState').value });
      toast('Saved'); after();
    };
  }
  function stateMatch(states, st) { return st === 'both' || states.includes(st); }

  async function viewHome() {
    setNav('home');
    await loadIndex();
    const s = settings();
    if (!s) {
      app.innerHTML = `<section class="hero"><h1>Welcome to Summit ⛰️</h1>
        <p>Your self-paced advanced learning program. Pick your grade and state to get started.</p></section>
        <div class="card accent">${setupForm()}</div>`;
      bindSetup(viewHome); return;
    }
    const wk = weekKey(); const weeks = store.get('weeks', {}); const thisWeek = weeks[wk] || {};
    let streak = 0; { const d = new Date(); if (!WEEK.every(w => thisWeek[w.id])) d.setDate(d.getDate() - 7);
      while (true) { const k = weekKey(d); if (weeks[k] && WEEK.every(w => weeks[k][w.id])) { streak++; d.setDate(d.getDate() - 7); } else break; } }

    let cur = store.get('current', null);
    const units = INDEX.docs.filter(d => d.section === 'units');
    const mine = units.filter(u => (u.grade || 9) === Math.min(s.grade, 9) || (s.grade >= 9 && u.grade === 9));
    let curHtml;
    if (cur && docInfo(cur)) {
      const p = await unitProgress(cur); const info = docInfo(cur);
      curHtml = `<div class="card accent"><h2>🎯 Current unit</h2>
        <h3>${esc(cleanTitle(info.title))}</h3>
        <div class="bar"><i style="width:${p.pct}%"></i></div>
        <div class="pct">${p.done} of ${p.total} lessons done (${p.pct}%)</div>
        ${p.next ? `<p style="margin-top:.6rem"><strong>Next up:</strong> ${esc(strip(p.next[0]))}: ${esc(strip(p.next[1] || ''))}</p>`
                 : `<p style="margin-top:.6rem">🎉 Unit complete! Pick your next one.</p>`}
        <div class="row" style="margin-top:.8rem"><a class="btn" href="#/doc/${cur}">${p.next ? 'Continue' : 'Review'}</a>
        <a class="btn ghost" href="#/units">All units</a></div></div>`;
    } else {
      const first = mine.find(u => /math/.test(u.path)) || units[0];
      curHtml = `<div class="card accent"><h2>🎯 Start here</h2>
        <p>Begin with <strong>${esc(cleanTitle(first.title))}</strong>. Take the pretest first. Anything you already know, you get to skip.</p>
        <div class="row" style="margin-top:.8rem"><a class="btn" href="#/doc/${first.path}">Open unit</a>
        <a class="btn ghost" href="#/units">Browse units</a></div></div>`;
    }

    const dls = DEADLINES.filter(d => stateMatch(d.states, s.state) && s.grade >= d.grades[0] && s.grade <= d.grades[1] &&
      (!d.date || d.date >= new Date().toISOString().slice(0, 10)));

    app.innerHTML = `<section class="hero"><h1>${greeting()} 👋</h1>
      <p>Grade ${s.grade} · ${s.state === 'both' ? 'Kentucky & Tennessee' : s.state === 'KY' ? 'Kentucky' : 'Tennessee'} · <a href="#/settings">change</a></p></section>
      ${curHtml}
      <div class="card"><h2>📅 This week <span class="spacer"></span>${streak ? `<span class="streak">🔥 ${streak} week streak</span>` : ''}</h2>
        <p class="muted">About 3 hours on top of school. Check things off as you go; it resets every Monday.</p>
        <ul class="checks">${WEEK.map(w => `<li><label class="${thisWeek[w.id] ? 'done' : ''}"><input type="checkbox" data-week="${w.id}"${thisWeek[w.id] ? ' checked' : ''}>
          <span>${w.label}</span><small>${w.when}</small></label></li>`).join('')}</ul></div>
      <div class="card"><h2>⏰ Coming up for you</h2>
        ${dls.length ? `<ul class="dl">${dls.map(d => `<li><strong>${esc(d.t)}</strong><div class="when">${esc(d.when)}</div><div class="note">${esc(d.note || '')}</div></li>`).join('')}</ul>`
          : '<p class="muted">Nothing right now.</p>'}</div>
      <div class="grid" style="margin-top:1rem">
        <a class="card" style="text-decoration:none;color:inherit" href="#/doc/curriculum/${s.grade <= 8 ? 'grade-' + s.grade : 'high-school-9-12'}.md"><h2>🗺️ My grade plan</h2><p class="muted">Courses, units and this year's big project.</p></a>
        <a class="card" style="text-decoration:none;color:inherit" href="#/doc/rubrics/README.md"><h2>📏 Rubrics</h2><p class="muted">How your work gets scored, from 1 to 4.</p></a>
      </div>`;

    $$('[data-week]').forEach(cb => cb.onchange = () => {
      const w = store.get('weeks', {}); w[wk] = w[wk] || {}; w[wk][cb.dataset.week] = cb.checked; store.set('weeks', w);
      cb.parentElement.classList.toggle('done', cb.checked);
      if (WEEK.every(x => w[wk][x.id])) { toast('🔥 Week complete!'); viewHome(); }
    });
  }
  function greeting() { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }

  async function viewUnits() {
    setNav('units'); await loadIndex();
    const s = settings() || { grade: 6 }; const cur = store.get('current', null);
    const units = INDEX.docs.filter(d => d.section === 'units');
    const groups = [[6, 'Grade 6'], [7, 'Grade 7'], [8, 'Grade 8'], [9, 'High School']];
    const myG = Math.min(s.grade, 9);
    groups.sort((a, b) => (b[0] === myG) - (a[0] === myG));
    let html = `<section class="hero"><h1>📚 Units</h1><p>Full unit plans. Open one, take the pretest, then check off lessons as you go.</p></section>`;
    for (const [g, name] of groups) {
      const list = units.filter(u => (u.grade || 9) === g);
      if (!list.length) continue;
      const items = await Promise.all(list.map(async u => {
        const p = await unitProgress(u.path); const [cls, label] = subjectOf(u.path);
        return `<li><a href="#/doc/${u.path}"><span class="chip ${cls}">${label}</span>
          <span style="flex:1">${esc(cleanTitle(u.title))}${u.path === cur ? ' <span class="chip you">current</span>' : ''}</span>
          <span class="mini"><div class="bar"><i style="width:${p.pct}%"></i></div><div class="pct">${p.pct}%</div></span></a></li>`;
      }));
      html += `<h2 class="section">${name}${g === myG ? ' <span class="chip you">your grade</span>' : ''}</h2><ul class="doclist">${items.join('')}</ul>`;
    }
    app.innerHTML = html;
  }

  async function viewLibrary() {
    setNav('library'); await loadIndex();
    const s = settings() || { state: 'both' };
    const sec = (title, filter, emoji) => {
      const list = INDEX.docs.filter(filter);
      return list.length ? `<h2 class="section">${emoji} ${title}</h2><ul class="doclist">${list.map(d =>
        `<li><a href="#/doc/${d.path}"><span style="flex:1">${esc(d.title)}</span></a></li>`).join('')}</ul>` : '';
    };
    const stateFirst = d => s.state === 'both' || d.path.includes(s.state === 'KY' ? 'kentucky' : 'tennessee');
    app.innerHTML = `<section class="hero"><h1>🗂️ Library</h1><p>Everything else in the program.</p></section>` +
      sec('Start', d => d.section === 'start', '⭐') +
      sec('Grade plans', d => d.section === 'grades', '🗺️') +
      sec('State guides', d => d.section === 'state-alignment' && stateFirst(d), '🏛️') +
      sec('Rubrics', d => d.section === 'rubrics', '📏') +
      sec('How the program works', d => d.section === 'program', '🧭') +
      sec('Templates (printable)', d => d.section === 'templates', '🖨️') +
      (s.state !== 'both' ? sec('Other state', d => d.section === 'state-alignment' && !stateFirst(d), '🗺️') : '');
  }

  async function viewDoc(path, anchor) {
    setNav(path.startsWith('curriculum/units') ? 'units' : 'library');
    await loadIndex();
    let src;
    try { src = await getDoc(path); } catch (e) {
      app.innerHTML = `<p class="pad center muted">That page isn't available. <a href="#/">Go home</a></p>`; return;
    }
    const isUnit = path.startsWith('curriculum/units/');
    let bar = '';
    if (isUnit) {
      const p = await unitProgress(path); const cur = store.get('current', null) === path;
      bar = `<div class="doc-toolbar"><div class="row">
        <a class="btn ghost small" href="#/units">← Units</a>
        <span class="spacer"></span>
        <span class="pct" id="unitPct">${p.done}/${p.total} lessons</span>
        ${cur ? '<span class="chip you">current unit</span>' : '<button class="btn small" id="makeCur">Make this my unit</button>'}
        <button class="btn ghost small" onclick="window.print()">Print</button></div>
        <div class="bar"><i id="unitBar" style="width:${p.pct}%"></i></div></div>`;
    } else {
      bar = `<div class="doc-toolbar"><div class="row"><a class="btn ghost small" href="javascript:history.back()">← Back</a>
        <span class="spacer"></span><button class="btn ghost small" onclick="window.print()">Print</button></div></div>`;
    }
    const tip = isUnit ? `<blockquote><p>✅ Check off lessons in <strong>Core learning sequence</strong> as you finish them. Your progress saves on this device.</p></blockquote>` : '';
    app.innerHTML = bar + tip + `<article class="md">${md(src, path, { unitKey: isUnit ? path : null })}</article>`;
    window.scrollTo(0, 0);
    if (anchor) { const el = document.getElementById(anchor); if (el) el.scrollIntoView(); }

    $$('[data-anchor]', app).forEach(a => a.onclick = () => { const el = document.getElementById(a.dataset.anchor); if (el) el.scrollIntoView(); });
    const mk = $('#makeCur');
    if (mk) mk.onclick = () => { store.set('current', path); toast('Set as your current unit'); viewDoc(path); };
    $$('td.chk input', app).forEach(cb => cb.onchange = async () => {
      const c = checks(); if (cb.checked) c[cb.dataset.key] = Date.now(); else delete c[cb.dataset.key];
      store.set('checks', c); cb.closest('tr').classList.toggle('done', cb.checked);
      if (!store.get('current', null)) {
        store.set('current', path);
        const b = $('#makeCur'); if (b) b.outerHTML = '<span class="chip you">current unit</span>';
      }
      const p = await unitProgress(path);
      $('#unitBar').style.width = p.pct + '%'; $('#unitPct').textContent = `${p.done}/${p.total} lessons`;
      if (p.pct === 100 && cb.checked) toast('🎉 Unit complete!');
    });
  }

  async function viewSearch(q) {
    setNav('search'); await loadIndex();
    app.innerHTML = `<section class="hero"><h1>🔍 Search</h1></section>
      <div class="row" style="margin-top:1rem"><input type="search" id="q" placeholder="Try: ratios, rubric, Governor's School…" style="flex:1" value="${esc(q || '')}"></div>
      <ul class="results" id="res"></ul>`;
    const input = $('#q'); input.focus();
    let timer;
    const run = async () => {
      const term = input.value.trim(); history.replaceState(null, '', '#/search' + (term ? '?q=' + encodeURIComponent(term) : ''));
      const res = $('#res');
      if (term.length < 2) { res.innerHTML = ''; return; }
      await Promise.all(INDEX.docs.map(d => getDoc(d.path).catch(() => '')));
      const rx = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const hits = INDEX.docs.map(d => {
        const text = strip(docCache[d.path] || ''); const m = text.match(rx);
        if (!m && !rx.test(d.title)) return null;
        const count = (text.match(new RegExp(rx.source, 'gi')) || []).length + (rx.test(d.title) ? 10 : 0);
        const at = m ? m.index : 0;
        const snip = text.slice(Math.max(0, at - 60), at + 120).replace(/[|#>\n]+/g, ' ');
        return { d, count, snip };
      }).filter(Boolean).sort((a, b) => b.count - a.count).slice(0, 30);
      res.innerHTML = hits.length ? hits.map(h => `<li><a href="#/doc/${h.d.path}"><strong>${esc(h.d.title)}</strong>
        <div class="snip">…${esc(h.snip).replace(new RegExp(esc(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), m => '<mark>' + m + '</mark>')}…</div></a></li>`).join('')
        : '<li class="muted">No matches.</li>';
    };
    input.oninput = () => { clearTimeout(timer); timer = setTimeout(run, 200); };
    if (q) run();
  }

  function viewSettings() {
    setNav('settings');
    const c = checks();
    app.innerHTML = `<section class="hero"><h1>⚙️ Me</h1><p>Your settings and progress. Everything stays on this device.</p></section>
      <div class="card"><h2>Grade & state</h2>${setupForm(settings())}</div>
      <div class="card"><h2>Back up your progress</h2>
        <p class="muted">Progress is saved in this browser only. Download a backup to move it to another device.</p>
        <p style="margin:.5rem 0">${Object.keys(c).length} lessons checked off.</p>
        <div class="row"><button class="btn" id="exp">Download backup</button>
        <label class="btn ghost">Restore backup<input type="file" id="imp" accept=".json,application/json" hidden></label></div></div>
      <div class="card"><h2>Start over</h2><p class="muted">Clears all checkmarks, weeks and your current unit on this device.</p>
        <div class="row" style="margin-top:.6rem"><button class="btn ghost" id="reset">Reset progress</button></div></div>
      <div class="card"><h2>Install</h2><p class="muted">On a computer or Android: use the <strong>Install app</strong> button (or the install icon in the address bar).
        On iPhone/iPad: tap <strong>Share</strong> → <strong>Add to Home Screen</strong>. Once installed, Summit works offline.</p></div>`;
    bindSetup(viewSettings);
    $('#exp').onclick = () => {
      const data = {}; for (const k of ['settings', 'checks', 'weeks', 'current']) data[k] = store.get(k, null);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
      a.download = 'summit-progress-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
    };
    $('#imp').onchange = async e => {
      try {
        const data = JSON.parse(await e.target.files[0].text());
        for (const k of ['settings', 'checks', 'weeks', 'current']) if (data[k] != null) store.set(k, data[k]);
        toast('Backup restored'); viewSettings();
      } catch (err) { toast('That file didn\'t work'); }
    };
    $('#reset').onclick = () => {
      if (!confirm('Clear all your progress on this device?')) return;
      for (const k of ['checks', 'weeks', 'current']) localStorage.removeItem('summit:' + k);
      toast('Progress cleared'); viewSettings();
    };
  }

  // ---------- router ----------
  async function route() {
    const h = decodeURIComponent(location.hash.slice(1) || '/');
    try {
      if (h.startsWith('/doc/')) { const [p, a] = h.slice(5).split('::'); await viewDoc(p, a); }
      else if (h.startsWith('/units')) await viewUnits();
      else if (h.startsWith('/library')) await viewLibrary();
      else if (h.startsWith('/search')) await viewSearch(new URLSearchParams(h.split('?')[1] || '').get('q'));
      else if (h.startsWith('/settings')) viewSettings();
      else await viewHome();
    } catch (e) {
      console.error(e);
      app.innerHTML = `<p class="pad center muted">Something went wrong loading this page. If you're offline, open Summit once while online first.<br><a href="#/">Go home</a></p>`;
    }
    if (!h.startsWith('/doc/')) window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  route();

  // ---------- PWA ----------
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
  let deferred = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('#installBtn').hidden = false; });
  $('#installBtn').onclick = async () => {
    if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('#installBtn').hidden = true;
  };
  window.addEventListener('appinstalled', () => { $('#installBtn').hidden = true; toast('Summit installed'); });
})();
