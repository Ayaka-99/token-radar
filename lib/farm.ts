// Deterministic plan-sized farm playbooks, net-EV verdicts (FARM / THIN / SKIP),
// and compact dashboard data serialization (kept well under dossier 64 KiB cap).
// Pure functions only: no network, no Date.now(), no Math.random().

import type { BoardRow, BoardSummary } from './model.ts';

export type FarmVerdict = 'FARM' | 'THIN' | 'SKIP';

export interface FarmInput {
  slug: string;
  name: string;
  category: string;
  chains: string[];
  chainCount?: number;
  tvl_usd: number;
  change_7d: number | null;
  ageDays: number | null;
  implied_value_usd: number;
  rem_launch_odds: number;
}

export interface FarmStep {
  title: string;
  body: string;
  cost: string;
  time: string;
}

export interface FarmEconomics {
  firstChain: string;
  primaryChain: string;
  secondaryChain: string | null;
  capitalUsd: number;
  holdWeeks: number;
  totalCalls: number;
  gasUsd: number;
  frictionUsd: number;
  cashCostUsd: number;
  oppCostRefUsd: number;
  condGrossUsd: number;
  expGrossUsd: number;
  condNetUsd: number;
  expNetUsd: number;
  expAprPct: number;
  breakEvenCondUsd: number;
  breakEvenExpUsd: number;
  verdict: FarmVerdict;
}

// Per-transaction gas estimates covering every chain on the pre-token board.
const GAS_TIERS: Array<[number, string[]]> = [
  [2.0, ['Ethereum']],
  [1.5, ['Bitcoin']],
  [1.0, ['Tron']],
  [0.3, ['RSK']],
  [0.1, ['Avalanche', 'Stacks']],
  [0.08, ['Binance']],
  [0.05, ['Arbitrum', 'Optimism', 'zkSync Era', 'Starknet', 'Provenance', 'Cardano', 'Doge']],
  [0.04, ['Linea', 'Scroll', 'Blast', 'Polygon zkEVM']],
  [0.03, ['Base', 'Mantle', 'Manta', 'Hemi', 'Citrea', 'BOB', 'Bitlayer', 'Metis', 'Zircuit', 'Taiko', 'Goat']],
  [
    0.02,
    [
      'Polygon', 'Ink', 'Unichain', 'Monad', 'Berachain', 'Katana', 'Morph',
      'Robinhood Chain', 'Plume Mainnet', 'Plume', 'Bittensor', 'Bittensor EVM',
      'BSquared', 'Mezo', 'Op_Bnb', 'Sophon', 'World Chain', 'Reya Network',
      'Fluent', 'Pharos', 'Canton', 'Story', 'Etherlink', 'Strato', 'Hibachi',
      'Babylon Genesis', 'Bifrost Network', 'ZIGChain', 'Aleo', 'CORE',
      'TAC', 'Soneium', 'Mode', 'X Layer', 'Fraxtal', 'Swellchain', 'ApeChain',
      'Corn', 'Cronos', 'Litecoin', 'Filecoin', 'Rayls', 'Elysium Kinetiq',
      'BOT Chain', 'MetalL2', 'ZetaChain', 'Lisk', 'HeLa', 'zkLink', 'Moonbeam',
    ],
  ],
  [
    0.01,
    [
      'Sei', 'Solana', 'Hyperliquid L1', 'Sui', 'Aptos', 'Stellar', 'Plasma',
      'Tempo', 'Ripple', 'XRPL EVM', 'Flare', 'Algorand', 'Arc', 'Stable',
      'Noble', 'RISE', 'XION', 'Celo', 'Ronin', 'Klaytn', 'Flow', 'Qubic',
      'Sonic', 'Fantom', 'Near', 'MegaETH', 'Kava', 'Zcash', 'Peaq', 'Pulse',
      'Telos', 'Saga', 'Nibiru', 'Evmos', 'ThunderCore', 'Astar',
    ],
  ],
];

export const GAS_USD: Record<string, number> = (() => {
  const m: Record<string, number> = {};
  for (const [usd, list] of GAS_TIERS) {
    for (const c of list) m[c] = usd;
  }
  return m;
})();

export const DEFAULT_GAS_USD = 0.15;
export const AIRDROP_SHARE = 0.05;
export const RISK_FREE_APR = 0.04;

export function getGasUsd(chain: string): number {
  return GAS_USD[chain] ?? DEFAULT_GAS_USD;
}

export type FamilyId =
  | 'curator'
  | 'yield'
  | 'lending'
  | 'cdp'
  | 'exchange'
  | 'otc'
  | 'perpetuals'
  | 'prediction'
  | 'rwa'
  | 'basis'
  | 'staking'
  | 'bitcoin'
  | 'chain'
  | 'insurance'
  | 'payments'
  | 'cedefi'
  | 'indexes'
  | 'governance'
  | 'generic';

export const CATEGORY_TO_FAMILY: Record<string, FamilyId> = {
  'Risk Curators': 'curator',
  'Onchain Capital Allocator': 'curator',
  Yield: 'yield',
  'Yield Aggregator': 'yield',
  Farm: 'yield',
  'Liquidity Manager': 'yield',
  'Leveraged Farming': 'yield',
  Lending: 'lending',
  'Collateral Markets': 'lending',
  'Uncollateralized Lending': 'lending',
  CDP: 'cdp',
  'CDP Manager': 'cdp',
  'Collateral Management': 'cdp',
  Dexs: 'exchange',
  'OTC Marketplace': 'otc',
  Derivatives: 'perpetuals',
  Options: 'perpetuals',
  'Interest Rate Derivatives': 'perpetuals',
  'Prediction Market': 'prediction',
  RWA: 'rwa',
  'Basis Trading': 'basis',
  'Stablecoin Wrapper': 'basis',
  'Dual-Token Stablecoin': 'basis',
  'Staking Pool': 'staking',
  Restaking: 'staking',
  'Anchor BTC': 'bitcoin',
  'Decentralized BTC': 'bitcoin',
  Chain: 'chain',
  'Cross Chain Bridge': 'chain',
  Insurance: 'insurance',
  Payments: 'payments',
  'Crypto Card Issuer': 'payments',
  CeDeFi: 'cedefi',
  Indexes: 'indexes',
  'Governance Incentives': 'governance',
};

export interface FamilyProfile {
  asset: string;
  entry: string;
  weekly: string;
  risk: string;
  exit: string;
  exitTime: string;
  feeBps: number;
  yieldBearing: boolean;
}

export const FAMILY_PROFILES: Record<FamilyId, FamilyProfile> = {
  curator: {
    asset: 'USDC or WETH',
    entry: 'deposit {C} into the deepest stablecoin vault {N} curates',
    weekly: 'audit vault allocation and claim streamed incentives',
    risk: 'Verify {N} vault caps and underlying lending markets; cap any curator <20% of stables',
    exit: 'redeem vault shares (large exits wait on idle liquidity)',
    exitTime: '1–2 days',
    feeBps: 5,
    yieldBearing: true,
  },
  yield: {
    asset: 'USDC or ETH',
    entry: "deposit {C} into {N}'s highest-TVL vault or pool",
    weekly: 'claim accrued yield and compound once',
    risk: 'Check {N} audits, strategy dependencies, and withdrawal queue terms first',
    exit: 'withdraw vault shares and residual yield',
    exitTime: 'same day',
    feeBps: 10,
    yieldBearing: true,
  },
  lending: {
    asset: 'ETH, BTC wrapper or USDC',
    entry: 'supply {C} collateral on {N} and borrow up to {B} USDC (<35% LTV)',
    weekly: 'repay 10% of debt and re-borrow so supply and borrow log activity',
    risk: 'Set price alerts and verify {N} liquidation thresholds; keep health factor >1.8',
    exit: 'repay borrow balance in full and withdraw collateral',
    exitTime: 'same day',
    feeBps: 15,
    yieldBearing: true,
  },
  cdp: {
    asset: 'ETH, LST or BTC wrapper',
    entry: 'deposit {C} into a {N} vault and mint up to {B} stablecoin (>200% CR)',
    weekly: 'stake minted stablecoin in savings and top up collateral if ratio slips',
    risk: 'Check {N} minimum collateral ratio and redemption queue; stay well above floor',
    exit: 'repay minted debt and withdraw collateral',
    exitTime: 'same day',
    feeBps: 20,
    yieldBearing: true,
  },
  exchange: {
    asset: 'correlated pair (USDC/USDT or native/LST)',
    entry: "split {C} 50/50 in {N}'s deepest correlated pool and run 3 × {S} swaps",
    weekly: 'run one {S} swap and re-center LP range if price drifts out of bounds',
    risk: 'Verify {N} pool depth and fee tier; use correlated pairs to limit IL',
    exit: 'remove LP position and collect accrued swap fees',
    exitTime: 'same day',
    feeBps: 25,
    yieldBearing: true,
  },
  otc: {
    asset: 'USDC',
    entry: 'complete {N} onboarding and post {C} in maker limit orders on its deepest book',
    weekly: 'refresh two {S} maker fills or rotate liquidity across active OTC books',
    risk: 'Confirm {N} KYC/region eligibility, custody terms, and withdrawal limits first',
    exit: 'cancel open orders and withdraw settled USDC',
    exitTime: 'same day',
    feeBps: 20,
    yieldBearing: false,
  },
  perpetuals: {
    asset: 'USDC margin',
    entry: 'deposit {C} margin on {N} and run 1–2x delta-neutral trades (~{S} clip)',
    weekly: 'generate steady weekly volume (~{S}–{B}) at 1–2x; points reward consistency',
    risk: 'Check {N} taker fees, funding, and oracle spread; never exceed 2x leverage',
    exit: 'close open positions and withdraw USDC margin',
    exitTime: 'same day',
    feeBps: 40,
    yieldBearing: false,
  },
  prediction: {
    asset: 'USDC',
    entry: 'post paired YES/NO maker limit orders (~{S}/side) in liquid {N} markets',
    weekly: 'rotate {S} across 2–3 high-volume markets resolving within 30 days',
    risk: 'Audit {N} resolution criteria and oracle dispute rules; avoid thin unhedged books',
    exit: 'close or redeem resolved shares back to USDC',
    exitTime: 'same day',
    feeBps: 20,
    yieldBearing: false,
  },
  rwa: {
    asset: 'USDC',
    entry: "complete {N}'s KYC onboarding and subscribe {C} to its tokenized yield fund",
    weekly: 'verify NAV accrual and confirm points/reward tracking eligibility',
    risk: 'Confirm {N} KYC/non-US eligibility, issuer attestation, and business-day settlement',
    exit: 'submit fund redemption request back to USDC',
    exitTime: '1–3 business days',
    feeBps: 15,
    yieldBearing: true,
  },
  basis: {
    asset: 'USDC or USDT',
    entry: "mint {C} of {N}'s yield-bearing stablecoin and stake it for points",
    weekly: 'check perp funding-rate yield; negative funding compresses payouts',
    risk: 'Inspect {N} custodian proof-of-reserves and unstake cooldown; depegs hit stakers first',
    exit: 'initiate unstake cooldown (up to 7 days) and redeem to USDC',
    exitTime: 'up to 7 days',
    feeBps: 20,
    yieldBearing: true,
  },
  staking: {
    asset: 'native token or ETH',
    entry: 'stake {C} through {N} and hold the liquid receipt token in wallet',
    weekly: 'review validator uptime and claim streamed staking incentives',
    risk: 'Check {N} validator slashing history, decentralization, and receipt peg first',
    exit: 'enter unstaking queue or swap receipt token',
    exitTime: '1–14 days',
    feeBps: 15,
    yieldBearing: true,
  },
  bitcoin: {
    asset: 'BTC',
    entry: 'deposit {C} in BTC into {N} and hold the minted receipt token',
    weekly: 'verify BTC peg health and claim accrued protocol rewards',
    risk: 'Audit {N} bridge/custodian security and native BTC redemption queue first',
    exit: 'burn receipt token to redeem native BTC',
    exitTime: '1–3 days',
    feeBps: 25,
    yieldBearing: true,
  },
  chain: {
    asset: 'ETH or USDC',
    entry: 'bridge {C} via canonical bridge into {N} and run 3 native actions (swap, lend, LP)',
    weekly: 'execute one {S} transaction in a distinct native app on {N}',
    risk: 'Verify {N} canonical bridge exit delay (up to 7d) and native gas availability',
    exit: 'unwind native positions and bridge back out',
    exitTime: 'up to 7 days',
    feeBps: 25,
    yieldBearing: false,
  },
  insurance: {
    asset: 'USDC or ETH',
    entry: "underwrite {C} in {N}'s highest-capacity pool with clean claims history",
    weekly: 'monitor active cover utilization, pending claims, and underwriting yield',
    risk: 'Review {N} covered-protocol risk exposure and claim-pause rules before underwriting',
    exit: 'submit withdrawal notice and redeem after cooldown',
    exitTime: '3–7 days',
    feeBps: 15,
    yieldBearing: true,
  },
  payments: {
    asset: 'USDC or BTC',
    entry: 'open a funded channel/account ({C}) on {N} and run 3 distinct {S} transfers',
    weekly: 'route one {S} payment to sustain active-account history',
    risk: 'Confirm {N} custody limits, channel liquidity, and regional compliance rules',
    exit: 'settle open channels back to self-custody wallet',
    exitTime: 'same day',
    feeBps: 15,
    yieldBearing: false,
  },
  cedefi: {
    asset: 'USDC or USDT',
    entry: "complete {N}'s onboarding and allocate {C} into its primary yield sleeve",
    weekly: 'verify proof-of-reserves reporting and claim accrued rewards',
    risk: 'Audit {N} custodian solvency disclosures and withdrawal SLA; cap sizing strictly',
    exit: 'submit withdrawal back to self-custody wallet',
    exitTime: '1–2 days',
    feeBps: 15,
    yieldBearing: true,
  },
  indexes: {
    asset: 'USDC or ETH',
    entry: "mint or buy {C} of {N}'s flagship index basket and stake in its gauge",
    weekly: 'check basket rebalance weights and claim gauge incentives',
    risk: 'Review {N} constituent weights and mint/redeem slippage; carries full market beta',
    exit: 'unstake and redeem index shares to underlying/USDC',
    exitTime: 'same day',
    feeBps: 25,
    yieldBearing: true,
  },
  governance: {
    asset: 'USDC or partner gov token',
    entry: 'lock or delegate {C} on {N} and cast an epoch gauge vote',
    weekly: 'vote in the weekly incentive epoch and claim bribe distributions',
    risk: 'Confirm {N} vote-escrow lock duration and exit terms; locks cannot exit early',
    exit: 'claim final epoch rewards and withdraw principal at lock expiry',
    exitTime: 'at lock expiry',
    feeBps: 20,
    yieldBearing: true,
  },
  generic: {
    asset: 'USDC',
    entry: "deposit {C} into {N}'s primary active pool or product",
    weekly: 'make one on-chain interaction (deposit, claim, or governance)',
    risk: 'Verify {N} contract audits, admin timelocks, and withdrawal path first',
    exit: 'withdraw principal and claim pending rewards',
    exitTime: 'same day',
    feeBps: 15,
    yieldBearing: true,
  },
};

export function getPlanCapital(tvlUsd: number): number {
  if (tvlUsd >= 500_000_000) return 5000;
  if (tvlUsd >= 100_000_000) return 2500;
  if (tvlUsd >= 30_000_000) return 1000;
  return 500;
}

export function getHoldWeeks(ageDays: number | null): number {
  if (ageDays !== null && ageDays < 180) return 6;
  return 4;
}

export function fmtUsd(x: number): string {
  if (!Number.isFinite(x) || x < 0) return '$0.00';
  if (x < 100) return `$${x.toFixed(2)}`;
  if (x < 1000) return `$${Math.round(x)}`;
  return `$${Math.round(x).toLocaleString('en-US')}`;
}

export function fmtShortUsd(x: number): string {
  if (!Number.isFinite(x) || x < 0) return '$0.00';
  if (x >= 1_000_000_000) return `$${(x / 1_000_000_000).toFixed(2)}B`;
  if (x >= 1_000_000) return `$${(x / 1_000_000).toFixed(1)}M`;
  return fmtUsd(x);
}

export function pickChains(chains: string[]): {
  firstChain: string;
  primary: string;
  secondary: string | null;
} {
  const listed = chains.filter(Boolean).slice(0, 3);
  if (listed.length === 0) return { firstChain: 'Ethereum', primary: 'Ethereum', secondary: null };
  const firstChain = listed[0]!;
  const firstGas = getGasUsd(firstChain);
  let primary = firstChain;
  let primaryGas = firstGas;
  for (let i = 1; i < listed.length; i++) {
    const c = listed[i]!;
    const g = getGasUsd(c);
    if (g <= firstGas / 3 && g < primaryGas) {
      primary = c;
      primaryGas = g;
    }
  }
  let secondary: string | null = null;
  let secondaryGas = Infinity;
  for (const c of listed) {
    if (c === primary) continue;
    const g = getGasUsd(c);
    if (g < secondaryGas) {
      secondary = c;
      secondaryGas = g;
    }
  }
  return { firstChain, primary, secondary };
}

export function evaluateFarmEconomics(input: FarmInput, capitalOverride?: number): FarmEconomics {
  const fam: FamilyId = CATEGORY_TO_FAMILY[input.category] ?? 'generic';
  const profile = FAMILY_PROFILES[fam];
  const { firstChain, primary, secondary: rawSecondary } = pickChains(input.chains);
  const capitalUsd = capitalOverride ?? getPlanCapital(input.tvl_usd);
  const secondary =
    rawSecondary && (getGasUsd(rawSecondary) < 1.0 || capitalUsd >= 2500) ? rawSecondary : null;
  const holdWeeks = getHoldWeeks(input.ageDays);
  const isStaging = input.change_7d !== null && input.change_7d < -10;
  const entryCalls = isStaging ? 4 : 2;

  const pGas = getGasUsd(primary);
  const sGas = secondary ? getGasUsd(secondary) : 0;
  const primaryCalls = 1 + entryCalls + holdWeeks + 2;
  const secondaryCalls = secondary ? 3 : 0;
  const totalCalls = primaryCalls + secondaryCalls;
  const gasUsd = Math.round((pGas * primaryCalls + sGas * secondaryCalls) * 100) / 100;

  const bridgeFee = secondary ? (primary === 'Ethereum' || secondary === 'Ethereum' ? 4.0 : 1.0) : 0;
  const protocolFee = (capitalUsd * profile.feeBps) / 10_000;
  const frictionUsd = Math.round((bridgeFee + protocolFee) * 100) / 100;
  const cashCostUsd = Math.round((gasUsd + frictionUsd) * 100) / 100;
  const oppCostRefUsd = Math.round(capitalUsd * RISK_FREE_APR * (holdWeeks / 52) * 100) / 100;

  const condRate = input.tvl_usd > 0 ? (input.implied_value_usd / input.tvl_usd) * AIRDROP_SHARE : 0;
  const expRate = condRate * Math.max(0.05, Math.min(1, input.rem_launch_odds));
  const condGrossUsd = Math.round(capitalUsd * condRate * 100) / 100;
  const expGrossUsd = Math.round(capitalUsd * expRate * 100) / 100;
  const condNetUsd = Math.round((condGrossUsd - cashCostUsd) * 100) / 100;
  const expNetUsd = Math.round((expGrossUsd - cashCostUsd) * 100) / 100;
  const expAprPct =
    capitalUsd > 0 ? Math.round(((expNetUsd / capitalUsd) * (52 / holdWeeks)) * 1000) / 10 : 0;

  const fixedCost = gasUsd + bridgeFee;
  const unitDrag = profile.feeBps / 10_000;
  const breakEvenCondUsd = condRate > unitDrag ? Math.round(fixedCost / (condRate - unitDrag)) : 0;
  const breakEvenExpUsd = expRate > unitDrag ? Math.round(fixedCost / (expRate - unitDrag)) : 0;

  let verdict: FarmVerdict;
  if (expNetUsd >= 3.0 && expGrossUsd >= cashCostUsd * 1.4) {
    verdict = 'FARM';
  } else if (condNetUsd > 0) {
    verdict = 'THIN';
  } else {
    verdict = 'SKIP';
  }

  return {
    firstChain,
    primaryChain: primary,
    secondaryChain: secondary,
    capitalUsd,
    holdWeeks,
    totalCalls,
    gasUsd,
    frictionUsd,
    cashCostUsd,
    oppCostRefUsd,
    condGrossUsd,
    expGrossUsd,
    condNetUsd,
    expNetUsd,
    expAprPct,
    breakEvenCondUsd,
    breakEvenExpUsd,
    verdict,
  };
}

export function buildFarmPlan(input: FarmInput, capitalOverride?: number): FarmStep[] {
  const fam: FamilyId = CATEGORY_TO_FAMILY[input.category] ?? 'generic';
  const profile = FAMILY_PROFILES[fam];
  const econ = evaluateFarmEconomics(input, capitalOverride);
  const firstGas = getGasUsd(econ.firstChain);
  const pGas = getGasUsd(econ.primaryChain);
  const sGas = econ.secondaryChain ? getGasUsd(econ.secondaryChain) : 0;
  const isMomentum = input.change_7d !== null && input.change_7d > 5;
  const isStaging = input.change_7d !== null && input.change_7d < -10;
  const entryCalls = isStaging ? 4 : 2;
  const enterTime = isStaging ? '7 days' : '15 min';
  const chainTotal = input.chainCount ?? input.chains.length;
  const capTxt = fmtUsd(econ.capitalUsd);
  const sliceTxt = fmtUsd(Math.max(50, Math.round((econ.capitalUsd * 0.1) / 25) * 25));
  const borrowTxt = fmtUsd(Math.max(100, Math.round((econ.capitalUsd * 0.3) / 50) * 50));
  const fill = (t: string): string =>
    t.replace(/\{N\}/g, input.name).replace(/\{C\}/g, capTxt).replace(/\{S\}/g, sliceTxt).replace(/\{B\}/g, borrowTxt);

  const steps: FarmStep[] = [];

  // 1. Pre-entry check (chronologically first — before funding/depositing!)
  steps.push({
    title: 'Pre-entry check',
    body: `${fill(profile.risk)}.`,
    cost: '$0',
    time: '10 min',
  });

  // 2. Fund
  const routeNote =
    econ.primaryChain !== econ.firstChain
      ? ` (${econ.primaryChain} saves gas vs ${econ.firstChain} at ${fmtUsd(firstGas)}/call.)`
      : '';
  steps.push({
    title: 'Fund',
    body: `Send ${capTxt} in ${profile.asset} to a dedicated wallet on ${econ.primaryChain}, plus ${fmtUsd(econ.gasUsd * 1.5)} in native gas for ${econ.totalCalls} calls.${routeNote}`,
    cost: `${fmtUsd(pGas)} transfer`,
    time: '10 min',
  });

  // 3. Enter
  const entryAction = fill(profile.entry);
  const entryCap = entryAction.charAt(0).toUpperCase() + entryAction.slice(1);
  let timingNote = '';
  if (isMomentum) {
    timingNote = ` Enter within 48 hours: TVL rose +${input.change_7d!.toFixed(1)}% in 7d, diluting later entrants.`;
  } else if (isStaging) {
    const tranche = fmtUsd(Math.round(econ.capitalUsd / 3));
    timingNote = ` Stage in 3 × ${tranche} tranches over 7 days: TVL fell ${Math.abs(input.change_7d!).toFixed(1)}% in 7d, so confirm outflows stabilize.`;
  }
  const feeUsd = Math.round(((econ.capitalUsd * profile.feeBps) / 10_000) * 100) / 100;
  steps.push({
    title: 'Enter',
    body: `${entryCap} on ${econ.primaryChain}.${timingNote}`,
    cost: `${fmtUsd(pGas * entryCalls)} gas + ${fmtUsd(feeUsd)} (${profile.feeBps} bps)`,
    time: enterTime,
  });

  // 4. Second chain (multi-chain only)
  if (econ.secondaryChain) {
    const bFee = econ.primaryChain === 'Ethereum' || econ.secondaryChain === 'Ethereum' ? 4 : 1;
    steps.push({
      title: 'Second chain',
      body: `Bridge ${fmtUsd(Math.round(econ.capitalUsd * 0.25))} to ${econ.secondaryChain} and repeat the core action; ${input.name} spans ${chainTotal} chains and multi-chain activity often qualifies separately.`,
      cost: `${fmtUsd(sGas * 3)} gas + ~${fmtUsd(bFee)} bridge`,
      time: '20 min',
    });
  }

  // 5. Hold
  let tenureNote: string;
  if (input.ageDays === null) {
    tenureNote = 'Listing date is unreported, so use a standard 4-week snapshot window.';
  } else if (input.ageDays < 180) {
    tenureNote = `Only ${Math.round(input.ageDays)}d tracked with no token; hold 6 weeks to anchor early-cohort multipliers.`;
  } else if (input.ageDays >= 1095) {
    tenureNote = `Long holdout (${Math.round(input.ageDays)}d tracked); hold 4 weeks only if organic yield covers cash cost.`;
  } else {
    tenureNote = `${Math.round(input.ageDays)}d tracked with no token; hold 4 weeks across at least one full snapshot epoch.`;
  }
  const oppNote = profile.yieldBearing
    ? `$0 cash (ref ${fmtUsd(econ.oppCostRefUsd)} @ 4%, offset by base yield)`
    : `$0 cash (ref ${fmtUsd(econ.oppCostRefUsd)} idle @ 4% APR)`;
  steps.push({
    title: 'Hold',
    body: `Keep capital deployed for ${econ.holdWeeks} weeks without churning (time-weighted points). ${tenureNote}`,
    cost: oppNote,
    time: `${econ.holdWeeks} weeks`,
  });

  // 6. Weekly touch
  steps.push({
    title: 'Weekly touch',
    body: `Once per week, ${fill(profile.weekly)}.`,
    cost: `${fmtUsd(pGas * econ.holdWeeks)} (${econ.holdWeeks} calls)`,
    time: '5 min/wk',
  });

  // 7. Exit & claim
  steps.push({
    title: 'Exit & claim',
    body: `To unwind, ${fill(profile.exit)}, and claim any post-TGE token rewards.`,
    cost: `${fmtUsd(pGas * 2)} (2 calls)`,
    time: profile.exitTime,
  });

  // 8. Budget & Verdict (penny-exact reconciliation + true elapsed & active time)
  const oddsPct = Math.round(input.rem_launch_odds * 100);
  const netSign = econ.expNetUsd >= 0 ? '+' : '-';
  const aprTxt = `${econ.expAprPct >= 0 ? '+' : ''}${econ.expAprPct.toFixed(1)}% exp APR`;
  const fmtCap = (n: number): string => `$${Math.round(n).toLocaleString('en-US')}`;
  const beNote =
    econ.verdict === 'FARM'
      ? econ.breakEvenExpUsd > 0
        ? `min cap ${fmtCap(econ.breakEvenExpUsd)}`
        : `cond. min cap ${fmtCap(econ.breakEvenCondUsd)}`
      : econ.breakEvenExpUsd > 0
        ? `needs ≥${fmtCap(econ.breakEvenExpUsd)} cap to clear expected cost`
        : econ.breakEvenCondUsd > 0
          ? `cond. min cap ${fmtCap(econ.breakEvenCondUsd)}; rely on organic yield`
          : 'fees exceed pro-rata yield; skip unless base yield pays';
  const activeMins = 10 + 10 + (isStaging ? 30 : 15) + (econ.secondaryChain ? 20 : 0) + econ.holdWeeks * 5 + 10;
  const activeHrs = (activeMins / 60).toFixed(1);
  const extraWks = (isStaging ? 1 : 0) + (profile.exitTime.includes('7') || profile.exitTime.includes('14') ? 1 : 0);
  const totalWks = econ.holdWeeks + extraWks;
  steps.push({
    title: `Verdict: ${econ.verdict}`,
    body: `At ${capTxt}, cash cost is ${fmtUsd(econ.cashCostUsd)} (${fmtUsd(econ.gasUsd)} gas + ${fmtUsd(econ.frictionUsd)} fees). 5% pro-rata of ${fmtShortUsd(input.implied_value_usd)} pays ${fmtUsd(econ.condGrossUsd)} if launched (${fmtUsd(econ.expGrossUsd)} at ${oddsPct}% odds; net ${netSign}${fmtUsd(Math.abs(econ.expNetUsd))} / ${aprTxt}; ${beNote}). Illustrative.`,
    cost: `${fmtUsd(econ.cashCostUsd)} cash`,
    time: `${totalWks} wks (~${activeHrs}h active)`,
  });

  return steps;
}

export function serializeFarmStep(step: FarmStep): string {
  let s = `${step.title}: ${step.body} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 595) s = `${s.slice(0, 592)}...`;
  return s;
}

export function farmSteps(input: FarmInput, capitalOverride?: number): string[] {
  return buildFarmPlan(input, capitalOverride).map(serializeFarmStep);
}

// Compact summary script written to dashboard/z-summary.js (~3.5 KB) so ALL dashboard
// source files fit 100% whole inside buildDossier's 65,536-byte text cap with zero cut.
export function buildSummaryScript(board: BoardRow[], summary: BoardSummary): string {
  const boardCats = new Set(board.map((r) => r.category));
  const keptCatEff: Record<string, number> = {};
  for (const [k, v] of Object.entries(summary.model.cat_eff)) {
    if (boardCats.has(k)) keptCatEff[k] = v;
  }
  const compactFamilies = summary.families.map((f) => [
    f.family,
    f.priced_n,
    f.median_mult,
    f.fitted_mult,
    f.tok_n,
    f.total_n,
  ]);
  const compactAge = summary.age_curve.map((b) => [b.label, b.minDays, b.maxDays, b.tok_n, b.total_n, b.rate]);
  const compactAbl = summary.validation.ablations.map((a) => ({
    term: a.term,
    slope: a.slope,
    delta_med_x: a.delta_med_x,
    odds_delta_auc: a.odds_delta_auc,
    role: a.role,
  }));
  const u = summary.universe;
  const o = summary.odds;
  const payload = {
    as_of: summary.as_of,
    floor: summary.floor_usd,
    u: {
      total: u.total,
      trading_total: u.trading_total,
      trading_model_priced: u.trading_model_priced,
      trading_excl_priced: u.trading_excl_priced,
      trading_unpriced: u.trading_unpriced,
      watchlist_total: u.watchlist_total,
      watchlist_covered: u.watchlist_covered,
      discovery_total: u.discovery_total,
      excluded_total: u.excluded_total,
      excluded_reasons: u.excluded_reasons,
    },
    m: { ...summary.model, cat_eff: keptCatEff },
    o: {
      n: o.n_peers,
      nt: o.n_tokenized,
      b0: o.b0,
      b_tvl: o.b_tvl,
      b_age: o.b_age,
      b_age_hi: o.b_age_hi,
      b_age_miss: o.b_age_miss,
      b_ch: o.b_ch,
      b_g: o.b_g,
      ref_log_tvl: o.ref_log_tvl,
      ref_log_age: o.ref_log_age,
      ref_g: o.ref_g,
      fam_eff: o.fam_eff,
      brier: o.brier_10f,
      base: o.brier_base,
      skill: o.brier_skill,
      auc: o.auc_10f,
    },
    val: {
      lm: {
        n: summary.validation.loo_model.n,
        mx: summary.validation.loo_model.med_x,
        rm: summary.validation.loo_model.rmse,
        w2: summary.validation.loo_model.within_2x,
        w3: summary.validation.loo_model.within_3x,
      },
      lf: summary.validation.loo_flat25.med_x,
      lg: summary.validation.loo_global_med.med_x,
      ws: summary.validation.wf_split_date,
      wt: summary.validation.wf_train_n,
      wm: {
        n: summary.validation.wf_model.n,
        mx: summary.validation.wf_model.med_x,
        w3: summary.validation.wf_model.within_3x,
      },
      wf: summary.validation.wf_flat25.med_x,
      ab: compactAbl.map((a) => [a.term, a.slope, a.delta_med_x, a.odds_delta_auc, a.role]),
    },
    fams: compactFamilies,
    age: compactAge,
  };
  return `window.SUMMARY=${JSON.stringify(payload)};\n`;
}

// Full pre-token rows + ALL 416 trading protocols + ALL excluded pre-token protocols
// written to /output/data.js (beside dashboard/, outside the 64 KiB dossier source cap)
// so dashboard/model.js can LIVE-REFIT BOTH the 92-comp L1-IRLS valuation model AND the
// 436-peer logistic survival odds model in the browser, and Tab 2 can inspect all 758 protocols.
export function buildRowsScript(board: BoardRow[], summary: BoardSummary): string {
  const sortedRows = board.slice().sort((a, b) => a.rank - b.rank);
  const catSet = new Set<string>();
  for (const r of sortedRows) catSet.add(r.category);
  for (const c of summary.all_trading) catSet.add(c.category);
  for (const e of summary.excluded_pretoken) catSet.add(e.category);
  const catList = Array.from(catSet).sort();
  const catIdx = new Map<string, number>();
  catList.forEach((c, i) => catIdx.set(c, i));

  const chSet = new Set<string>();
  for (const r of sortedRows) {
    for (const c of r.chains.slice(0, 5)) chSet.add(c);
  }
  const chList = Array.from(chSet).sort();
  const chIdx = new Map<string, number>();
  chList.forEach((c, i) => chIdx.set(c, i));

  const rsnList = Array.from(new Set(summary.excluded_pretoken.map((e) => e.reason))).sort();
  const rsnIdx = new Map<string, number>();
  rsnList.forEach((r, i) => rsnIdx.set(r, i));

  const compactRows = sortedRows.map((r) => {
    const base: Array<number | string | null | number[]> = [
      r.rank,
      r.slug,
      r.name,
      catIdx.get(r.category) ?? 0,
      r.watchlist ? 1 : 0,
      r.tvl_usd,
      r.change_7d === null ? null : Math.round(r.change_7d * 100) / 100,
      r.ageDays,
      r.chains.slice(0, 5).map((c) => chIdx.get(c) ?? 0),
      r.chains.length,
      r.implied_value_usd,
      Math.round(r.peer_token_rate * 100),
      Math.round(r.rem_launch_odds * 100),
    ];
    const sd = r.raw_implied_usd - r.implied_value_usd;
    if (sd !== 0 || r.sibling_token !== null) {
      base.push(sd);
      if (r.sibling_token !== null) base.push(r.sibling_token);
    }
    return base;
  });

  const compactSectors = summary.sectors
    .filter((s) => catIdx.has(s.category))
    .map((s) => [catIdx.get(s.category)!, s.priced_n, s.median_mult, s.tok_n, s.total_n]);

  // All trading tokens: [slug, name, symbol, catIdx, tvl, mcap, looPred, g7d, ageDays, chCount, statusCode]
  // statusCode: 3=clean model comp (92), 2=clean unpriced (152), 1=excluded priced (36), 0=excluded unpriced (136)
  // Thus clean trading peers = statusCode >= 2 (exact 244 peers -> + 192 board = 436 clean eligible peers!)
  const compactTrading = summary.all_trading.map((c) => [
    c.slug,
    c.name,
    c.symbol ?? '',
    catIdx.get(c.category) ?? 0,
    c.tvl_usd,
    c.mcap_usd,
    c.loo_pred_usd,
    c.change_7d,
    c.ageDays,
    c.chainCount,
    c.status === 'model' ? 3 : c.status === 'excluded' ? 1 : c.clean ? 2 : 0,
  ]);

  const compactExcl = summary.excluded_pretoken.map((e) => [
    e.slug,
    e.name,
    catIdx.get(e.category) ?? 0,
    e.tvl_usd,
    rsnIdx.get(e.reason) ?? 0,
  ]);

  const boardCats = new Set(sortedRows.map((r) => r.category));
  const oddsCatEff: Record<string, number> = {};
  for (const [k, v] of Object.entries(summary.odds.cat_eff)) {
    if (boardCats.has(k)) oddsCatEff[k] = v;
  }

  return `window.BOARD_ROWS=${JSON.stringify({
    cats: catList,
    chs: chList,
    rsns: rsnList,
    gas: GAS_USD,
    oc: oddsCatEff,
    secs: compactSectors,
    rows: compactRows,
    trading: compactTrading,
    excl: compactExcl,
  })};\n`;
}
