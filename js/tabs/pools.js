import { usd, qty, pct, cls, esc, donut, COLORS } from '../format.js';
import { normalizeSymbol, poolPerformance } from '../accounting.js';

let sel = 0, last = null;
const SRC = {
  none: 'No se pudieron leer los pools. No están incluidos',
  partial: 'Algunas direcciones no se pudieron leer: la lista puede estar incompleta.',
};

// Márgenes respecto al rango (en %), para ver cuánto falta para salirse o cuánto se ha salido
function marginText(r) {
  const { lower, upper, current } = r, p = x => pct(Math.abs(x), 1);
  if (current > upper) return `<span class="neg">Fuera de rango: ${p((current / upper - 1) * 100)} por encima del máximo.</span> Vuelve a entrar si el precio baja un ${p((1 - upper / current) * 100)}.`;
  if (current < lower) return `<span class="neg">Fuera de rango: ${p((1 - current / lower) * 100)} por debajo del mínimo.</span> Vuelve a entrar si el precio sube un ${p((lower / current - 1) * 100)}.`;
  const at = upper > lower ? (current - lower) / (upper - lower) * 100 : 50;
  return `Posición en el rango: <b>${pct(at, 0)}</b> (0% = mínimo · 100% = máximo)<br>Margen hasta el mínimo: <b>−${p((1 - lower / current) * 100)}</b> · hasta el máximo: <b>+${p((upper / current - 1) * 100)}</b>`;
}

// Resumen de pools cerrados: datos manuales de apertura y cierre en poolEntries (data/manual.js)
const dayMs = 864e5;
function closedCard(ctx, positions, source) {
  const entries = Object.entries(ctx.state?.poolEntries || {});
  const closed = entries.filter(([, e]) => e.closeDate).map(([id, e]) => {
    const days = Math.max(1, Math.round((Date.parse(e.closeDate) - Date.parse(e.date)) / dayMs));
    const final = e.closeValue ?? 0, res = final - e.invested, resPct = res / e.invested * 100;
    const [s0 = '', s1 = ''] = e.pair.split('/').map(x => x.trim());
    return { id, e, days, final, res, resPct, annual: resPct * 365 / days, s0, s1 };
  }).sort((a, b) => b.e.closeDate.localeCompare(a.e.closeDate));
  // entradas sin posición abierta y sin datos de cierre (solo si la lectura de pools está completa)
  const complete = !['none', 'partial', 'file'].includes(source);
  const open = new Set(positions.map(p => p.id));
  const pending = complete ? entries.filter(([id, e]) => !e.closeDate && !open.has(id)).map(([id]) => id) : [];

  const tok = (a, b, sym) => `${a == null ? '—' : qty(a)} → ${b == null ? '—' : qty(b)}${sym ? ` ${esc(sym)}` : ''}`;
  const tot = closed.reduce((t, c) => ({ inv: t.inv + c.e.invested, fin: t.fin + c.final }), { inv: 0, fin: 0 });
  const totRes = tot.fin - tot.inv;
  return `<div class="card">
    <h2 class="mb-1 font-semibold">Pools cerrados</h2>
    <p class="label mb-3">Resumen entre apertura y cierre con los datos manuales de <b>poolEntries</b>. Resultado = valor final − valor inicial (el valor final debe incluir las comisiones cobradas).</p>
    ${closed.length ? `<div class="scroll-x"><table class="tbl"><thead><tr><th>Pool</th><th>Apertura → Cierre</th><th class="r">Días</th><th class="r">Inicial (USD)</th><th class="r">Final (USD)</th><th class="r">Resultado</th><th class="r">Tokens inicial → final</th></tr></thead><tbody>
      ${closed.map(c => `<tr>
        <td><div class="font-medium">${esc(c.e.pair || c.id)}</div><div class="label">id <span class="num">${esc(c.id)}</span></div></td>
        <td class="num">${esc(c.e.date)}<br>${esc(c.e.closeDate)}</td>
        <td class="num r">${c.days} d</td>
        <td class="num r">${usd(c.e.invested)}</td>
        <td class="num r">${c.e.closeValue == null ? '—' : usd(c.final)}</td>
        <td class="num r ${cls(c.res)}">${c.e.closeValue == null ? '—' : `${usd(c.res)}<br>${pct(c.resPct, 2)} · ${pct(c.annual, 1)} anual`}</td>
        <td class="num r">${tok(c.e.ini[0], c.e.fin[0], c.s0)}<br>${tok(c.e.ini[1], c.e.fin[1], c.s1)}</td></tr>`).join('')}
      <tr class="font-semibold"><td>Total (${closed.length})</td><td></td><td></td><td class="num r">${usd(tot.inv)}</td><td class="num r">${usd(tot.fin)}</td><td class="num r ${cls(totRes)}">${usd(totRes)}<br>${pct(tot.inv ? totRes / tot.inv * 100 : 0, 2)}</td><td></td></tr>
    </tbody></table></div>` : '<p class="label">Aún no hay pools cerrados. Para registrar uno, añade a su línea de <b>poolEntries</b> en data/manual.js: <code>pair</code>, <code>closeDate</code>, <code>closeValue</code>, <code>c0</code> y <code>c1</code>.</p>'}
    ${pending.length ? `<p class="label mt-3">Entradas sin posición abierta ni datos de cierre: ${pending.map(id => `<span class="num">${esc(id)}</span>`).join(', ')}. Si ya las cerraste, añade los datos de cierre.</p>` : ''}
  </div>`;
}

export function render(ctx) {
  last = ctx;
  const { positions, source, fetchedAt, warnings } = ctx.market.pools;
  const root = document.getElementById('pools-root');
  sel = Math.min(sel, Math.max(0, positions.length - 1));
  const s = positions[sel];

  const fileNote = source === 'file' ? `Datos guardados por el workflow${fetchedAt ? ` (${fetchedAt.slice(0, 16).replace('T', ' ')} UTC)` : ''}: el navegador no pudo consultar TrackDeFi directamente.` : '';
    const errNote = ctx.market.pools.errs?.length ? `Motivo: ${[...new Set(ctx.market.pools.errs)].join(' · ')}` : '';
  const notes = [SRC[source], fileNote, errNote].filter(Boolean);

  // exposición por activo (WBNB cuenta como BNB, etc.)
  const expo = {};
  positions.forEach(p => p.tokens.forEach(t => { const k = normalizeSymbol(t.symbol).symbol; expo[k] = (expo[k] || 0) + t.valueUsd; }));

  const lo = s?.range ? s.range.lower - (s.range.upper - s.range.lower) * 0.3 : 0, hi = s?.range ? s.range.upper + (s.range.upper - s.range.lower) * 0.3 : 1;
  const at = v => Math.max(0, Math.min(100, (v - lo) / (hi - lo) * 100));
  const fmtR = v => (Math.abs(v) >= 1000 ? usd(v).replace(/US\$|\$/, '').trim() : v.toLocaleString('es-ES', { maximumSignificantDigits: 5 }));

  root.innerHTML = `
    ${notes.map(n => `<div class="card text-sm" style="border-color:#fbbf24">${n}</div>`).join('')}
    <div class="card scroll-x">
      <input id="pool-filter" class="inp mb-3 max-w-xs" placeholder="Filtrar por par o protocolo">
      ${positions.length ? `<table class="tbl"><thead><tr><th>Par / Protocolo</th><th>Estado</th><th>Composición</th><th class="r">Valor</th><th class="r">Comisiones pendientes</th><th class="r">IL</th><th class="r">Tiempo</th><th class="r">ROI neto</th></tr></thead>
      <tbody>${positions.map((p, i) => `<tr data-i="${i}" data-q="${(p.pair + p.protocol + p.network).toLowerCase()}" class="cursor-pointer ${i === sel ? 'bg-[#11131f]' : ''}">
        <td><div class="font-medium">${p.pair}</div><div class="label">${p.protocol} · ${p.network}${p.staked ? ' · staked' : ''}</div><div class="label">id <span class="num">${p.id}</span></div></td>
        <td><span style="color:${p.color}">${p.status}</span></td>
        <td class="num">${p.tokens.map(t => `${qty(t.amount)} ${t.symbol} (${pct(p.valueUsd ? t.valueUsd / p.valueUsd * 100 : 0)})`).join('<br>')}</td>
        <td class="num r">${usd(p.valueUsd)}</td>
        <td class="num r">${usd(p.rewardsUsd)}</td>
        ${(perf => perf ? `<td class="num r ${cls(perf.ilUsd ?? 0)}">${perf.ilUsd == null ? '—' : usd(perf.ilUsd) + '<br>' + pct(perf.ilPct, 2)}</td><td class="num r">${Math.round(perf.days)} d</td><td class="num r ${cls(perf.roiUsd)}">${usd(perf.roiUsd)}<br>${pct(perf.roiPct, 2)} · ${pct(perf.annualPct, 1)} anual</td>` : '<td class="num r label">—</td><td class="num r label">—</td><td class="num r label">—</td>')(poolPerformance(p, ctx.state?.poolEntries?.[p.id]))}</tr>`).join('')}</tbody></table>`
        : '<p class="label">No hay posiciones.</p>'}
      <p class="label mt-3">Fuente: lectura on-chain directa. IL, tiempo y ROI se calculan con la entrada manual. (ROI = valor + comisiones pendientes − invertido; IL = valor actual − valor de mantener los tokens iniciales). Pulsando en la pool se ve su rango.</p>
      ${warnings?.length ? `<details class="label mt-2"><summary class="cursor-pointer">TrackDeFi no pudo consultar ${warnings.length} fuentes (por ejemplo pools Uniswap V2 en algunas redes). Si tienes posiciones ahí, podrían faltar.</summary><ul class="mt-1 list-disc pl-5">${warnings.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
    </div>
    <div class="grid gap-4 lg:grid-cols-2">
      <div class="card"><h2 class="mb-4 font-semibold">Rango${s ? ` de ${s.pair}` : ''}</h2>
        ${s?.range ? `<div class="relative h-3 rounded bg-[#11131f]">
          <div class="absolute h-3 rounded opacity-40" style="left:${at(s.range.lower)}%;width:${at(s.range.upper) - at(s.range.lower)}%;background:${s.color}"></div>
          <div class="absolute -top-1 h-5 w-1 rounded" style="left:calc(${at(s.range.current)}% - 2px);background:${s.color}"></div></div>
          <div class="num mt-3 flex justify-between text-xs"><span>mín ${fmtR(s.range.lower)}</span><span style="color:${s.color}">actual ${fmtR(s.range.current)}</span><span>máx ${fmtR(s.range.upper)}</span></div>
          <div class="label mt-1">Precio en ${s.range.quoteLabel}</div>
          <div class="num mt-3 text-sm">${marginText(s.range)}</div>` : '<div class="label">Esta posición no tiene rango (pool V2) o no hay posiciones.</div>'}</div>
      <div class="card"><h2 class="mb-4 font-semibold">Exposición por activo</h2>
        ${Object.keys(expo).length ? donut(Object.entries(expo).map(([label, value], i) => ({ label, value, color: COLORS[i % 6] }))) : '<div class="label">Sin datos</div>'}</div>
    </div>
    ${closedCard(ctx, positions, source)}`;

  const tb = root.querySelector('tbody');
  if (tb) tb.onclick = e => { const tr = e.target.closest('tr'); if (tr) { sel = +tr.dataset.i; render(last); } };
  root.querySelector('#pool-filter').oninput = e => {
    const q = e.target.value.toLowerCase();
    root.querySelectorAll('tbody tr').forEach(tr => (tr.hidden = !tr.dataset.q.includes(q)));
  };
}
