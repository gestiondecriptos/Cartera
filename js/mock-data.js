// DATOS SIMULADOS (de ejemplo). Solo se usan si una API falla.
// Los importes NO son tuyos: sirven para ver cómo funciona el motor contable.
export const MOCK_EUR_USD = 1.08;

const USD = {
  BTC: 95000, ETH: 3300, BNB: 620, SOL: 180, LINK: 18, SKY: 0.06, AAVE: 230, NEXO: 1.2,
  OKB: 50, TRX: 0.25, HYPE: 28, ATOM: 6, USDC: 1, USDT: 1, SYRUP: 0.4, PENDLE: 4.5,
  CAKE: 2.5, WBTC: 95000, BTCB: 95000, PSOL: 190, ARB: 0.4,
};

export const MOCK_PRICES = Object.fromEntries(
  Object.entries(USD).map(([s, usd]) => [s, { usd, eur: usd / MOCK_EUR_USD }])
);
