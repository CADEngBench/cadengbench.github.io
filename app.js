const D = JSON.parse(document.getElementById("data").textContent);
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const tell = (name, detail) => dispatchEvent(new CustomEvent(name, { detail }));
window.CEB = { data: D, part: 0, size: 3 };

// Nozzle slider
function setSize(i) {
  const n = D.nozzle[i], [a, b] = n.s;
  CEB.size = i;
  $("rval").textContent = n.r.toFixed(1) + " mm";
  $("radius").setAttribute("aria-valuetext", n.r.toFixed(1) + " millimetres");
  $("sref").textContent = a.toFixed(2) + " MPa";
  $("sgen").textContent = b.toFixed(2) + " MPa";
  $("vtext").textContent = n.ok ? "Pass" : "Fail";
  $("verdict").className = n.ok ? "ok" : "bad";
  $("vnote").textContent = i === 0
    ? "The cone shrank with the flange, so stress is three times the reference. One failed size fails the whole family."
    : i === 3 ? "At the default size the stress agrees, so one simulation would not catch this. The missing bolt holes and inlet are caught separately, by L1."
    : "Still within tolerance, but the cone has changed when it should not.";
  tell("ceb:size", i);
}
$("radius").addEventListener("input", e => setSize(+e.target.value));
setSize(3);

// Part explorer
const MARK = { 1: ["yes", "✓", "pass"], 0: ["no", "✕", "fail"], "-1": ["na", "–", "not reached"] };
D.parts.forEach((p, i) => {
  const b = el("button"); b.type = "button";
  const im = el("img"); im.src = `img/parts/${p.id}.webp`; im.alt = ""; im.loading = "lazy"; im.width = im.height = 460;
  b.append(im, el("span", "", p.name));
  b.addEventListener("click", () => setPart(i));
  $("thumbs").append(b);
});
function setPart(i) {
  const p = D.parts[i];
  CEB.part = i;
  [...$("thumbs").children].forEach((b, j) => b.setAttribute("aria-pressed", j === i));
  $("poster").src = `img/parts/${p.id}.webp`;
  $("pname").textContent = p.name;
  $("pmeta").textContent = `${p.size.join(" × ")} mm, ${p.level}`;
  $("pres").replaceChildren(...D.models.map((m, k) => {
    const tr = el("tr"); tr.append(el("th", "", m));
    p.res[k].forEach(v => { const [c, t, label] = MARK[v], td = el("td", c, t); td.setAttribute("aria-label", label); tr.append(td); });
    return tr;
  }));
  tell("ceb:part", i);
}
setPart(0);

// Results chart
const TEXT = {
  "L0": ["Runs", "Does the program run and make a valid solid? Claude 4.5 leads, at 58%."],
  "L1": ["Meets the brief", "Does the part meet its engineering requirements? No model passes more than 30%."],
  "L2-Z": ["Parameters work", "Do the part's own parameters change it correctly?"],
  "Cumulative": ["All three", "Runs, meets the brief and has working parameters. The best model manages one in four."],
  "L2-E": ["Edits", "Editing a working program is much easier than writing one: every model passes at least 59%."],
  "L3": ["FEA", "Does the part match the reference in FEA at every size tested? At best, 18%."],
  "Entity@1": ["Right faces", "Is the top guess the correct pair of faces or edges? Often, yes."],
  "Typed@1": ["Plus joint type", "Does the top guess also name the right joint? Scores drop sharply."],
  "Typed@3": ["In top three", "Is the correct pair and joint type anywhere in the top three guesses?"],
  "A2": ["Moves correctly", "Is the top guess fully right, including its frame and motion? At best, 16%."],
};
const ROW = 44, rows = D.order.map(m => {
  const r = el("div", "row"), track = el("div", "track");
  const bar = el("i"), ci = el("u"), val = el("b");
  track.append(bar, ci); r.append(el("span", "", m), track, val); $("chart").append(r);
  return { r, bar, ci, val };
});
$("chart").style.height = ROW * rows.length + "px";
function setMetric(k) {
  const m = D.metrics.find(x => x.key === k);
  [...$("picker").querySelectorAll("button")].forEach(b => b.setAttribute("aria-pressed", b.dataset.k === k));
  $("mtext").textContent = TEXT[k][1];
  const rank = m.v.map((v, i) => i).sort((a, b) => m.v[b][0] - m.v[a][0]);
  const best = m.v[rank[0]][0];
  rank.forEach((i, pos) => {
    const [v, lo, hi] = m.v[i], x = rows[i];
    x.r.style.transform = `translateY(${pos * ROW}px)`;
    x.r.classList.toggle("top", v === best);
    x.bar.style.width = v + "%"; x.ci.style.left = lo + "%"; x.ci.style.width = hi - lo + "%";
    x.val.textContent = v.toFixed(1) + "%";
  });
  // Keep reading order in step with the visual order.
  if (document.activeElement?.closest?.("#chart") == null) rows.forEach((x, i) => x.r.setAttribute("aria-label", `${D.order[i]}: ${x.val.textContent}`));
}
[["Parts", D.metrics.slice(0, 6)], ["Assemblies", D.metrics.slice(6)]].forEach(([name, ms]) => {
  const g = el("div", "group"); g.setAttribute("role", "group"); g.setAttribute("aria-label", name); g.append(el("span", "", name));
  ms.forEach(m => {
    const b = el("button"); b.type = "button"; b.dataset.k = m.key;
    b.append(m.key, el("small", "", TEXT[m.key][0]));
    b.addEventListener("click", () => setMetric(m.key)); g.append(b);
  });
  $("picker").append(g);
});
setMetric("Cumulative");

$("copy").addEventListener("click", async e => {
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText($("bib").textContent); b.textContent = "Copied"; }
  catch { b.textContent = "Press Ctrl+C"; getSelection().selectAllChildren($("bib")); }
  setTimeout(() => b.textContent = "Copy", 1800);
});
