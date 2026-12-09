// Saldos reales por red con APIs públicas gratuitas: EVM (Blockscout), Hyperliquid, Tron y Cosmos.
import { WALLETS, CHAINS, COINGECKO_IDS, STAKING_SYMBOLS } from './config.js';
import { normalizeSymbol } from './accounting.js';
import { getKey } from './keys.js';

// Reintenta si hay límite de peticiones (429), error del servidor (5xx) o fallo de red; los errores definitivos (404, 403…) no
const get = async (url, opts = {}) => {
  let err;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(12000) });
      if (r.ok) return await r.json();
      err = new Error(String(r.status));
      if (r.status !== 429 && r.status < 500) throw err;
    } catch (e) {
      if (e === err) throw e;
      err = e;
      if (i >= 1 || /timed out|abort|timeout/i.test(e.message)) break;   // tiempo agotado: sin reintento; otros fallos de red: un reintento
    }
    await new Promise(res => setTimeout(res, 800 * (i + 1)));
  }
  throw err;
};
// Motivo del fallo en lenguaje claro (se muestra bajo la tabla de activos)
const why = e => /^\d+$/.test(e.message) ? `error HTTP ${e.message}` : /timed out|abort/i.test(e.message) ? 'tiempo agotado' : /failed to fetch|network|load failed/i.test(e.message) ? 'sin conexión o bloqueado por el navegador' : e.message;
const post = (url, body) => get(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const orNull = p => p.catch(e => (e.message === '404' ? null : Promise.reject(e))); // cuenta nueva/vacía = sin saldo, no es un fallo
const short = a => (a.length > 14 ? a.slice(0, 6) + '…' + a.slice(-4) : a);
const known = symbol => { const s = normalizeSymbol(symbol).symbol; return s === 'EUR' || s in COINGECKO_IDS; };

// Cada función devuelve { items, failed, ignored, attempts }
// Máximo 3 lecturas a la vez, para no superar los límites de las APIs gratuitas
async function eachUnit(units, fn, limit = 3) {
  const out = { items: [], failed: [], ignored: [], attempts: units.length };
  let next = 0;
  const worker = async () => {
    while (next < units.length) {
      const u = units[next++];
      try { await fn(u, out); } catch (e) { console.warn('Fallo al leer', u.label, e.message); out.failed.push(`${u.label} (${why(e)})`); }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, units.length) }, worker));
  return out;
}
const push = (out, base, symbol, amount, category) => {
  if (!(Math.abs(amount) > 0)) return;
  if (!known(symbol)) return out.ignored.push(symbol);
  const cat = category || (STAKING_SYMBOLS.includes(symbol.toUpperCase()) ? 'staking' : null);
  out.items.push({ ...base, symbol, amount, ...(cat ? { category: cat } : {}) });
};

/* ---- EVM: redes de CHAINS.evm en config.js (Blockscout) ---- */
export const fetchEvm = () => eachUnit(
  WALLETS.evm.flatMap(w => CHAINS.evm.filter(net => !w.nets || w.nets.includes(net.name)).map(net => ({ w, net, label: `${net.name} ${short(w.address)}` }))),
  async ({ w, net }, out) => {
    const mKey = getKey('MORALIS_API_KEY');
    // Blockscout (sin clave) y, si hay clave de Moralis, Moralis: se prueba el preferido y el otro queda de respaldo
    const viaBlockscout = async () => {
      const acc = await orNull(get(`${net.api}/api/v2/addresses/${w.address}`));
      const list = [[net.native, Number(acc?.coin_balance || 0) / 1e18]];
      const add = items => { for (const t of items || []) { const tk = t.token || {}; if ((!tk.type || tk.type === 'ERC-20') && tk.symbol) list.push([tk.symbol, Number(t.value) / 10 ** Number(tk.decimals ?? 18)]); } };
      try {
        // Solo tokens ERC-20 (sin NFTs, que son lo que suele agotar el tiempo), paginado
        let extra = '', pages = 0;
        do {
          const j = await orNull(get(`${net.api}/api/v2/addresses/${w.address}/tokens?type=ERC-20${extra}`));
          add(j?.items);
          const np = j?.next_page_params;
          extra = np ? '&' + Object.entries(np).filter(([, v]) => v != null).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&') : '';
          pages++;
        } while (extra && pages < 6);
      } catch (e) {
        if (!/^(400|404|422)$/.test(e.message)) throw e;          // si esa ruta no existe en la instancia, se usa la antigua
        list.length = 1;
        add(await orNull(get(`${net.api}/api/v2/addresses/${w.address}/token-balances`)));
      }
      return list;
    };
    const viaMoralis = async () => {
      const list = [];
      let cursor = null, pages = 0;
      do {
        const url = `https://deep-index.moralis.io/api/v2.2/wallets/${w.address}/tokens?chain=${net.moralis}&exclude_spam=true&limit=100${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`;
        const j = await get(url, { headers: { 'X-API-Key': mKey } });
        for (const t of j.result || []) if (!t.possible_spam) list.push([t.native_token ? net.native : t.symbol, Number(t.balance_formatted)]);
        cursor = j.cursor; pages++;
      } while (cursor && pages < 5);
      return list;
    };
        // RPC directo: solo los contratos de net.tokens (config.js), todo en una petición; si falla, se usa Blockscout
    const viaRpc = async () => {
      const addrs = Object.keys(net.tokens), data = '0x70a08231' + w.address.slice(2).toLowerCase().padStart(64, '0');
      const r = await rpcMany(net.rpc, [{ method: 'eth_getBalance', params: [w.address, 'latest'] }, ...addrs.map(to => ({ method: 'eth_call', params: [{ to, data }, 'latest'] }))]);
      if (r.some(x => x == null)) throw new Error('lectura incompleta');
      return [[net.native, hexToNum(r[0], 18)], ...addrs.map((a, i) => [net.tokens[a][0], hexToNum(r[i + 1], net.tokens[a][1])])];
    };
    const methods0 = mKey && net.moralis
      ? (net.prefer === 'moralis' ? [['Moralis', viaMoralis], ['Blockscout', viaBlockscout]] : [['Blockscout', viaBlockscout], ['Moralis', viaMoralis]])
            : [['Blockscout', viaBlockscout]];
    const methods = net.rpc && net.tokens ? [['RPC', viaRpc], ...methods0] : methods0;
    const errs = [];
    for (const [name, fn] of methods) {
      try {
        const base = { network: net.name, wallet: short(w.address), custody: w.custody };
        for (const [symbol, amount] of await fn()) push(out, base, symbol, amount);
        return;
      } catch (e) { errs.push(`${name}: ${why(e)}`); }
    }
    throw new Error(errs.join('; '));
  });

/* ---- BSC: BNB y tokens BEP-20 de config.js (RPC público, sin clave) ---- */
/** Varias lecturas JSON-RPC en una sola petición (batch). Devuelve un array en el mismo orden (null si una lectura falla).
 *  Si el RPC no admite batch, las lanza sueltas en paralelo. */
async function rpcMany(url, reqs) {
  let res;
  try {
    const j = await post(url, reqs.map((r, i) => ({ jsonrpc: '2.0', id: i, ...r })));
    if (!Array.isArray(j)) throw new Error('sin batch');
    res = j;
  } catch (e) {
    if (!/sin batch|^(400|403|413)$/.test(e.message)) throw e;
    res = await Promise.all(reqs.map((r, i) => post(url, { jsonrpc: '2.0', id: i, ...r }).catch(() => ({ id: i }))));
  }
  const out = new Array(reqs.length).fill(null);
  for (const x of res) if (x && typeof x.result === 'string') out[x.id] = x.result;
  return out;
}
const hexToNum = (hex, dec) => Number(BigInt(hex && hex !== '0x' ? hex : '0x0')) / 10 ** dec;
export const fetchBsc = () => eachUnit(
    WALLETS.evm.filter(w => !w.nets || w.nets.includes('BSC')).map(w => ({ w, label: `BSC ${short(w.address)}` })),
  async ({ w }, out) => {
    const base = { network: 'BSC', wallet: short(w.address), custody: w.custody };
    const data = '0x70a08231' + w.address.slice(2).toLowerCase().padStart(64, '0');        // balanceOf(address)
        const r = await rpcMany(CHAINS.bsc.rpc, [
      { method: 'eth_getBalance', params: [w.address, 'latest'] },
      ...Object.keys(CHAINS.bsc.tokens).map(to => ({ method: 'eth_call', params: [{ to, data }, 'latest'] })),
    ]);
    if (r.some(x => x == null)) throw new Error('el RPC no devolvió todas las lecturas');
    push(out, base, CHAINS.bsc.native, hexToNum(r[0], 18));
    Object.values(CHAINS.bsc.tokens).forEach((symbol, i) => push(out, base, symbol, hexToNum(r[i + 1], 18)));
  });

/* ---- Hyperliquid: spot, margen de perpetuos y HYPE en staking ---- */
export const fetchHyperliquid = () => eachUnit(
    WALLETS.evm.filter(w => w.hyperliquid).map(w => ({ w, label: `Hyperliquid ${short(w.address)}` })),
  async ({ w }, out) => {
    const call = type => post(CHAINS.hyperliquid, { type, user: w.address });
    const [spot, perp, deleg] = await Promise.all([call('spotClearinghouseState'), call('clearinghouseState'), call('delegatorSummary')]);
    const base = { network: 'Hyperliquid', wallet: short(w.address), custody: w.custody };
    for (const b of spot.balances || []) push(out, base, b.coin, Number(b.total));
    push(out, base, 'USDC', Number(perp.marginSummary?.accountValue || 0));          // margen + PnL de perpetuos
    push(out, base, 'HYPE', Number(deleg.delegated || 0), 'staking');
    push(out, base, 'HYPE', Number(deleg.undelegated || 0) + Number(deleg.totalPendingWithdrawal || 0));
  });

/* ---- Tron: TRX, TRX en staking (Stake 2.0 y 1.0) y TRC-20 ---- */
export const fetchTron = () => eachUnit(
  WALLETS.tron.map(a => ({ a, label: `Tron ${short(a)}` })),
  async ({ a }, out) => {
    const acc = (await orNull(get(`${CHAINS.tronApi}/v1/accounts/${a}`)))?.data?.[0];
    if (!acc) return;
    const base = { network: 'Tron', wallet: short(a), custody: 'ledger' };
    const sum = (list, key) => (list || []).reduce((t, x) => t + (Number(x[key]) || 0), 0);
    const staked = sum(acc.frozenV2, 'amount') + sum(acc.frozen, 'frozen_balance') + Number(acc.account_resource?.frozen_balance_for_energy?.frozen_balance || 0);
    push(out, base, 'TRX', (acc.balance || 0) / 1e6);
    push(out, base, 'TRX', staked / 1e6, 'staking');
    push(out, base, 'TRX', sum(acc.unfrozenV2, 'unfreeze_amount') / 1e6);              // pendiente de retirar
    for (const t of acc.trc20 || []) for (const [contract, raw] of Object.entries(t)) {
      const m = CHAINS.tronTokens[contract];
      if (m) push(out, base, m.symbol, Number(raw) / 10 ** m.decimals);
    }
  });

/* ---- Cosmos Hub: ATOM libre, delegado y recompensas pendientes ---- */
async function cosmosGet(path) {
  let err;
  for (const base of CHAINS.cosmosRest) { try { return await get(base + path); } catch (e) { err = e; } }
  throw err;
}
export const fetchCosmos = () => eachUnit(
  WALLETS.cosmos.map(a => ({ a, label: `Cosmos ${short(a)}` })),
  async ({ a }, out) => {
    const [bank, del, rew] = await Promise.all([
      cosmosGet(`/cosmos/bank/v1beta1/balances/${a}`),
      cosmosGet(`/cosmos/staking/v1beta1/delegations/${a}`),
      cosmosGet(`/cosmos/distribution/v1beta1/delegators/${a}/rewards`).catch(() => ({ total: [] })),
    ]);
    const base = { network: 'Cosmos', wallet: short(a), custody: 'ledger' };
    const atom = list => (list || []).filter(x => x.denom === 'uatom').reduce((t, x) => t + Number(x.amount || 0), 0) / 1e6;
    push(out, base, 'ATOM', atom(bank.balances));
    push(out, base, 'ATOM', atom((del.delegation_responses || []).map(d => d.balance)), 'staking');
    push(out, base, 'ATOM', atom(rew.total), 'staking');
  });

/** Lee todas las redes en paralelo. status: live | partial (alguna lectura falló) | mock (todas fallaron) */
export async function loadChains(onPart) {
  const jobs = { evm: fetchEvm, bsc: fetchBsc, hyperliquid: fetchHyperliquid, tron: fetchTron, cosmos: fetchCosmos };
    const sources = {}, items = {}, failed = [], ignored = new Set();
  const snap = () => ({ sources: { ...sources }, items: { ...items }, failed: [...failed], ignored: [...ignored] });
  await Promise.all(Object.entries(jobs).map(async ([name, fn]) => {
    let r;
    try { r = await fn(); } catch (e) { r = { items: [], failed: [`${name} (${why(e)})`], ignored: [], attempts: 1 }; }
    sources[name] = !r.failed.length ? 'live' : r.failed.length >= r.attempts ? 'none' : 'partial';
    items[name] = r.items;
    failed.push(...r.failed);
      r.ignored.forEach(s => ignored.add(s));
    onPart?.(snap());
  }));
  return snap();
}

/* ---- Descubrir tokens de BSC: no hay explorador gratuito sin clave, así que se lee on-chain (RPC público) ---- */
// Tokens conocidos en BSC (se comprueba su símbolo on-chain; si una dirección no cuadra, simplemente se ignora)
const BSC_KNOWN = [
  '0xBf5140A22578168FD562DCcF235E5D43A02ce9B1',   // UNI
  '0xF8A0BF9cF54Bb92F17374d9e9A321E6a111a51bD',   // LINK
  '0x0Eb3a705fc54725037CC9e008bDede697f62F335',   // ATOM
  '0x570A5D26f7765Ecb712C0924E4De545B89fD43dF',   // SOL
  '0xfb6115445Bff7b52FeB98650C87f44907E58f802',   // AAVE
  '0xb3Ed0A426155B79B898849803E3B36552f7ED507',   // PENDLE
];
const utf8 = hex => { let t = ''; for (let i = 0; i < hex.length; i += 2) { const c = parseInt(hex.slice(i, i + 2), 16); if (c) t += String.fromCharCode(c); } return t; };
const abiStr = h => {   // string ABI dinámico o bytes32
  if (!h || h === '0x') return '';
  const x = h.slice(2);
  if (x.length >= 192 && BigInt('0x' + x.slice(0, 64)) === 32n) return utf8(x.slice(128, 128 + Number(BigInt('0x' + x.slice(64, 128))) * 2));
  return utf8(x);
};
const padAddr = a => a.replace(/^0x/, '').toLowerCase().padStart(64, '0');
async function rpcChunks(url, reqs) {   // lotes de 30 lecturas para no pasarse del límite del RPC público
  const out = [];
  for (let i = 0; i < reqs.length; i += 30) out.push(...await rpcMany(url, reqs.slice(i, i + 30)));
  return out;
}

async function discoverBsc(failed) {
  const rpc = CHAINS.bsc.rpc, call = (to, data) => ({ method: 'eth_call', params: [{ to, data }, 'latest'] });
  const wallets = WALLETS.evm.filter(w => !w.nets || w.nets.includes('BSC'));
  if (!wallets.length) return '';
  const inConfig = new Map(Object.keys(CHAINS.bsc.tokens).map(a => [a.toLowerCase(), a]));
  const cand = new Map(inConfig);
  BSC_KNOWN.forEach(a => cand.set(a.toLowerCase(), a.toLowerCase()));

  // Aave: el Pool se lee de tu propio aToken; de ahí salen todas las reservas y, de cada una, su aToken y su deuda variable
  try {
    const aTok = [...inConfig.values()].find(a => /^aBnb/i.test(CHAINS.bsc.tokens[a]));
    if (aTok) {
      const [p] = await rpcMany(rpc, [call(aTok, '0x7535d246')]);                      // POOL()
      if (!p || p.length < 66) throw new Error('no se pudo leer el Pool de Aave');
      const pool = '0x' + p.slice(-40);
      const [l] = await rpcMany(rpc, [call(pool, '0xd1946dbc')]);                      // getReservesList()
      const w = l ? l.slice(2).match(/.{64}/g) || [] : [];
      const assets = w.slice(2, 2 + Number(BigInt('0x' + (w[1] || '0')))).map(x => '0x' + x.slice(24));
      if (!assets.length) throw new Error('Aave no devolvió reservas');
      const rd = await rpcChunks(rpc, assets.map(a => call(pool, '0x35ea6a75' + padAddr(a))));   // getReserveData(asset)
      rd.forEach(h => {
        const ww = h ? h.slice(2).match(/.{64}/g) || [] : [];
        for (const k of [8, 10]) if (ww[k]) { const a = ('0x' + ww[k].slice(24)).toLowerCase(); if (!cand.has(a)) cand.set(a, a); }   // aToken (8) y deuda variable (10)
      });
    }
  } catch (e) { failed.push(`BSC Aave (${why(e)})`); }

  const list = [...cand.keys()], n = list.length;
  const r = await rpcChunks(rpc, [
    ...list.flatMap(t => [call(t, '0x95d89b41'), call(t, '0x313ce567')]),                          // symbol(), decimals()
    ...wallets.flatMap(w => list.map(t => call(t, '0x70a08231' + padAddr(w.address)))),             // balanceOf(wallet)
  ]);
  const rows = [];
  list.forEach((t, i) => {
    const sym = abiStr(r[2 * i]), dec = r[2 * i + 1] ? Number(BigInt(r[2 * i + 1])) : 18;
    if (!sym || !known(sym)) return;
    const held = wallets.map((w, j) => ({ w, amt: hexToNum(r[2 * n + j * n + i], dec) })).filter(x => x.amt > 0);
    const mine = inConfig.has(t);
    if (!held.length && !mine) return;                                // nuevo y sin saldo: no interesa
    if (dec !== 18) { failed.push(`BSC ${sym}: ${dec} decimales (el lector de BSC asume 18), omitido`); return; }
    rows.push({ addr: cand.get(t), sym, mine, note: held.length ? held.map(x => `${+x.amt.toFixed(6)} · ${short(x.w.address)}`).join(' + ') : 'sin saldo ahora' });
  });
  if (!rows.length) return '';
  return `// BSC: sustituye el bloque «tokens» de CHAINS.bsc (config.js) por este (incluye los que ya tenías; «NUEVO» = no estaba en config.js)\ntokens: {\n` +
    rows.sort((x, y) => x.sym.localeCompare(y.sym)).map(x => `  '${x.addr}': '${x.sym}',   // ${x.note}${x.mine ? '' : ' · NUEVO'}`).join('\n') + '\n},';
}

/** Lista los tokens que hay en tus wallets EVM (Blockscout; en BSC, lectura on-chain) y genera el bloque «tokens» para pegar en config.js */
export async function discoverEvmTokens() {
  const units = WALLETS.evm.flatMap(w => CHAINS.evm.filter(net => net.api && (!w.nets || w.nets.includes(net.name))).map(net => ({ w, net })));
  const byNet = {}, failed = [];
  await Promise.all(units.map(async ({ w, net }) => {
    try {
      let extra = '', pages = 0;
      do {
        const j = await orNull(get(`${net.api}/api/v2/addresses/${w.address}/tokens?type=ERC-20${extra}`));
        for (const t of j?.items || []) {
          const tk = t.token || {}, a = tk.address_hash || tk.address, dec = Number(tk.decimals ?? 18), amt = Number(t.value) / 10 ** dec;
          if (a && tk.symbol && known(tk.symbol) && amt > 0) (byNet[net.name] ||= {})[a] = { symbol: tk.symbol, dec, amt, wallet: short(w.address) };
        }
        const np = j?.next_page_params;
        extra = np ? '&' + Object.entries(np).filter(([, v]) => v != null).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&') : '';
        pages++;
      } while (extra && pages < 6);
    } catch (e) { failed.push(`${net.name} ${short(w.address)} (${why(e)})`); }
  }));
  const text = Object.entries(byNet).map(([name, toks]) => `// ${name}: pega esto dentro de la entrada de ${name} en CHAINS.evm (config.js)\ntokens: {\n` +
    Object.entries(toks).sort((x, y) => x[1].symbol.localeCompare(y[1].symbol)).map(([a, t]) => `  '${a}': ['${t.symbol}', ${t.dec}],   // ${+t.amt.toFixed(6)} ${t.symbol} · ${t.wallet}`).join('\n') + '\n},').join('\n\n');
  let bscText = '';
  try { bscText = await discoverBsc(failed); } catch (e) { failed.push(`BSC (${why(e)})`); }
  const all = [text, bscText].filter(Boolean).join('\n\n');
  return { text: all || '(no se encontró ningún token reconocido)', failed };
}
