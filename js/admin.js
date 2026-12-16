// Private gym tracker. Data lives in Firestore under users/{uid}; the security rules
// (set in the Firebase console) allow a single account ID, so signing in with any
// other Google account shows the "No access" screen and reads nothing.
import { firebaseConfig } from './admin-config.js';
import { EXERCISES, MUSCLES, EQUIP, slug } from './admin-exercises.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = (o) => JSON.parse(JSON.stringify(o));
const num = (v) => (v === '' || v == null || isNaN(Number(v))) ? null : Number(v);
const uid6 = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

// ---------- Dates ----------
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = (s) => new Date(s + 'T00:00:00');
const today = () => iso(new Date());
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const DAY_NAME = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
const dayKey = (s) => DAYS[parse(s).getDay()];
const fmtDate = (s, long) => parse(s).toLocaleDateString('en-GB', long ? { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short', year: '2-digit' });
const weekStart = (s) => addDays(s, -((parse(s).getDay() + 6) % 7)); // Monday

// ---------- State ----------
const META0 = { custom: [], hidden: [], names: {}, plan: {} };
const S = { sessions: {}, cardio: [], meta: clone(META0) };
const ui = {
  tab: 'workout', date: today(),
  pick: { workout: MUSCLES[0], routine: MUSCLES[0] },
  planDay: dayKey(today()),
  prog: { ex: null, metric: null },
  exFilter: { muscle: 'All', equip: 'all' }
};
let store = null, ready = false, draft = null, saveTimer = null, chartPts = [];

// ---------- Exercise library ----------
const allEx = () => [
  ...EXERCISES.map(e => ({ ...e, name: S.meta.names[e.id] || e.name })),
  ...S.meta.custom.map(e => ({ ...e, custom: true }))
];
const exById = (id) => allEx().find(e => e.id === id);
const visibleEx = () => allEx().filter(e => !S.meta.hidden.includes(e.id));
const exName = (entry) => exById(entry.ex)?.name || entry.name;
const doneSets = (entry) => (entry.sets || []).filter(s => s.reps > 0);
const fmtSet = (s) => s.kg > 0 ? `${s.kg}×${s.reps}` : `${s.reps} reps`;

const lastFor = (exId, before) => {
  const dates = Object.keys(S.sessions).filter(d => d < before).sort().reverse();
  for (const d of dates) {
    const e = (S.sessions[d].entries || []).find(x => x.ex === exId);
    const sets = e ? doneSets(e) : [];
    if (sets.length) return { date: d, sets };
  }
  return null;
};

// ---------- Views ----------
const VIEWS = ['vLoading', 'vSetup', 'vLogin', 'vDenied', 'vApp'];
const show = (id) => VIEWS.forEach(v => { $('#' + v).hidden = v !== id; });
const status = (t) => { $('#saveStatus').textContent = t; };
const view = $('#view');

const pickerHtml = (key, btn) => {
  const m = ui.pick[key];
  return `<div class="ad-picker">
    <label>Muscle<select data-pick="${key}">${MUSCLES.map(x => `<option${x === m ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
    <label class="ad-grow">Exercise<select data-pickex="${key}">${exOptions(m)}</select></label>
    <button class="ad-btn ad-btn-primary" type="button" data-act="${key}-add">${btn}</button>
  </div>`;
};
const exOptions = (m) => visibleEx().filter(e => e.muscle === m).map(e => `<option value="${e.id}">${esc(e.name)} · ${EQUIP[e.equip] || ''}</option>`).join('');

// ---------- Workout ----------
const emptyDraft = (date) => ({ date, notes: '', entries: [] });
const loadDraft = (date) => { flush(); ui.date = date; draft = S.sessions[date] ? clone(S.sessions[date]) : emptyDraft(date); };

const schedule = () => { status('Saving…'); clearTimeout(saveTimer); saveTimer = setTimeout(flush, 700); };
function flush() {
  if (!saveTimer) return;
  clearTimeout(saveTimer); saveTimer = null;
  const d = {
    date: draft.date, notes: draft.notes || '', updatedAt: Date.now(),
    entries: draft.entries.map(e => ({ ex: e.ex, name: e.name, muscle: e.muscle, sets: e.sets.map(s => ({ kg: num(s.kg), reps: num(s.reps), target: num(s.target) })) }))
  };
  let p;
  if (!d.entries.length && !d.notes) { delete S.sessions[d.date]; p = store.deleteSession(d.date); }
  else { S.sessions[d.date] = d; p = store.saveSession(d.date, d); }
  status('Saved');
  Promise.resolve(p).catch(err => status('Not saved: ' + (err.code || err.message)));
}

const R = {};
R.workout = () => {
  const plan = S.meta.plan[dayKey(draft.date)] || [];
  const dn = DAY_NAME[dayKey(draft.date)];
  let banner = '';
  if (!draft.entries.length) {
    banner = plan.length
      ? `<div class="ad-card ad-banner"><span><strong>${dn} plan:</strong> ${plan.length} exercise${plan.length === 1 ? '' : 's'}</span><button class="ad-btn ad-btn-primary" type="button" data-act="load-plan">Load plan</button></div>`
      : `<p class="ad-muted">No plan for ${dn}. Add exercises below, or set one up in Routine.</p>`;
  }
  const cards = draft.entries.map((e, i) => {
    const last = lastFor(e.ex, draft.date);
    const rows = e.sets.map((s, j) => {
      const ls = last && (last.sets[j] || last.sets[last.sets.length - 1]);
      return `<tr class="${s.reps > 0 ? 'is-done' : ''}">
        <th scope="row">${j + 1}</th>
        <td><input type="number" inputmode="decimal" min="0" step="0.5" aria-label="Set ${j + 1} weight in kg" data-e="${i}" data-s="${j}" data-f="kg" value="${s.kg ?? ''}" placeholder="${ls && ls.kg != null ? ls.kg : 'kg'}"></td>
        <td><input type="number" inputmode="numeric" min="0" step="1" aria-label="Set ${j + 1} reps" data-e="${i}" data-s="${j}" data-f="reps" value="${s.reps ?? ''}" placeholder="${s.target ?? (ls ? ls.reps : 'reps')}"></td>
        <td class="ad-set-acts">
          <button class="ad-icon" type="button" data-act="fill-set" data-e="${i}" data-s="${j}" title="Mark done with the suggested values" aria-label="Mark set ${j + 1} done">✓</button>
          <button class="ad-icon" type="button" data-act="rm-set" data-e="${i}" data-s="${j}" aria-label="Remove set ${j + 1}">×</button>
        </td></tr>`;
    }).join('');
    return `<section class="ad-card ad-ex">
      <header><h3>${esc(exName(e))}</h3><span class="ad-tag">${esc(e.muscle)}</span>
        <button class="ad-icon" type="button" data-act="rm-ex" data-e="${i}" aria-label="Remove ${esc(exName(e))}">×</button></header>
      <p class="ad-muted ad-small">${last ? `Last time (${fmtDate(last.date)}): ${last.sets.map(fmtSet).join(', ')}` : 'First time logging this exercise.'}</p>
      <table class="ad-sets"><thead><tr><th scope="col">Set</th><th scope="col">kg</th><th scope="col">Reps</th><th scope="col"><span class="ad-sr">Actions</span></th></tr></thead><tbody>${rows}</tbody></table>
      <button class="ad-btn ad-btn-sm" type="button" data-act="add-set" data-e="${i}">+ Add set</button>
    </section>`;
  }).join('');
  const done = draft.entries.reduce((n, e) => n + doneSets(e).length, 0);
  const total = draft.entries.reduce((n, e) => n + e.sets.length, 0);
  return `<div class="ad-datebar">
      <button class="ad-btn ad-btn-sm" type="button" data-act="day" data-n="-1" aria-label="Previous day">‹</button>
      <input type="date" id="wDate" value="${draft.date}" aria-label="Workout date">
      <button class="ad-btn ad-btn-sm" type="button" data-act="day" data-n="1" aria-label="Next day">›</button>
      ${draft.date !== today() ? '<button class="ad-btn ad-btn-sm" type="button" data-act="day" data-n="0">Today</button>' : ''}
      <span class="ad-muted ad-small">${fmtDate(draft.date, true)}${total ? ` · ${done}/${total} sets done` : ''}</span>
    </div>
    ${banner}${cards}
    <section class="ad-card"><h3>Add exercise</h3>${pickerHtml('workout', 'Add')}</section>
    <label class="ad-notes">Notes<textarea id="wNotes" rows="2" placeholder="How it went, injuries, sleep…">${esc(draft.notes)}</textarea></label>
    <p class="ad-muted ad-small">A set counts once it has reps. Leave kg empty for bodyweight; for holds such as planks, enter seconds as reps.</p>`;
};

// ---------- Routine ----------
R.routine = () => {
  const d = ui.planDay, plan = S.meta.plan[d] || [];
  const items = plan.map((p, i) => {
    const e = exById(p.ex);
    return `<li class="ad-plan-item">
      <div class="ad-grow"><strong>${esc(e ? e.name : p.name)}</strong><span class="ad-muted ad-small"> · ${esc(e ? e.muscle : p.muscle)}</span></div>
      <label class="ad-inline"><input type="number" inputmode="numeric" min="1" max="20" value="${p.sets}" data-plan="${i}" data-f="sets" aria-label="Sets"> sets</label>
      <label class="ad-inline">× <input type="number" inputmode="numeric" min="1" max="200" value="${p.reps}" data-plan="${i}" data-f="reps" aria-label="Reps"> reps</label>
      <span class="ad-set-acts">
        <button class="ad-icon" type="button" data-act="plan-up" data-i="${i}" aria-label="Move up"${i === 0 ? ' disabled' : ''}>↑</button>
        <button class="ad-icon" type="button" data-act="plan-down" data-i="${i}" aria-label="Move down"${i === plan.length - 1 ? ' disabled' : ''}>↓</button>
        <button class="ad-icon" type="button" data-act="plan-rm" data-i="${i}" aria-label="Remove">×</button>
      </span></li>`;
  }).join('');
  return `<div class="ad-chips" role="group" aria-label="Day of the week">${WEEK.map(k => {
      const n = (S.meta.plan[k] || []).length;
      return `<button type="button" class="ad-chip" data-act="plan-day" data-d="${k}" aria-pressed="${k === d}">${DAY_NAME[k].slice(0, 3)}<small>${n || 'rest'}</small></button>`;
    }).join('')}</div>
    <section class="ad-card"><h3>${DAY_NAME[d]}</h3>
      ${plan.length ? `<ul class="ad-plan">${items}</ul>` : '<p class="ad-muted">Rest day. Add exercises to plan a workout.</p>'}
    </section>
    <section class="ad-card"><h3>Add to ${DAY_NAME[d]}</h3>${pickerHtml('routine', 'Add')}</section>`;
};

// ---------- History ----------
const sessionStats = (s) => {
  const entries = s.entries || [];
  const sets = entries.reduce((n, e) => n + doneSets(e).length, 0);
  const vol = entries.reduce((n, e) => n + doneSets(e).reduce((v, x) => v + (x.kg || 0) * x.reps, 0), 0);
  return { sets, vol, muscles: [...new Set(entries.map(e => e.muscle))] };
};
R.history = () => {
  const dates = Object.keys(S.sessions).sort().reverse();
  if (!dates.length) return '<p class="ad-muted">No workouts logged yet.</p>';
  return `<ul class="ad-list">${dates.map(d => {
    const s = S.sessions[d], st = sessionStats(s);
    return `<li class="ad-card ad-hist">
      <div class="ad-grow"><strong>${fmtDate(d, true)}</strong>
        <div class="ad-muted ad-small">${st.muscles.map(esc).join(', ') || 'Notes only'} · ${(s.entries || []).length} exercises · ${st.sets} sets${st.vol ? ` · ${Math.round(st.vol).toLocaleString('en-IN')} kg volume` : ''}</div>
        ${s.notes ? `<div class="ad-small">${esc(s.notes)}</div>` : ''}</div>
      <button class="ad-btn ad-btn-sm" type="button" data-act="hist-open" data-d="${d}">Open</button>
      <button class="ad-btn ad-btn-sm" type="button" data-act="hist-rm" data-d="${d}">Delete</button></li>`;
  }).join('')}</ul>`;
};

// ---------- Progress ----------
const METRICS = {
  top: { label: 'Top weight', unit: 'kg', fn: (sets) => Math.max(0, ...sets.map(s => s.kg || 0)) },
  e1rm: { label: 'Estimated 1-rep max', unit: 'kg', fn: (sets) => round(Math.max(0, ...sets.map(s => (s.kg || 0) * (1 + s.reps / 30)))) },
  vol: { label: 'Volume (kg × reps)', unit: 'kg', fn: (sets) => sets.reduce((v, s) => v + (s.kg || 0) * s.reps, 0) },
  reps: { label: 'Most reps in a set', unit: 'reps', fn: (sets) => Math.max(0, ...sets.map(s => s.reps)) }
};
const seriesFor = (exId, metric) => Object.keys(S.sessions).sort().map(d => {
  const e = (S.sessions[d].entries || []).find(x => x.ex === exId);
  const sets = e ? doneSets(e) : [];
  return sets.length ? { date: d, v: METRICS[metric].fn(sets) } : null;
}).filter(Boolean);

const CW = 400, CH = 230; // chart viewBox, sized so text stays readable on a phone
const niceStep = (span, n) => { const raw = span / n, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; };
const chartHtml = (pts, unit) => {
  const W = CW, H = CH, L = 40, Rt = 14, T = 12, B = 28;
  const vs = pts.map(p => p.v);
  let lo = Math.min(...vs), hi = Math.max(...vs);
  if (lo === hi) { lo = Math.max(0, lo - 1); hi = hi + 1; }
  const step = niceStep(hi - lo, 4);
  lo = Math.max(0, Math.floor(lo / step) * step); hi = Math.ceil(hi / step) * step;
  const t0 = parse(pts[0].date).getTime(), t1 = parse(pts[pts.length - 1].date).getTime();
  const x = (d) => t1 === t0 ? (L + W - Rt) / 2 : L + (parse(d).getTime() - t0) / (t1 - t0) * (W - L - Rt);
  const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  chartPts = pts.map(p => ({ ...p, x: x(p.date), y: y(p.v), unit }));
  let grid = '';
  for (let v = lo; v <= hi + 1e-9; v += step) grid += `<line class="g" x1="${L}" x2="${W - Rt}" y1="${y(v)}" y2="${y(v)}"/><text class="t" x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${round(v, 2)}</text>`;
  const first = chartPts[0], last = chartPts[chartPts.length - 1];
  const xl = `<text class="t" x="${first.x}" y="${H - 8}" text-anchor="${chartPts.length > 1 ? 'start' : 'middle'}">${fmtDate(first.date)}</text>` +
    (chartPts.length > 1 ? `<text class="t" x="${last.x}" y="${H - 8}" text-anchor="end">${fmtDate(last.date)}</text>` : '');
  const line = chartPts.length > 1 ? `<polyline class="l" points="${chartPts.map(p => `${round(p.x)},${round(p.y)}`).join(' ')}"/>` : '';
  const dots = chartPts.length <= 40 ? chartPts.map(p => `<circle class="d" cx="${round(p.x)}" cy="${round(p.y)}" r="4"/>`).join('') : '';
  return `<div class="ad-chart"><svg data-chart viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart, ${pts.length} sessions, from ${first.v} to ${last.v} ${unit}">
      ${grid}${xl}${line}${dots}
      <line class="x" id="chX" y1="${T}" y2="${H - B}" hidden/><circle class="h" id="chDot" r="6" hidden/>
    </svg><div class="ad-tip" id="chTip" hidden></div></div>`;
};

R.progress = () => {
  const now = today(), wk = weekStart(now), mo = now.slice(0, 8);
  const dates = Object.keys(S.sessions).filter(d => (S.sessions[d].entries || []).some(e => doneSets(e).length));
  const tiles = [
    ['This week', dates.filter(d => d >= wk).length],
    ['This month', dates.filter(d => d.startsWith(mo)).length],
    ['All time', dates.length]
  ].map(([l, v]) => `<div class="ad-card ad-tile"><span class="ad-muted ad-small">${l}</span><strong>${v}</strong><span class="ad-muted ad-small">workout${v === 1 ? '' : 's'}</span></div>`).join('');

  // Sets per muscle over the last 7 days
  const from = addDays(now, -6), per = {};
  dates.filter(d => d >= from).forEach(d => S.sessions[d].entries.forEach(e => { per[e.muscle] = (per[e.muscle] || 0) + doneSets(e).length; }));
  const maxSets = Math.max(1, ...Object.values(per));
  const bars = MUSCLES.concat(Object.keys(per).filter(m => !MUSCLES.includes(m))).map(m => `<li><span>${esc(m)}</span><span class="ad-bar"><i style="width:${(per[m] || 0) / maxSets * 100}%"></i></span><span class="ad-num">${per[m] || 0}</span></li>`).join('');

  // Per-exercise chart
  const logged = {};
  dates.forEach(d => S.sessions[d].entries.forEach(e => { if (doneSets(e).length) logged[e.ex] = { name: exName(e), muscle: e.muscle }; }));
  const ids = Object.keys(logged);
  let chart = '<p class="ad-muted">Log a workout to see progress here.</p>';
  if (ids.length) {
    if (!logged[ui.prog.ex]) { ui.prog.ex = ids[0]; ui.prog.metric = null; }
    const hasKg = seriesFor(ui.prog.ex, 'top').some(p => p.v > 0);
    if (!ui.prog.metric || (!hasKg && ui.prog.metric !== 'reps')) ui.prog.metric = hasKg ? 'top' : 'reps';
    const m = METRICS[ui.prog.metric], pts = seriesFor(ui.prog.ex, ui.prog.metric);
    const best = pts.reduce((a, b) => b.v > a.v ? b : a, pts[0]);
    const groups = {};
    ids.forEach(id => { (groups[logged[id].muscle] = groups[logged[id].muscle] || []).push(id); });
    chart = `<div class="ad-picker">
        <label class="ad-grow">Exercise<select id="progEx">${Object.keys(groups).map(g => `<optgroup label="${esc(g)}">${groups[g].map(id => `<option value="${esc(id)}"${id === ui.prog.ex ? ' selected' : ''}>${esc(logged[id].name)}</option>`).join('')}</optgroup>`).join('')}</select></label>
        <label>Measure<select id="progMetric">${Object.keys(METRICS).filter(k => hasKg || k === 'reps').map(k => `<option value="${k}"${k === ui.prog.metric ? ' selected' : ''}>${METRICS[k].label}</option>`).join('')}</select></label>
      </div>
      <p class="ad-small"><strong>Best:</strong> ${best.v.toLocaleString('en-IN')} ${m.unit} on ${fmtDate(best.date)} · <strong>Latest:</strong> ${pts[pts.length - 1].v.toLocaleString('en-IN')} ${m.unit}</p>
      ${chartHtml(pts, m.unit)}
      <details class="ad-details"><summary>Show as table</summary><table class="ad-table"><thead><tr><th scope="col">Date</th><th scope="col">${m.label} (${m.unit})</th></tr></thead><tbody>${pts.slice().reverse().map(p => `<tr><td>${fmtDate(p.date)}</td><td>${p.v.toLocaleString('en-IN')}</td></tr>`).join('')}</tbody></table></details>`;
  }
  return `<div class="ad-tiles">${tiles}</div>
    <section class="ad-card"><h3>Sets per muscle, last 7 days</h3><ul class="ad-bars">${bars}</ul></section>
    <section class="ad-card"><h3>Exercise progress</h3>${chart}</section>`;
};

// ---------- Cardio ----------
const CARDIO = ['Run', 'Walk', 'Treadmill', 'Cycle', 'Elliptical', 'Rowing', 'Stairs', 'Swim', 'Skipping', 'Other'];
R.cardio = () => {
  const wk = weekStart(today());
  const week = S.cardio.filter(c => c.date >= wk);
  const sum = (k) => round(week.reduce((n, c) => n + (c[k] || 0), 0));
  const list = S.cardio.slice().sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
  return `<div class="ad-tiles">
      <div class="ad-card ad-tile"><span class="ad-muted ad-small">This week</span><strong>${sum('minutes')}</strong><span class="ad-muted ad-small">minutes</span></div>
      <div class="ad-card ad-tile"><span class="ad-muted ad-small">This week</span><strong>${sum('km')}</strong><span class="ad-muted ad-small">km</span></div>
      <div class="ad-card ad-tile"><span class="ad-muted ad-small">This week</span><strong>${sum('kcal')}</strong><span class="ad-muted ad-small">kcal burned</span></div>
    </div>
    <form class="ad-card ad-form" id="cardioForm"><h3>Add cardio</h3>
      <label>Date<input type="date" name="date" value="${today()}" required></label>
      <label>Type<select name="type">${CARDIO.map(t => `<option>${t}</option>`).join('')}</select></label>
      <label>Minutes<input type="number" name="minutes" inputmode="decimal" min="1" step="1" required></label>
      <label>Distance (km)<input type="number" name="km" inputmode="decimal" min="0" step="0.01" placeholder="optional"></label>
      <label>Calories burned<input type="number" name="kcal" inputmode="numeric" min="0" step="1" placeholder="optional"></label>
      <button class="ad-btn ad-btn-primary" type="submit">Add</button>
    </form>
    ${list.length ? `<ul class="ad-list">${list.map(c => `<li class="ad-card ad-hist"><div class="ad-grow"><strong>${esc(c.type)}</strong> · ${fmtDate(c.date)}
        <div class="ad-muted ad-small">${c.minutes} min${c.km ? ` · ${c.km} km` : ''}${c.km && c.minutes ? ` · ${round(c.minutes / c.km)} min/km` : ''}${c.kcal ? ` · ${c.kcal} kcal` : ''}</div></div>
        <button class="ad-btn ad-btn-sm" type="button" data-act="cardio-rm" data-id="${esc(c.id)}">Delete</button></li>`).join('')}</ul>` : '<p class="ad-muted">No cardio logged yet.</p>'}`;
};

// ---------- Exercises ----------
R.exercises = () => {
  const f = ui.exFilter;
  const list = allEx().filter(e => (f.muscle === 'All' || e.muscle === f.muscle) && (f.equip === 'all' || e.equip === f.equip));
  const groups = MUSCLES.map(m => {
    const items = list.filter(e => e.muscle === m);
    if (!items.length) return '';
    return `<section class="ad-card"><h3>${m} <span class="ad-muted ad-small">${items.length}</span></h3><ul class="ad-exlist">${items.map(e => {
      const hidden = S.meta.hidden.includes(e.id);
      return `<li class="${hidden ? 'is-hidden' : ''}"><span class="ad-grow">${esc(e.name)}${e.custom ? ' <span class="ad-tag">mine</span>' : ''}</span>
        <span class="ad-muted ad-small">${EQUIP[e.equip] || ''}</span>
        <button class="ad-btn ad-btn-sm" type="button" data-act="ex-rename" data-id="${esc(e.id)}">Rename</button>
        ${e.custom ? `<button class="ad-btn ad-btn-sm" type="button" data-act="ex-del" data-id="${esc(e.id)}">Delete</button>`
          : `<button class="ad-btn ad-btn-sm" type="button" data-act="ex-hide" data-id="${esc(e.id)}">${hidden ? 'Show' : 'Hide'}</button>`}</li>`;
    }).join('')}</ul></section>`;
  }).join('');
  return `<form class="ad-card ad-form" id="exForm"><h3>Add your own exercise</h3>
      <label class="ad-grow">Name<input type="text" name="name" maxlength="60" required></label>
      <label>Muscle<select name="muscle">${MUSCLES.map(m => `<option>${m}</option>`).join('')}</select></label>
      <label>Equipment<select name="equip">${Object.keys(EQUIP).map(k => `<option value="${k}">${EQUIP[k]}</option>`).join('')}</select></label>
      <button class="ad-btn ad-btn-primary" type="submit">Add</button>
    </form>
    <div class="ad-picker">
      <label>Muscle<select id="exFMuscle">${['All', ...MUSCLES].map(m => `<option${m === f.muscle ? ' selected' : ''}>${m}</option>`).join('')}</select></label>
      <label>Equipment<select id="exFEquip"><option value="all">All</option>${Object.keys(EQUIP).map(k => `<option value="${k}"${k === f.equip ? ' selected' : ''}>${EQUIP[k]}</option>`).join('')}</select></label>
    </div>
    ${groups || '<p class="ad-muted">No exercises match these filters.</p>'}
    <p class="ad-muted ad-small">Hidden exercises stay in your history but no longer appear when you pick an exercise.</p>`;
};

const render = () => { view.innerHTML = R[ui.tab](); };
const setTab = (t) => {
  flush();
  ui.tab = t;
  document.querySelectorAll('#tabs [role="tab"]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
  if (t === 'workout') loadDraft(ui.date);
  render();
  window.scrollTo(0, 0);
};
const saveMeta = () => { Promise.resolve(store.saveMeta(S.meta)).catch(err => status('Not saved: ' + (err.code || err.message))); status('Saved'); render(); };

// ---------- Events ----------
$('#tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });

const pickedEx = (key) => exById($(`[data-pickex="${key}"]`, view)?.value);
const ACT = {
  day: (b) => { const n = Number(b.dataset.n); loadDraft(n ? addDays(ui.date, n) : today()); render(); },
  'load-plan': () => {
    draft.entries = (S.meta.plan[dayKey(draft.date)] || []).map(p => {
      const e = exById(p.ex);
      return { ex: p.ex, name: e ? e.name : p.name, muscle: e ? e.muscle : p.muscle, sets: Array.from({ length: p.sets }, () => ({ kg: null, reps: null, target: p.reps })) };
    });
    schedule(); render();
  },
  'workout-add': () => {
    const e = pickedEx('workout'); if (!e) return;
    draft.entries.push({ ex: e.id, name: e.name, muscle: e.muscle, sets: [{ kg: null, reps: null, target: null }] });
    schedule(); render();
  },
  'rm-ex': (b) => { draft.entries.splice(Number(b.dataset.e), 1); schedule(); render(); },
  'add-set': (b) => {
    const sets = draft.entries[Number(b.dataset.e)].sets, prev = sets[sets.length - 1];
    sets.push({ kg: prev ? prev.kg : null, reps: null, target: prev ? (prev.target ?? prev.reps) : null });
    schedule(); render();
  },
  'rm-set': (b) => { draft.entries[Number(b.dataset.e)].sets.splice(Number(b.dataset.s), 1); schedule(); render(); },
  'fill-set': (b) => {
    const i = Number(b.dataset.e), j = Number(b.dataset.s), entry = draft.entries[i], s = entry.sets[j];
    const last = lastFor(entry.ex, draft.date), ls = last && (last.sets[j] || last.sets[last.sets.length - 1]);
    if (s.kg == null && ls && ls.kg != null) s.kg = ls.kg;
    if (s.reps == null) s.reps = s.target ?? (ls ? ls.reps : null);
    if (s.reps == null) { $(`[data-e="${i}"][data-s="${j}"][data-f="reps"]`, view).focus(); return; }
    schedule(); render();
  },
  'plan-day': (b) => { ui.planDay = b.dataset.d; render(); },
  'routine-add': () => {
    const e = pickedEx('routine'); if (!e) return;
    (S.meta.plan[ui.planDay] = S.meta.plan[ui.planDay] || []).push({ ex: e.id, name: e.name, muscle: e.muscle, sets: 3, reps: 10 });
    saveMeta();
  },
  'plan-rm': (b) => { S.meta.plan[ui.planDay].splice(Number(b.dataset.i), 1); saveMeta(); },
  'plan-up': (b) => { const p = S.meta.plan[ui.planDay], i = Number(b.dataset.i); [p[i - 1], p[i]] = [p[i], p[i - 1]]; saveMeta(); },
  'plan-down': (b) => { const p = S.meta.plan[ui.planDay], i = Number(b.dataset.i); [p[i + 1], p[i]] = [p[i], p[i + 1]]; saveMeta(); },
  'hist-open': (b) => { ui.date = b.dataset.d; setTab('workout'); },
  'hist-rm': (b) => {
    if (!confirm(`Delete the workout on ${fmtDate(b.dataset.d, true)}?`)) return;
    delete S.sessions[b.dataset.d];
    Promise.resolve(store.deleteSession(b.dataset.d)).catch(err => status('Not deleted: ' + (err.code || err.message)));
    render();
  },
  'cardio-rm': (b) => {
    if (!confirm('Delete this cardio entry?')) return;
    S.cardio = S.cardio.filter(c => c.id !== b.dataset.id);
    Promise.resolve(store.deleteCardio(b.dataset.id)).catch(err => status('Not deleted: ' + (err.code || err.message)));
    render();
  },
  'ex-rename': (b) => {
    const e = exById(b.dataset.id), name = (prompt('Exercise name', e.name) || '').trim().slice(0, 60);
    if (!name || name === e.name) return;
    if (e.custom) S.meta.custom.find(c => c.id === e.id).name = name; else S.meta.names[e.id] = name;
    saveMeta();
  },
  'ex-hide': (b) => { const h = S.meta.hidden, i = h.indexOf(b.dataset.id); if (i < 0) h.push(b.dataset.id); else h.splice(i, 1); saveMeta(); },
  'ex-del': (b) => {
    if (!confirm('Delete this exercise? Workouts already logged keep it.')) return;
    S.meta.custom = S.meta.custom.filter(c => c.id !== b.dataset.id);
    WEEK.forEach(k => { if (S.meta.plan[k]) S.meta.plan[k] = S.meta.plan[k].filter(p => p.ex !== b.dataset.id); });
    saveMeta();
  }
};
view.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && ACT[b.dataset.act]) ACT[b.dataset.act](b); });

view.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.f && t.dataset.e != null) {
    draft.entries[Number(t.dataset.e)].sets[Number(t.dataset.s)][t.dataset.f] = num(t.value);
    t.closest('tr').classList.toggle('is-done', draft.entries[Number(t.dataset.e)].sets[Number(t.dataset.s)].reps > 0);
    schedule();
  } else if (t.id === 'wNotes') { draft.notes = t.value; schedule(); }
});
view.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'wDate' && t.value) { loadDraft(t.value); render(); }
  else if (t.dataset.pick) { ui.pick[t.dataset.pick] = t.value; $(`[data-pickex="${t.dataset.pick}"]`, view).innerHTML = exOptions(t.value); }
  else if (t.dataset.plan != null) {
    const p = S.meta.plan[ui.planDay][Number(t.dataset.plan)], v = Math.max(1, Math.round(num(t.value) || 1));
    p[t.dataset.f] = v; saveMeta();
  }
  else if (t.id === 'progEx') { ui.prog.ex = t.value; ui.prog.metric = null; render(); }
  else if (t.id === 'progMetric') { ui.prog.metric = t.value; render(); }
  else if (t.id === 'exFMuscle') { ui.exFilter.muscle = t.value; render(); }
  else if (t.id === 'exFEquip') { ui.exFilter.equip = t.value; render(); }
});
view.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  if (e.target.id === 'cardioForm') {
    const c = { id: uid6(), date: f.get('date'), type: f.get('type'), minutes: num(f.get('minutes')), km: num(f.get('km')), kcal: num(f.get('kcal')), createdAt: Date.now() };
    if (!c.date || !c.minutes) return;
    S.cardio.push(c);
    Promise.resolve(store.saveCardio(c.id, c)).catch(err => status('Not saved: ' + (err.code || err.message)));
    status('Saved'); render();
  } else if (e.target.id === 'exForm') {
    const name = String(f.get('name')).trim();
    if (!name) return;
    S.meta.custom.push({ id: 'c-' + slug(name) + '-' + uid6(), name, muscle: f.get('muscle'), equip: f.get('equip') });
    ui.exFilter = { muscle: f.get('muscle'), equip: 'all' };
    saveMeta();
  }
});

// Chart hover: crosshair snaps to the nearest session
const chartHover = (e) => {
  const svg = e.target.closest && e.target.closest('svg[data-chart]');
  const tip = $('#chTip'), cx = $('#chX'), dot = $('#chDot');
  if (!tip) return;
  if (!svg || !chartPts.length) { tip.hidden = true; cx.setAttribute('hidden', ''); dot.setAttribute('hidden', ''); return; }
  const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * CW;
  const p = chartPts.reduce((a, b) => Math.abs(b.x - px) < Math.abs(a.x - px) ? b : a);
  cx.setAttribute('x1', p.x); cx.setAttribute('x2', p.x); cx.removeAttribute('hidden');
  dot.setAttribute('cx', p.x); dot.setAttribute('cy', p.y); dot.removeAttribute('hidden');
  tip.innerHTML = `<strong>${p.v.toLocaleString('en-IN')} ${p.unit}</strong><span>${fmtDate(p.date)}</span>`;
  tip.hidden = false;
  tip.style.left = Math.min(Math.max(p.x / CW * 100, 16), 84) + '%';
  tip.style.top = (p.y / CH * 100) + '%';
};
view.addEventListener('pointermove', chartHover);
view.addEventListener('pointerdown', chartHover);
view.addEventListener('pointerleave', () => chartHover({ target: document.body }));

$('#btnTheme').addEventListener('click', () => {
  const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  try { localStorage.setItem('theme', next); } catch (err) {}
});
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
window.addEventListener('pagehide', flush);

// ---------- Data arriving from the store ----------
const onData = () => {
  if (!ready) { ready = true; loadDraft(ui.date); show('vApp'); render(); return; }
  if (ui.tab !== 'workout') { render(); return; }
  // Workout tab: take remote changes only when nothing is being typed or waiting to save
  const typing = view.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (!saveTimer && !typing) { draft = S.sessions[ui.date] ? clone(S.sessions[ui.date]) : emptyDraft(ui.date); render(); }
};
const reset = () => { ready = false; S.sessions = {}; S.cardio = []; S.meta = clone(META0); draft = null; };

// ---------- Stores ----------
// Local store: only on localhost or file://, for trying the page without Firebase. Never active on the live site.
const localStore = () => {
  const KEY = 'gym-local';
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const write = () => localStorage.setItem(KEY, JSON.stringify(S));
  return {
    start() { const d = read(); S.sessions = d.sessions || {}; S.cardio = d.cardio || []; S.meta = { ...clone(META0), ...(d.meta || {}) }; onData(); },
    signOut() { location.reload(); },
    saveSession: write, deleteSession: write, saveCardio: write, deleteCardio: write, saveMeta: write
  };
};

const firebaseStore = async () => {
  const [{ initializeApp }, A, F] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]);
  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  let db;
  try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); }
  catch (e) { db = F.getFirestore(app); }
  let unsubs = [], user = null;
  const col = (name) => F.collection(db, 'users', user.uid, name);
  const ref = (name, id) => F.doc(db, 'users', user.uid, name, id);
  const stop = () => { unsubs.forEach(u => u()); unsubs = []; };
  const denied = (err) => {
    stop(); reset();
    if (err.code === 'permission-denied') { $('#deniedUid').textContent = user ? user.uid : ''; show('vDenied'); }
    else { $('#loginError').textContent = 'Could not load data: ' + (err.code || err.message); $('#loginError').hidden = false; show('vLogin'); }
  };
  const subscribe = () => {
    const got = { s: false, c: false, m: false };
    const done = (k) => { got[k] = true; if (got.s && got.c && got.m) onData(); };
    unsubs = [
      F.onSnapshot(col('sessions'), (q) => { S.sessions = {}; q.forEach(d => { S.sessions[d.id] = d.data(); }); done('s'); }, denied),
      F.onSnapshot(col('cardio'), (q) => { S.cardio = []; q.forEach(d => S.cardio.push({ ...d.data(), id: d.id })); done('c'); }, denied),
      F.onSnapshot(ref('meta', 'gym'), (d) => { S.meta = { ...clone(META0), ...(d.exists() ? d.data() : {}) }; done('m'); }, denied)
    ];
  };
  A.onAuthStateChanged(auth, (u) => {
    stop(); reset(); user = u;
    if (!u) { show('vLogin'); return; }
    show('vLoading'); subscribe();
  });
  return {
    start() {},
    async signIn() {
      const err = $('#loginError'); err.hidden = true;
      try { await A.signInWithPopup(auth, new A.GoogleAuthProvider()); }
      catch (e) {
        if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return;
        err.textContent = e.code === 'auth/unauthorized-domain' ? 'This website address is not on the Firebase authorised domains list yet.' : 'Sign-in failed: ' + (e.code || e.message);
        err.hidden = false;
      }
    },
    signOut: () => A.signOut(auth),
    saveSession: (id, d) => F.setDoc(ref('sessions', id), d),
    deleteSession: (id) => F.deleteDoc(ref('sessions', id)),
    saveCardio: (id, d) => F.setDoc(ref('cardio', id), d),
    deleteCardio: (id) => F.deleteDoc(ref('cardio', id)),
    saveMeta: (m) => F.setDoc(ref('meta', 'gym'), m)
  };
};

// ---------- Boot ----------
(async () => {
  const isLocal = location.protocol === 'file:' || ['localhost', '127.0.0.1'].includes(location.hostname);
  const configured = !!(firebaseConfig.apiKey && firebaseConfig.projectId);
  try {
    if (configured) store = await firebaseStore();
    else if (isLocal) store = localStore();
    else { show('vSetup'); return; }
  } catch (e) {
    $('#vLoading').innerHTML = '<p class="ad-muted">Could not start. Check your connection and reload.</p>';
    return;
  }
  $('#btnSignIn').addEventListener('click', () => store.signIn());
  const out = () => { flush(); store.signOut(); };
  $('#btnSignOut').addEventListener('click', out);
  $('#btnDeniedOut').addEventListener('click', out);
  $('#btnCopyUid').addEventListener('click', () => { navigator.clipboard?.writeText($('#deniedUid').textContent); $('#btnCopyUid').textContent = 'Copied'; });
  store.start();
})();
