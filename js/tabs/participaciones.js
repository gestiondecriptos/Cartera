// Pestaña «Participaciones»: precio de la participación, ampliaciones/reducciones (data/manual.js) y neto aportado vs valor de la cartera.
import { usd, qty, pct, cls, esc, fmt } from '../format.js';
import { axisChart } from '../charts.js';

const eur = n => fmt(n, { style: 'currency', currency: 'EUR' });
const flow = m => (m.type === 'sub' ? -1 : 1) * m.qty * m.price;

function capitalCharts(movements) {
  const movs = [...movements].filter(m => m.date).sort((a, b) => a.date.localeCompare(b.date));
  if (!movs.length) return '<p class="label">Sin movimientos registrados.</p>';

  // 1. Resumen anual: flujo neto por año (EUR), barras desde 0: entradas a la derecha, salidas a la izquierda
  const byYear = {};
  for (const m of movs) byYear[m.date.slice(0, 4)] = (byYear[m.date.slice(0, 4)] || 0) + flow(m);
  const years = Object.keys(byYear).sort();
  const maxAbs = Math.max(...years.map(y => Math.abs(byYear[y])), 1);
  const annualHtml = `<div class="mb-1 flex justify-between text-[11px] text-slate-500"><span>← Salidas netas</span><span>Entradas netas →</span></div>`
    + years.map(y => {
      const v = byYear[y], w = Math.abs(v) / maxAbs * 50, txt = `${v >= 0 ? '+' : ''}${eur(v)}`;
      return `<div class="mb-1.5 flex items-center gap-2 text-xs" data-tip="${esc(`<b>${y}</b><br><span class="num">${txt}</span>`)}">
        <span class="num w-9 shrink-0">${y}</span>
        <div class="relative h-5 flex-1"><div class="absolute inset-y-0 w-px bg-[#2d3142]" style="left:50%"></div>
          <div class="absolute rounded-sm" style="top:2px;bottom:2px;${v >= 0 ? 'left:50%' : 'right:50%'};width:${w}%;background:${v >= 0 ? '#22c55e' : '#ef4444'}"></div></div>
        <span class="num w-24 shrink-0 text-right ${cls(v)}">${txt}</span></div>`;
    }).join('');

  // 2. Flujo neto acumulado (EUR) con eje Y y valor al pasar el cursor
  let acc = 0;
  const pts = movs.map(m => { acc += flow(m); return [Date.parse(m.date), acc]; });
  const cumHtml = `${axisChart({ series: [{ label: 'Neto aportado', color: '#38bdf8', pts }], kind: 'eur', zero: true })}
    <div class="num mt-1 text-xs text-slate-400">Acumulado neto: <b class="text-[#e2e8f0]">${eur(acc)}</b></div>`;

  return `<div class="space-y-4">
    <div><h3 class="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Resumen anual (EUR)</h3>${annualHtml}</div>
    <div><h3 class="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Flujo neto acumulado (EUR)</h3>${cumHtml}</div>
  </div>`;
}

export function render({ state, view, fund, shares }) {
  const root = document.getElementById('participaciones-root');
  if (!root) return;
  const movs = state.shares.movements;
  const net = movs.reduce((t, m) => t + flow(m), 0);           // neto aportado (EUR): ampliaciones − reducciones
  const value = view.totalEur;                                 // valor actual de la cartera (EUR)
  const gain = value - net, gainPct = net > 0 ? gain / net * 100 : null;
  const maxV = Math.max(Math.abs(net), Math.abs(value), 1);
  const bar = (label, v, color) => `<div class="mb-2"><div class="mb-1 flex justify-between text-xs"><span>${label}</span><b class="num">${eur(v)}</b></div>
    <div class="h-5 rounded bg-[#11131f]"><div class="h-5 rounded" style="width:${Math.max(0, v) / maxV * 100}%;background:${color}"></div></div></div>`;

  root.innerHTML = `
  <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
    <div class="card"><div class="label">Participación (USD)</div><div class="num text-xl text-[#22c55e]">${usd(fund.usd)}</div></div>
    <div class="card"><div class="label">Participación (EUR)</div><div class="num text-xl text-[#22c55e]">${eur(fund.eur)}</div></div>
    <div class="card"><div class="label">Participaciones totales</div><div class="num text-xl">${fmt(shares, { maximumFractionDigits: 4 })}</div></div>
    <div class="card"><div class="label">Patrimonio neto (EUR)</div><div class="num text-xl">${eur(value)}</div></div>
  </div>

  <div class="card">
    <h2 class="mb-1 font-semibold">Neto aportado vs valor actual de la cartera</h2>
    <p class="label mb-3">Neto aportado = ampliaciones − reducciones registradas (a su precio de entonces)${state.shares.base > 0 ? `. No incluye las ${fmt(state.shares.base)} participaciones base (sin precio registrado)` : ''}.</p>
    <div class="grid gap-4 lg:grid-cols-2">
      <div>${bar('Neto aportado', net, '#38bdf8')}${bar('Valor actual de la cartera', value, value >= net ? '#22c55e' : '#ef4444')}</div>
      <div class="grid grid-cols-2 gap-3">
        <div><div class="label">Diferencia (EUR)</div><div class="num text-xl ${cls(gain)}">${gain >= 0 ? '+' : ''}${eur(gain)}</div></div>
        <div><div class="label">Rentabilidad sobre lo aportado</div><div class="num text-xl ${cls(gain)}">${gainPct == null ? '—' : `${gainPct >= 0 ? '+' : ''}${pct(gainPct, 1)}`}</div></div>
      </div>
    </div>
  </div>

  <div class="card">
    <h2 class="mb-1 font-semibold">Ampliaciones y reducciones de capital</h2>
    <p class="label mb-4">Base ${fmt(state.shares.base)} + ${movs.length} movimientos = <b class="num">${fmt(shares, { maximumFractionDigits: 4 })}</b> participaciones · valor actual <b class="num">${usd(fund.usd)}</b> / <b class="num">${eur(fund.eur)}</b></p>
    <div class="grid gap-6 lg:grid-cols-2">
      <div class="scroll-x">
        ${movs.length ? `<table class="tbl"><thead><tr><th>Fecha</th><th>Tipo</th><th class="r">Partic.</th><th class="r">Precio (EUR)</th><th class="r">Total (EUR)</th></tr></thead><tbody>
          ${movs.map(m => {
            const tot = flow(m);
            return `<tr><td class="num">${esc(m.date)}</td><td>${m.type === 'sub' ? '<span class="neg">Reducción</span>' : '<span style="color:#22c55e">Ampliación</span>'}</td><td class="num r">${qty(m.qty)}</td><td class="num r">${eur(m.price)}</td><td class="num r ${cls(tot)}">${eur(tot)}</td></tr>`;
          }).join('')}</tbody></table>` : '<p class="label">No hay ampliaciones ni reducciones registradas en data/manual.js.</p>'}
      </div>
      <div>${capitalCharts(movs)}</div>
    </div>
  </div>`;
}
