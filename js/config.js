// Configuración central. Aquí se cambian wallets, activos permitidos y constantes.
export const INITIAL_SHARES = 0;

export const WALLETS = {
  btc: [
    'bc1qk3rvctt64qzvhztxjkmc39rme6me4jklhpa2t0',
    'bc1q9c9zv6pf4f3gtg3rd4nhdvw5ea5gl6yzztz0gv',
    'bc1qvd9ct07qwdcvshcgscplxm68q6aa5lrzdrssev',
    'bc1qg5egrcugj5lsyhztptus27z942fjvm02edpz2m',
    'bc1q72jsmfsv2lnrsw88wy4n6a5fcvpdfmwe3y9gks',
  ],
  evm: [
   { address: '0xB9394692294C000d88d3Bc131c6Bef7B1f9286f2', custody: 'ledger', nets: ['Ethereum', 'Arbitrum', 'Unichain', 'BSC'], hyperliquid: true, pools: true },
   { address: '0x34bC9ceBA589CDBD67bC26932a334cC6c263890f', custody: 'metamask', nets: ['BSC'] },
   { address: '0x6C20c216524a908580D85a403D9B09BFB2004c9a', custody: 'ledger', nets: ['Ethereum', 'Arbitrum', 'Unichain', 'BSC'], hyperliquid: true, pools: true },
    
  ],
  tron: ['TPR5czP8415hYSBoc8bQ1zYctXLbcfBX31'],
  cosmos: ['cosmos1h2zm4974mmg74839p3syukpz4cxl00v030g6mw'],
};

// Pestaña 6: activos permitidos
export const DUAL_ASSETS = ['BTCB', 'ETH', 'BNB', 'USDT'];
export const CEX_ASSETS = ['BTC', 'ETH', 'BNB', 'USDC', 'USDT', 'EUR', 'NEXO', 'OKB'];

// Tokens envueltos que se suman a su activo real en el total global
export const UNDERLYING = {
  WETH: 'ETH', WBNB: 'BNB', BTCB: 'BTC', WBTC: 'BTC', cbBTC: 'BTC', CBBTC: 'BTC',
  sPENDLE: 'PENDLE', SPENDLE: 'PENDLE',
  USDCn: 'USDC', USDCN: 'USDC', USDbC: 'USDC', USDBC: 'USDC', 'USDC.e': 'USDC',
  USDT0: 'USDT', usdt0: 'USDT',
};

// Tokens de staking líquido que se muestran como su activo base (cantidad equivalente = valor ÷ precio del activo base)
export const LIQUID_STAKING = { PSOL: 'SOL', wstETH: 'ETH', WSTETH: 'ETH' };

// Pools que NO forman parte de la cartera (por nombre exacto del par en TrackDeFi)
export const IGNORE_POOLS = ['8LNDS/USDC'];

// Tokens de recibo de staking que se cuentan en la categoría «staking»
export const STAKING_SYMBOLS = ['SPENDLE', 'WSTETH'];

// Símbolo -> id de CoinGecko (comprobar si alguno deja de devolver precio)
export const COINGECKO_IDS = {
  BTC: 'bitcoin', ETH: 'ethereum', BNB: 'binancecoin', SOL: 'solana', LINK: 'chainlink',
  SKY: 'sky', AAVE: 'aave', NEXO: 'nexo', OKB: 'okb', TRX: 'tron', HYPE: 'hyperliquid',
  ATOM: 'cosmos', USDC: 'usd-coin', USDT: 'tether', SYRUP: 'syrup', PENDLE: 'pendle',
  CAKE: 'pancakeswap-token', WBTC: 'wrapped-bitcoin', BTCB: 'binance-bitcoin',
  cbBTC: 'coinbase-wrapped-btc', wstETH: 'wrapped-steth', XAUT: 'tether-gold',
  EURC: 'euro-coin', PSOL: 'phantom-staked-sol', UNI: 'uniswap',
};

// Posiciones de pools de liquidez (Uniswap, PancakeSwap, Aerodrome…) de cada dirección EVM
export const TRACKDEFI_URL = 'https://trackdefi.app/api/positions';

// Fuentes públicas gratuitas por red (se pueden cambiar si una cae)
export const CHAINS = {
  evm: [
    // moralis: nombre de la red en Moralis (respaldo si hay clave) · prefer: 'moralis' lo usa primero
        { name: 'Ethereum', native: 'ETH', api: 'https://eth.blockscout.com', moralis: 'eth', rpc: 'https://ethereum-rpc.publicnode.com',
      tokens: {
        '0xA700b4eB416Be35b2911fd5Dee80678ff64fF6C9': ['AAAVE', 18],
        '0x7Fc66500c84A76Ad7e9c93437bFc5Ac33E2DDaE9': ['AAVE', 18],
        '0x5E8C8A7243651DB1384C0dDfDbE39761E8e7E51a': ['ALINK', 18],
        '0x4d5F47FA6A74757f35C14fD3a6Ef8E3C9BC514E8': ['AWETH', 18],
        '0xB62132e35a6c13ee1EE0f84dC5d40bad8d815206': ['NEXO', 18],
        '0x999999999991E178D52Cd95AFd4b00d066664144': ['sPENDLE', 18],
        '0x643C4E15d7d62Ad0aBeC4a9BD4b001aA3Ef52d66': ['SYRUP', 18],
        '0x7f39C581F595B53c5cb19bD0b3f8dA6c935E2Ca0': ['wstETH', 18],
        '0x0B925eD163218f6662a35e0f0371Ac234f9E9371': ['aETHwstETH', 18],
        '0xdAC17F958D2ee523a2206206994597C13D831ec7': ['USDT', 6],
        '0x44D280a4cf39CE417A7c2b36695F95C6D80E5A57': ['USDC', 6],
        '0x6df1C1E379bC5a00a7b4C6e67A203333772f45A8': ['variableDebtEthUSDT', 6],
        '0x72E95b8931767C79bA4EeE721354d6E99a61D004': ['variableDebtEthUSDC', 6],
      } },
    { name: 'Arbitrum', native: 'ETH', api: 'https://arbitrum.blockscout.com', moralis: 'arbitrum', rpc: 'https://arbitrum-one-rpc.publicnode.com',
      tokens: {
        '0x912CE59144191C1204E64559FE8253a0e49E6548': ['ARB', 18],
        '0xe50fA9b3c56FfB159cB0FCA61F5c9D750e8128c8': ['AWETH', 18],
        '0xaf88d065e77c8cC2239327C5EDb3A432268e5831': ['USDC', 6],
        '0xf611aEb5013fD2c0511c9CD55c7dc5C1140741A6': ['variableDebtArbUSDCn', 6],
        '0xfb00ac187a8eb5afae4eace434f493eb62672df7': ['variableDebtArbUSDT', 6],
        '0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f': ['WBTC', 8],
        '0x078f358208685046a11C85e8ad32895DED33A249': ['aArbWBTC', 8],
        '0x5979D7b546E38E414F7E9822514be443A4800529': ['wstETH', 8],
        '0x513c7E3a9c69cA3e22550eF58AC1C0088e918FFf': ['aArbwstETH', 8],
        '0xba5DdD1f9d7F570dc94a51479a000E3BCE967196': ['AAVE', 18],
        '0xf97f4df75117a78c1A5a0DBb814Af92458539FB4': ['LINK', 18],
        
      } },
    { name: 'Unichain', native: 'ETH', api: 'https://unichain.blockscout.com', rpc: 'https://mainnet.unichain.org',
      tokens: {
        '0x15D0e0c55a3E7eE67152aD7E89acf164253Ff68d': ['HYPE', 18],
      } },
  ],
  hyperliquid: 'https://api.hyperliquid.xyz/info',
  // BSC (sin clave): RPC público de PublicNode + tokens BEP-20 a reconocer (todos con 18 decimales)
 bsc: {
    rpc: 'https://bsc-rpc.publicnode.com', native: 'BNB',
    tokens: {
      '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c': 'BTCB',
      '0x55d398326f99059fF775485246999027B3197955': 'USDT',
      '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d': 'USDC',
      '0x2170Ed0880ac9A755fd29B2688956BD959F933F8': 'ETH',
      '0xf8a0bf9cf54bb92f17374d9e9a321e6a111a51bd': 'LINK',
      '0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82': 'CAKE',
      '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c': 'WBNB',
      '0x56a7ddc4e848EbF43845854205ad71D5D5F72d3D': 'aBnbBTCB',
      '0x9b00a09492a626678e5a3009982191586c444df9': 'aBnbWBNB',
      '0xa9251ca9de909cb71783723713b21e4233fbf1b1': 'aBnbUSDT',
      '0x00901a076785e0906d1028c7d6372d247bec7d61': 'aBnbUSDC',
      '0x2E94171493fAbE316b6205f1585779C887771E2F': 'aBnbETH',
      '0xf8bb2be50647447fb355e3a77b81be4db64107cd': 'variableDebtBnbUSDT',
      '0x0e76414d433ddfe8004d2a7505d218874875a996': 'variableDebtBnbWBNB',
      '0x7b1e82f4f542fbb25d64c5523fe3e44abe4f2702': 'variableDebtBnbBTCB',
      '0xcDBBEd5606d9c5C98eEedd67933991dC17F0c68d': 'variableDebtBnbUSDC',
      '0xBf5140A22578168FD562DCcF235E5D43A02ce9B1': 'UNI',
      '0xb3ed0a426155b79b898849803e3b36552f7ed507': 'PENDLE',
    },
  },
  tronApi: 'https://api.trongrid.io',
  tronTokens: { TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t: { symbol: 'USDT', decimals: 6 } },
  cosmosRest: ['https://cosmos-rest.publicnode.com', 'https://rest.cosmos.directory/cosmoshub'],
};

// APR de staking leído de DefiLlama. Para cada token se prueban las reglas en orden y se usa el pool con más TVL que cumpla:
// project (contiene), symbol (igual), chain (igual). «approx» marca un pool parecido usado como referencia.
// Si ninguna regla encuentra pool, se muestra un APR de ejemplo.
export const APR_SOURCES = {
  SKY: [{ project: 'sky-lending', symbol: 'SKY', chain: 'Ethereum' }, { project: 'sky', symbol: 'SKY', chain: 'Ethereum' }],
  HYPE: [{ project: 'kinetiq', chain: 'Hyperliquid L1', approx: true }],
  ATOM: [{ project: 'stride', symbol: 'ATOM', approx: true }],
  PENDLE: [{ project: 'pendle', symbol: 'SPENDLE' }],
};

// APR por defecto (%) cuando DefiLlama no da uno para ese token. Puedes cambiarlos aquí.
export const STAKING_APR_DEFAULT = { SKY: 4.7, TRX: 3.3, HYPE: 2.2, ATOM: 14, PENDLE: 1.5, SOL: 5.5 };

// Claves de API (opcionales): pégalas entre las comillas.
// ATENCIÓN: este archivo es público en GitHub, así que cualquiera podría ver y usar tus claves. Usa planes gratuitos y, si las ves usadas por otros, genera claves nuevas.
export const API_KEYS = {
  MORALIS_API_KEY: '',  // EVM: Base, Ethereum y Arbitrum (https://admin.moralis.com)
};
