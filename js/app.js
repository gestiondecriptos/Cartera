import { loadMarketData, loadBtcLedger, loadHistory, loadStakingApr, loadBtcEurHistory, btcFixedPricesText, fixedBtcHistory } from './data.js';
import { discoverEvmTokens } from './chains.js';
import * as store from './store.js';
import { aggregateHoldings, fundPrice } from './accounting.js';
import { CEX_ASSETS, WALLETS } from './config.js';
import { esc } from './format.js';
import * as pools from './tabs/pools.js';
import * as staking from './tabs/staking.js';
import * as bitcoin from './tabs/bitcoin.js';
import * as home from './tabs/home.js';
import * as participaciones from './tabs/participaciones.js';
import { initChartTips } from './charts.js';

const $ = s => document.querySelector(s);
const fmt = (n, o) => n.toLocaleString('es-ES', o);
const usd = n => fmt(n, { style: 'currency', currency: 'USD' });
const eur = n => fmt(n, { style: 'currency', currency: 'EUR' });
const qty = n => fmt(n, { maximumFractionDigits: 6 });
const cls = n => (n < 0 ? 'neg' : '');

let market = null;
let ledger = [];
let historyData = [];
let btcEurHist = {};
let aprLive = {}, aprTried = false;

/* ---------- Navegación por pestañas ---------- */
const tabs = [...document.querySelectorAll('.tab')];
function showTab(id) {
  if (!document.getElementById(`tab-${id}`)) id = 'inicio';
  tabs.forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === id)));
  document.querySelectorAll('.tab-panel').forEach(p => (p.hidden = p.id !== `tab-${id}`));
  history.replaceState(null, '', `#${id}`);
  if (id === 'metricas') { const f = $('#metrics-frame'); if (f && !f.getAttribute('src')) f.setAttribute('src', f.dataset.src); } // web de métricas independiente: se carga al abrir la pestaña
  if (id === 'staking' && !aprTried) { aprTried = true; loadStakingApr().then(a => { aprLive = a; refresh(); }); } // APR de DefiLlama al abrir Staking
}
tabs.forEach(t => t.addEventListener('click', () => showTab(t.dataset.tab)));
window.addEventListener('hashchange', () => showTab(location.hash.slice(1)));

/* ---------- Render ---------- */
function bootMsg(t) {
  const b = $('#boot-msg');
  if (b) { b.textContent = t; b.style.color = t.startsWith('Error') ? '#f87171' : ''; b.hidden = !t; }
}

let rt = 0;
const refresh = () => { clearTimeout(rt); rt = setTimeout(doRefresh, 60); };
let manualReady = false;
function doRefresh() {
  if (!market || !manualReady) return;
  const mErr = store.loadError();
  bootMsg(mErr ? `Error en data/manual.js: ${mErr}` : '');
  const state = store.getState();
  const view = aggregateHoldings({ onchain: market.onchain, state, prices: market.prices, eurUsd: market.eurUsd });
  const shares = store.totalShares();
  const fund = fundPrice(view.totalUsd, market.eurUsd, shares);
  const ctx = { view, state, market, ledger, history: historyData, btcEurHist, aprLive, fund, shares };
  headerPrice();
  // Si una pestaña falla, las demás siguen funcionando y se avisa en pantalla
  [['Inicio', () => renderInicio(view, fund, shares)],
   ['Inicio (gráficos)', () => home.render(ctx)],
   ['Datos manuales', () => renderManual(state)],
   ['Participaciones', () => participaciones.render(ctx)],
   ['Pools', () => pools.render(ctx)],
   ['Staking', () => staking.render(ctx)],
   ['Bitcoin', () => bitcoin.render(ctx)]].forEach(([name, fn]) => {
    try { fn(); } catch (e) { console.error(name, e); bootMsg(`Error en la pestaña «${name}»: ${e.message}`); }
  });
}

function headerPrice() {
  const el = $('#hdr-btc'), p = market?.prices?.BTC?.usd;
  if (!el || !(p > 0)) return;
  const real = market.sources?.prices === 'live';
  el.textContent = usd(p) + (real ? '' : ' *');
  el.title = real ? 'Precio de Bitcoin en USD' : 'Precio no real (simulado o sin actualizar)';
}

function renderInicio(view, fund, shares) {
  const btc = market.prices.BTC;
  $('#p-btc-usd').textContent = usd(btc.usd);
  $('#p-btc-eur').textContent = eur(btc.eur);
  $('#p-eurusd').textContent = fmt(market.eurUsd, { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  $('#p-fund-usd').textContent = usd(fund.usd);
  $('#p-fund-eur').textContent = eur(fund.eur);
  $('#total-usd').textContent = usd(view.totalUsd);
  $('#total-eur').textContent = eur(view.totalEur);
  $('#shares').textContent = fmt(shares, { maximumFractionDigits: 4 });

  $('#holdings-body').innerHTML = view.holdings.map(h => `
    <tr>
      <td class="font-medium">${h.symbol}</td>
      <td class="num r ${cls(h.amount)}">${qty(h.amount)}</td>
      <td class="num r ${cls(h.usd)}">${usd(h.usd)}</td>
      <td class="label">${[...new Set(h.sources.map(s => s.raw))].join(', ')}</td>
    </tr>`).join('');

  const notes = [];
  if (view.missing.length) notes.push(`Sin precio para: ${view.missing.join(', ')} (valoradas en 0).`);
  if (market.chainFailed?.length) notes.push(`No se pudo leer: ${market.chainFailed.join(', ')}.`);
  const ign = [...new Set(market.ignored || [])];
  const note = $('#missing-note');
  note.hidden = !notes.length && !ign.length;
  note.innerHTML = notes.map(esc).join(' ') + (ign.length ? `<details class="mt-1"><summary class="cursor-pointer">${ign.length} tokens no reconocidos ignorados (probablemente spam o sin precio)</summary>${esc(ign.join(', '))}</details>` : '');

  const s = market.sources;
  const badge = $('#data-badge');
  const NAMES = { prices: 'precios', btc: 'BTC', pools: 'Pools', evm: 'EVM', bsc: 'BSC', hyperliquid: 'Hyperliquid', tron: 'Tron', cosmos: 'Cosmos' };
   const loadingN = Object.entries(s).filter(([, v]) => v === 'loading').map(([k]) => NAMES[k] || k);
  const bad = Object.entries(s).filter(([, v]) => v !== 'live' && v !== 'loading').map(([k, v]) => `${NAMES[k] || k} ${v === 'partial' ? 'parcial' : v === 'file' ? 'desde archivo' : v === 'none' ? 'sin datos' : 'simulado'}`);
    badge.className = `badge ${bad.length || loadingN.length ? 'mock' : 'live'}`;
  badge.textContent = (loadingN.length ? `Cargando: ${loadingN.join(', ')}…` : '') + (loadingN.length && bad.length ? ' · ' : '') + (bad.length ? `Datos no reales: ${bad.join(', ')}` : '') || 'Datos reales';
}

/* ---------- Pestaña 6: datos manuales (solo lectura; se editan en data/manual.js) ---------- */
function renderManual(state) {
  const err = store.loadError();
  const last = state.dca.at(-1);
  const row = (k, v) => `<tr><td>${k}</td><td class="num r">${v}</td></tr>`;

  $('#manual-root').innerHTML = `
  ${err ? `<div class="card" style="border-color:#ef4444"><p class="neg text-sm">No se pudo leer data/manual.js: ${esc(err)}</p></div>` : ''}

  <div class="grid gap-4 lg:grid-cols-2">
    <div class="card"><h2 class="mb-2 font-semibold">Fondos en exchanges</h2><table class="tbl"><tbody>
      ${CEX_ASSETS.map(a => row(a, qty(state.cex[a] || 0))).join('')}</tbody></table></div>

    <div class="space-y-4">
      <div class="card"><h2 class="mb-2 font-semibold">Dual Investment (BSC)</h2>
        <div class="grid gap-4 sm:grid-cols-2">
          ${[['ledger', 'Metamask Ledger'], ['bnb', 'Metamask BNB']].map(([w, name]) => {
            const list = state.dualInvestment.filter(x => x.wallet === w);
            return `<div><div class="label mb-1 font-medium text-slate-300">${name}</div>${list.length ? `<table class="tbl"><tbody>${list.map(x => row(`${esc(x.symbol)}${x.where ? ` <span class="label">${esc(x.where)}</span>` : ''}`, qty(x.amount))).join('')}</tbody></table>` : '<p class="label">Sin posiciones.</p>'}</div>`;
          }).join('')}
        </div>
        <p class="label mt-2">Suman al patrimonio como Dual Investment. La deuda de Aave en BSC ya se lee on-chain.</p>
      </div>
      <div class="card"><h2 class="mb-2 font-semibold">Activos en órdenes abiertas</h2>
        ${state.openOrders.length ? `<table class="tbl"><tbody>${state.openOrders.map(x => row(`${esc(x.symbol)} <span class="label">${esc(x.where || x.network)} · ${esc(x.custody)}</span>`, qty(x.amount))).join('')}</tbody></table>` : '<p class="label">Sin activos en órdenes abiertas. Añádelos en <code>openOrders</code> de data/manual.js.</p>'}
        <p class="label mt-2">Suman al patrimonio. Solo los que no aparecen ya como saldo en una wallet o exchange.</p></div>
      <div class="card"><h2 class="mb-2 font-semibold">SKY staking + PSOL staking</h2><table class="tbl"><tbody>
        ${row('SKY en staking (Metamask Ledger)', qty(state.stakingManual.SKY || 0))}
        ${row('PSOL en staking (Phantom)', qty(state.stakingManual.PSOL || 0))}</tbody></table></div>
      ${state.manualAssets.length ? `<div class="card"><h2 class="mb-2 font-semibold">Otros activos manuales</h2><table class="tbl"><tbody>
        ${state.manualAssets.map(x => row(`${esc(x.symbol)} <span class="label">${esc(x.network)} · ${esc(x.custody)}</span>`, qty(x.amount))).join('')}</tbody></table></div>` : ''}
      <div class="card"><h2 class="mb-2 font-semibold">DCA</h2><table class="tbl"><tbody>
        ${row('Meses registrados', state.dca.length)}
        ${row('Último mes', last ? last.month : '—')}
        ${row('BTC acumulado (última fila)', last ? qty(last.btc) : '—')}
        ${row('Deuda registrada (última fila)', last ? usd(last.debt) : '—')}</tbody></table></div>
    </div>
  </div>
  `;
}

/* ---------- Arranque ---------- */
initChartTips();
showTab(location.hash.slice(1) || 'inicio');
loadHistory().then(h => { historyData = h; refresh(); });
btcEurHist = fixedBtcHistory();   // tabla fija al instante; el último año llega después
loadBtcEurHistory().then(m => { btcEurHist = m; refresh(); });
const manualP = store.load();
loadMarketData(WALLETS.btc, m => { market = m; headerPrice(); refresh(); }, manualP).then(m => { market = m; headerPrice(); refresh(); });
loadBtcLedger(WALLETS.btc, list => { ledger = list; refresh(); });
manualP.then(() => { manualReady = true; refresh(); });

$('#disc-btn').addEventListener('click', async () => {
  const btn = $('#disc-btn'), msg = $('#disc-msg'), out = $('#disc-out');
  btn.disabled = true; msg.textContent = 'Leyendo…';
  try {
    const { text, failed } = await discoverEvmTokens();
    out.value = text; out.hidden = false;
    msg.textContent = failed.length ? `Con fallos: ${failed.join('; ')}` : 'Listo: copia el texto.';
  } catch (e) { msg.textContent = `Error: ${e.message}`; }
  btn.disabled = false;
});

$('#fix-btn').addEventListener('click', async () => {
  const btn = $('#fix-btn'), msg = $('#fix-msg'), out = $('#fix-out');
  btn.disabled = true; msg.textContent = 'Descargando…';
  try {
    out.value = await btcFixedPricesText(store.getState().shares.movements.map(m => m.date));
    out.hidden = false; msg.textContent = 'Listo: copia todo el texto y sustituye el contenido de js/btcfixed.js.';
  } catch (e) { msg.textContent = `Error: ${e.message}`; }
  btn.disabled = false;
});
