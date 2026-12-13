// Deterministic farm-economics & playbook engine (exact parity with lib/farm.ts).
const GAS_USD=(window.BOARD_ROWS&&window.BOARD_ROWS.gas)||{Ethereum:2,Bitcoin:1.5,Tron:1,Arbitrum:0.05,Base:0.03,Polygon:0.02,Solana:0.01};
const CAT_FAM={};
[["curator","Risk Curators,Onchain Capital Allocator"],["yield","Yield,Yield Aggregator,Farm,Liquidity Manager,Leveraged Farming"],["lending","Lending,Collateral Markets,Uncollateralized Lending"],["cdp","CDP,CDP Manager,Collateral Management"],["exchange","Dexs"],["otc","OTC Marketplace"],["perpetuals","Derivatives,Options,Interest Rate Derivatives"],["prediction","Prediction Market"],["rwa","RWA"],["basis","Basis Trading,Stablecoin Wrapper,Dual-Token Stablecoin"],["staking","Staking Pool,Restaking"],["bitcoin","Anchor BTC,Decentralized BTC"],["chain","Chain,Cross Chain Bridge"],["insurance","Insurance"],["payments","Payments,Crypto Card Issuer"],["cedefi","CeDeFi"],["indexes","Indexes"],["governance","Governance Incentives"]].forEach(([f,s])=>s.split(",").forEach((c)=>{CAT_FAM[c]=f;}));

// [asset, entry, weekly, risk, exit, exitTime, feeBps, yieldBearing]
const PROFILES={
  curator:["USDC or WETH","deposit {C} into the deepest stablecoin vault {N} curates","audit vault allocation and claim streamed incentives","Verify {N} vault caps and underlying lending markets; cap any curator <20% of stables","redeem vault shares (large exits wait on idle liquidity)","1–2 days",5,1],
  yield:["USDC or ETH","deposit {C} into {N}'s highest-TVL vault or pool","claim accrued yield and compound once","Check {N} audits, strategy dependencies, and withdrawal queue terms first","withdraw vault shares and residual yield","same day",10,1],
  lending:["ETH, BTC wrapper or USDC","supply {C} collateral on {N} and borrow up to {B} USDC (<35% LTV)","repay 10% of debt and re-borrow so supply and borrow log activity","Set price alerts and verify {N} liquidation thresholds; keep health factor >1.8","repay borrow balance in full and withdraw collateral","same day",15,1],
  cdp:["ETH, LST or BTC wrapper","deposit {C} into a {N} vault and mint up to {B} stablecoin (>200% CR)","stake minted stablecoin in savings and top up collateral if ratio slips","Check {N} minimum collateral ratio and redemption queue; stay well above floor","repay minted debt and withdraw collateral","same day",20,1],
  exchange:["correlated pair (USDC/USDT or native/LST)","split {C} 50/50 in {N}'s deepest correlated pool and run 3 × {S} swaps","run one {S} swap and re-center LP range if price drifts out of bounds","Verify {N} pool depth and fee tier; use correlated pairs to limit IL","remove LP position and collect accrued swap fees","same day",25,1],
  otc:["USDC","complete {N} onboarding and post {C} in maker limit orders on its deepest book","refresh two {S} maker fills or rotate liquidity across active OTC books","Confirm {N} KYC/region eligibility, custody terms, and withdrawal limits first","cancel open orders and withdraw settled USDC","same day",20,0],
  perpetuals:["USDC margin","deposit {C} margin on {N} and run 1–2x delta-neutral trades (~{S} clip)","generate steady weekly volume (~{S}–{B}) at 1–2x; points reward consistency","Check {N} taker fees, funding, and oracle spread; never exceed 2x leverage","close open positions and withdraw USDC margin","same day",40,0],
  prediction:["USDC","post paired YES/NO maker limit orders (~{S}/side) in liquid {N} markets","rotate {S} across 2–3 high-volume markets resolving within 30 days","Audit {N} resolution criteria and oracle dispute rules; avoid thin unhedged books","close or redeem resolved shares back to USDC","same day",20,0],
  rwa:["USDC","complete {N}'s KYC onboarding and subscribe {C} to its tokenized yield fund","verify NAV accrual and confirm points/reward tracking eligibility","Confirm {N} KYC/non-US eligibility, issuer attestation, and business-day settlement","submit fund redemption request back to USDC","1–3 business days",15,1],
  basis:["USDC or USDT","mint {C} of {N}'s yield-bearing stablecoin and stake it for points","check perp funding-rate yield; negative funding compresses payouts","Inspect {N} custodian proof-of-reserves and unstake cooldown; depegs hit stakers first","initiate unstake cooldown (up to 7 days) and redeem to USDC","up to 7 days",20,1],
  staking:["native token or ETH","stake {C} through {N} and hold the liquid receipt token in wallet","review validator uptime and claim streamed staking incentives","Check {N} validator slashing history, decentralization, and receipt peg first","enter unstaking queue or swap receipt token","1–14 days",15,1],
  bitcoin:["BTC","deposit {C} in BTC into {N} and hold the minted receipt token","verify BTC peg health and claim accrued protocol rewards","Audit {N} bridge/custodian security and native BTC redemption queue first","burn receipt token to redeem native BTC","1–3 days",25,1],
  chain:["ETH or USDC","bridge {C} via canonical bridge into {N} and run 3 native actions (swap, lend, LP)","execute one {S} transaction in a distinct native app on {N}","Verify {N} canonical bridge exit delay (up to 7d) and native gas availability","unwind native positions and bridge back out","up to 7 days",25,0],
  insurance:["USDC or ETH","underwrite {C} in {N}'s highest-capacity pool with clean claims history","monitor active cover utilization, pending claims, and underwriting yield","Review {N} covered-protocol risk exposure and claim-pause rules before underwriting","submit withdrawal notice and redeem after cooldown","3–7 days",15,1],
  payments:["USDC or BTC","open a funded channel/account ({C}) on {N} and run 3 distinct {S} transfers","route one {S} payment to sustain active-account history","Confirm {N} custody limits, channel liquidity, and regional compliance rules","settle open channels back to self-custody wallet","same day",15,0],
  cedefi:["USDC or USDT","complete {N}'s onboarding and allocate {C} into its primary yield sleeve","verify proof-of-reserves reporting and claim accrued rewards","Audit {N} custodian solvency disclosures and withdrawal SLA; cap sizing strictly","submit withdrawal back to self-custody wallet","1–2 days",15,1],
  indexes:["USDC or ETH","mint or buy {C} of {N}'s flagship index basket and stake in its gauge","check basket rebalance weights and claim gauge incentives","Review {N} constituent weights and mint/redeem slippage; carries full market beta","unstake and redeem index shares to underlying/USDC","same day",25,1],
  governance:["USDC or partner gov token","lock or delegate {C} on {N} and cast an epoch gauge vote","vote in the weekly incentive epoch and claim bribe distributions","Confirm {N} vote-escrow lock duration and exit terms; locks cannot exit early","claim final epoch rewards and withdraw principal at lock expiry","at lock expiry",20,1],
  generic:["USDC","deposit {C} into {N}'s primary active pool or product","make one on-chain interaction (deposit, claim, or governance)","Verify {N} contract audits, admin timelocks, and withdrawal path first","withdraw principal and claim pending rewards","same day",15,1],
};
const profileFor=(c)=>PROFILES[CAT_FAM[c]||"generic"], getGasUsd=(c)=>GAS_USD[c]??0.15;
const getPlanCapital=(t)=>(t>=5e8?5000:t>=1e8?2500:t>=3e7?1000:500), getHoldWeeks=(d)=>(d!=null&&d<180?6:4), r2=(x)=>Math.round(x*100)/100;
const fmtUsd=(x)=>(!Number.isFinite(x)||x<0?"$0.00":x<100?"$"+x.toFixed(2):"$"+Math.round(x).toLocaleString("en-US"));
const fmtShortUsd=(x)=>(!Number.isFinite(x)||x<0?"$0.00":x>=1e9?"$"+(x/1e9).toFixed(2)+"B":x>=1e6?"$"+(x/1e6).toFixed(1)+"M":fmtUsd(x));

function pickChains(chains){
  const ls=(chains||[]).filter(Boolean).slice(0,3);
  if(!ls.length) return {firstChain:"Ethereum",primary:"Ethereum",secondary:null};
  const firstChain=ls[0], fg=getGasUsd(firstChain);
  let primary=firstChain, pg=fg, secondary=null, sg=Infinity;
  for(let i=1;i<ls.length;i++){const g=getGasUsd(ls[i]);if(g<=fg/3&&g<pg){primary=ls[i];pg=g;}}
  for(const c of ls) if(c!==primary&&getGasUsd(c)<sg){secondary=c;sg=getGasUsd(c);}
  return {firstChain,primary,secondary};
}

function evaluateFarmEconomics(inp,capOv){
  const pr=profileFor(inp.category), fb=pr[6], {firstChain,primary,secondary:rS}=pickChains(inp.chains);
  const cap=capOv??getPlanCapital(inp.tvl_usd), sec=rS&&(getGasUsd(rS)<1||cap>=2500)?rS:null;
  const hw=getHoldWeeks(inp.ageDays), ec=inp.change_7d!==null&&inp.change_7d<-10?4:2, pc=3+ec+hw, sc=sec?3:0;
  const gas=r2(getGasUsd(primary)*pc+(sec?getGasUsd(sec)*sc:0)), bf=sec?(primary==="Ethereum"||sec==="Ethereum"?4:1):0;
  const fr=r2(bf+(cap*fb)/1e4), cc=r2(gas+fr), opp=r2(cap*0.04*(hw/52));
  const cR=inp.tvl_usd>0?(inp.implied_value_usd/inp.tvl_usd)*0.05:0, eR=cR*Math.max(0.05,Math.min(1,inp.rem_launch_odds));
  const cG=r2(cap*cR), eG=r2(cap*eR), cN=r2(cG-cc), eN=r2(eG-cc), apr=cap>0?Math.round((eN/cap)*(52/hw)*1000)/10:0;
  const fx=gas+bf, dr=fb/1e4, beC=cR>dr?Math.round(fx/(cR-dr)):0, beE=eR>dr?Math.round(fx/(eR-dr)):0;
  const v=eN>=3&&eG>=cc*1.4?"FARM":cN>0?"THIN":"SKIP";
  return {firstChain,primaryChain:primary,secondaryChain:sec,capitalUsd:cap,holdWeeks:hw,totalCalls:pc+sc,gasUsd:gas,frictionUsd:fr,cashCostUsd:cc,oppCostRefUsd:opp,condGrossUsd:cG,expGrossUsd:eG,condNetUsd:cN,expNetUsd:eN,expAprPct:apr,breakEvenCondUsd:beC,breakEvenExpUsd:beE,verdict:v};
}

function buildFarmPlan(inp,capOv){
  const pr=profileFor(inp.category), e=evaluateFarmEconomics(inp,capOv), pG=getGasUsd(e.primaryChain), sG=e.secondaryChain?getGasUsd(e.secondaryChain):0;
  const isM=inp.change_7d!==null&&inp.change_7d>5, isS=inp.change_7d!==null&&inp.change_7d<-10, eC=isS?4:2, chN=inp.chainCount??(inp.chains?inp.chains.length:1), st=[];
  const capT=fmtUsd(e.capitalUsd), slT=fmtUsd(Math.max(50,Math.round((e.capitalUsd*0.1)/25)*25)), brT=fmtUsd(Math.max(100,Math.round((e.capitalUsd*0.3)/50)*50));
  const fill=(t)=>t.replace(/\{N\}/g,inp.name).replace(/\{C\}/g,capT).replace(/\{S\}/g,slT).replace(/\{B\}/g,brT);
  st.push({title:"Pre-entry check",body:`${fill(pr[3])}.`,cost:"$0",time:"10 min"});
  const rn=e.primaryChain!==e.firstChain?` (${e.primaryChain} saves gas vs ${e.firstChain} at ${fmtUsd(getGasUsd(e.firstChain))}/call.)`:"";
  st.push({title:"Fund",body:`Send ${capT} in ${pr[0]} to a dedicated wallet on ${e.primaryChain}, plus ${fmtUsd(e.gasUsd*1.5)} in native gas for ${e.totalCalls} calls.${rn}`,cost:`${fmtUsd(pG)} transfer`,time:"10 min"});
  const ea=fill(pr[1]), tn=isM?` Enter within 48 hours: TVL rose +${inp.change_7d.toFixed(1)}% in 7d, diluting later entrants.`:isS?` Stage in 3 × ${fmtUsd(Math.round(e.capitalUsd/3))} tranches over 7 days: TVL fell ${Math.abs(inp.change_7d).toFixed(1)}% in 7d, so confirm outflows stabilize.`:"";
  st.push({title:"Enter",body:`${ea[0].toUpperCase()+ea.slice(1)} on ${e.primaryChain}.${tn}`,cost:`${fmtUsd(pG*eC)} gas + ${fmtUsd(r2((e.capitalUsd*pr[6])/1e4))} (${pr[6]} bps)`,time:isS?"7 days":"15 min"});
  if(e.secondaryChain) st.push({title:"Second chain",body:`Bridge ${fmtUsd(Math.round(e.capitalUsd*0.25))} to ${e.secondaryChain} and repeat the core action; ${inp.name} spans ${chN} chains and multi-chain activity often qualifies separately.`,cost:`${fmtUsd(sG*3)} gas + ~${fmtUsd(e.primaryChain==="Ethereum"||e.secondaryChain==="Ethereum"?4:1)} bridge`,time:"20 min"});
  const ten=inp.ageDays==null?"Listing date is unreported, so use a standard 4-week snapshot window.":inp.ageDays<180?`Only ${Math.round(inp.ageDays)}d tracked with no token; hold 6 weeks to anchor early-cohort multipliers.`:inp.ageDays>=1095?`Long holdout (${Math.round(inp.ageDays)}d tracked); hold 4 weeks only if organic yield covers cash cost.`:`${Math.round(inp.ageDays)}d tracked with no token; hold 4 weeks across at least one full snapshot epoch.`;
  st.push({title:"Hold",body:`Keep capital deployed for ${e.holdWeeks} weeks without churning (time-weighted points). ${ten}`,cost:`$0 cash (ref ${fmtUsd(e.oppCostRefUsd)} ${pr[7]?"@ 4%, offset by base yield":"idle @ 4% APR"})`,time:`${e.holdWeeks} weeks`});
  st.push({title:"Weekly touch",body:`Once per week, ${fill(pr[2])}.`,cost:`${fmtUsd(pG*e.holdWeeks)} (${e.holdWeeks} calls)`,time:"5 min/wk"});
  st.push({title:"Exit & claim",body:`To unwind, ${fill(pr[4])}, and claim any post-TGE token rewards.`,cost:`${fmtUsd(pG*2)} (2 calls)`,time:pr[5]});
  const fC=(n)=>"$"+Math.round(n).toLocaleString("en-US");
  const be=e.verdict==="FARM"?(e.breakEvenExpUsd>0?`min cap ${fC(e.breakEvenExpUsd)}`:`cond. min cap ${fC(e.breakEvenCondUsd)}`):e.breakEvenExpUsd>0?`needs ≥${fC(e.breakEvenExpUsd)} cap to clear expected cost`:e.breakEvenCondUsd>0?`cond. min cap ${fC(e.breakEvenCondUsd)}; rely on organic yield`:"fees exceed pro-rata yield; skip unless base yield pays";
  const aHrs=((30+(isS?30:15)+(e.secondaryChain?20:0)+e.holdWeeks*5)/60).toFixed(1), tWks=e.holdWeeks+(isS?1:0)+(pr[5].includes("7")||pr[5].includes("14")?1:0);
  st.push({title:`Verdict: ${e.verdict}`,body:`At ${capT}, cash cost is ${fmtUsd(e.cashCostUsd)} (${fmtUsd(e.gasUsd)} gas + ${fmtUsd(e.frictionUsd)} fees). 5% pro-rata of ${fmtShortUsd(inp.implied_value_usd)} pays ${fmtUsd(e.condGrossUsd)} if launched (${fmtUsd(e.expGrossUsd)} at ${Math.round(inp.rem_launch_odds*100)}% odds; net ${e.expNetUsd>=0?"+":"-"}${fmtUsd(Math.abs(e.expNetUsd))} / ${e.expAprPct>=0?"+":""}${e.expAprPct.toFixed(1)}% exp APR; ${be}). Illustrative.`,cost:`${fmtUsd(e.cashCostUsd)} cash`,time:`${tWks} wks (~${aHrs}h active)`});
  return st;
}

function farmSteps(inp,cap){return buildFarmPlan(inp,cap).map((s)=>{const t=`${s.title}: ${s.body} Cost: ${s.cost}. Time: ${s.time}.`;return t.length>595?t.slice(0,592)+"...":t;});}
