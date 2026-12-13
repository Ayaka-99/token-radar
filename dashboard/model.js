// Dual live-refit valuation & peer-odds engine (exact parity with lib/model.ts).
// Re-fits BOTH 92-comp L1-IRLS valuation AND 436-peer logistic survival odds live in-browser.
const FAMILIES=["Credit & CDP","Infra & Bridge","Other DeFi","RWA & Basis","Staking & Restaking","Trading & Markets","Vault & Curator"];
const SECTOR_FAMILY_MAP={};
[["Vault & Curator","Risk Curators,Onchain Capital Allocator,Yield,Yield Aggregator,Farm,Liquidity Manager,Leveraged Farming"],["Credit & CDP","Lending,Collateral Markets,Uncollateralized Lending,CDP,CDP Manager,Collateral Management"],["Trading & Markets","Dexs,OTC Marketplace,Derivatives,Prediction Market,Options,Interest Rate Derivatives"],["RWA & Basis","RWA,Basis Trading,Stablecoin Wrapper,Dual-Token Stablecoin"],["Staking & Restaking","Restaking,Staking Pool,Anchor BTC,Decentralized BTC"],["Infra & Bridge","Cross Chain Bridge,Chain"]].forEach(([f,s])=>s.split(",").forEach((c)=>{SECTOR_FAMILY_MAP[c]=f;}));
const FAM_IDX=Object.fromEntries(FAMILIES.map((f,i)=>[f,i]));
const familyOf=(c)=>SECTOR_FAMILY_MAP[c]||"Other DeFi",clampNum=(v,lo,hi)=>Math.min(hi,Math.max(lo,v)),r6=(x)=>Math.round(x*1e6)/1e6;
const gRound=(g)=>(g!==null?Math.round(g*100)/100:null),gClamped=(g)=>clampNum(g,-40,60)/100,sigm=(z)=>1/(1+Math.exp(-clampNum(z,-20,20)));
const medianArr=(a)=>{if(!a.length)return 0;const s=a.slice().sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};
const quantileArr=(a,q)=>{if(!a.length)return 0;const s=a.slice().sort((x,y)=>x-y),i=clampNum(q,0,1)*(s.length-1),lo=Math.floor(i);return s[lo]+(s[Math.ceil(i)]-s[lo])*(i-lo);};
const dot=(a,b)=>{let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s;};

function solveLinear(A,b){
  const n=b.length,M=A.map((r,i)=>r.concat([b[i]]));
  for(let c=0;c<n;c++){
    let p=c,best=Math.abs(M[c][c]);
    for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>best){best=Math.abs(M[r][c]);p=r;}
    if(p!==c){const t=M[c];M[c]=M[p];M[p]=t;}
    const d=M[c][c];if(Math.abs(d)<1e-12)continue;
    for(let j=c;j<=n;j++)M[c][j]/=d;
    for(let r=0;r<n;r++)if(r!==c&&M[r][c]){const f=M[r][c];for(let j=c;j<=n;j++)M[r][j]-=f*M[c][j];}
  }
  return M.map((r)=>r[n]);
}

function solveNormal(X,d,w,rv,lams,pb){
  const H=Array.from({length:d},()=>new Array(d).fill(0)),rhs=new Array(d).fill(0);
  for(let i=0;i<X.length;i++){const xi=X[i],wi=w[i],ri=rv[i];for(let a=0;a<d;a++)if(xi[a]){rhs[a]+=xi[a]*ri;const wxa=wi*xi[a];for(let b=0;b<d;b++)if(xi[b])H[a][b]+=wxa*xi[b];}}
  for(let a=0;a<d;a++){H[a][a]+=lams[a];if(pb)rhs[a]-=lams[a]*pb[a];}
  return solveLinear(H,rhs);
}

function refStats(items){
  const tv=[],ag=[],gs=[],ch=[];
  for(const p of items){tv.push(Math.log(Math.max(1,Math.round(p.tvl_usd))));if(p.ageDays!==null)ag.push(Math.log1p(p.ageDays));if(p.change_7d!==null)gs.push(gClamped(gRound(p.change_7d)));ch.push(Math.log(Math.max(1,p.chainCount)));}
  return {refTvl:r6(medianArr(tv)),refAge:r6(ag.length?medianArr(ag):Math.log1p(365)),refG:r6(gs.length?medianArr(gs):0),refCh:r6(medianArr(ch))};
}

function fitValuationModel(comps){
  const n=comps.length,d=5+FAMILIES.length,{refTvl,refAge,refG,refCh}=refStats(comps);
  const X=comps.map((p)=>{const tvl=Math.round(p.tvl_usd),gR=gRound(p.change_7d),r=new Array(d).fill(0);r[0]=1;r[1]=Math.log(tvl)-refTvl;r[2]=gR!==null?gClamped(gR)-refG:0;r[3]=p.ageDays!==null?Math.log1p(p.ageDays)-refAge:0;r[4]=Math.log(Math.max(1,p.chainCount))-refCh;r[5+(FAM_IDX[familyOf(p.category)]??FAM_IDX["Other DeFi"])]=1;return r;});
  const y=comps.map((p)=>Math.log(Math.round(p.mcap_usd)/Math.round(p.tvl_usd))),lams=[0,0.5,50,50,50].concat(FAMILIES.map(()=>2.5));
  let w=new Array(n).fill(1),beta=new Array(d).fill(0);
  for(let it=0;it<18;it++){beta=solveNormal(X,d,w,y.map((yi,i)=>w[i]*yi),lams);for(let i=0;i<n;i++)w[i]=1/Math.max(0.15,Math.abs(y[i]-dot(beta,X[i])));}
  const fam_eff={},byCat={},cat_eff={};FAMILIES.forEach((f,k)=>{fam_eff[f]=r6(beta[5+k]);});
  for(let i=0;i<n;i++){const c=comps[i].category||"Uncategorized";(byCat[c]||(byCat[c]=[])).push([y[i]-dot(beta,X[i]),w[i]]);}
  for(const c of Object.keys(byCat).sort()){let sw=0,sr=0;for(const[r,wt]of byCat[c]){sw+=wt;sr+=r*wt;}cat_eff[c]=r6(sr/(sw+10));}
  return {n_priced:n,b0:r6(beta[0]),b_tvl:r6(beta[1]),b_g:r6(beta[2]),b_age:r6(beta[3]),b_ch:r6(beta[4]),ref_log_tvl:refTvl,ref_g:refG,ref_log_age:refAge,ref_log_ch:refCh,fam_eff,cat_eff,lo_mult_log:r6(Math.max(-4.2,quantileArr(y,0.05))),hi_mult_log:r6(Math.min(1.5,quantileArr(y,0.95)))};
}

function impliedOf(row,M){
  const tvl=Math.round(row.t),gR=gRound(row.g),lB=M.b0,lF=M.fam_eff[familyOf(row.c)]||0,lC=M.cat_eff[row.c]||0;
  const lS=M.b_tvl*(Math.log(Math.max(1,tvl))-M.ref_log_tvl),lG=M.b_g*(gR!==null?gClamped(gR)-M.ref_g:0);
  const lA=M.b_age*(row.d!==null?Math.log1p(row.d)-M.ref_log_age:0),lH=M.b_ch*(Math.log(Math.max(1,row.k))-M.ref_log_ch);
  const rawLm=lB+lF+lC+lS+lG+lA+lH,lm=clampNum(rawLm,M.lo_mult_log,M.hi_mult_log),value=clampNum(Math.round(tvl*Math.exp(lm)),1e6,1e14);
  return {value,lo:clampNum(Math.round(tvl*Math.exp(lm+M.q25_res)),25e4,value),hi:clampNum(Math.round(tvl*Math.exp(lm+M.q75_res)),value,1e14),logMult:lm,rawLogMult:rawLm,clamped:Math.abs(lm-rawLm)>1e-6,parts:{base:Math.exp(lB),fam:Math.exp(lF),cat:Math.exp(lC),scale:Math.exp(lS),growth:Math.exp(lG),age:Math.exp(lA),chains:Math.exp(lH)}};
}

function fitTokenOddsModel(peers){
  const sorted=peers.slice().sort((a,b)=>a.slug.localeCompare(b.slug)),n=sorted.length,d=7+FAMILIES.length,{refTvl,refAge,refG}=refStats(sorted);
  const X=sorted.map((p)=>{const tvl=Math.max(1,Math.round(p.tvl_usd)),la=p.ageDays!==null?Math.log1p(p.ageDays)-refAge:0,gR=gRound(p.change_7d),r=new Array(d).fill(0);r[0]=1;r[1]=Math.log(tvl)-refTvl;r[2]=p.ageDays!==null?la:0;r[3]=p.ageDays!==null?Math.max(0,la):0;r[4]=p.ageDays===null?1:0;r[5]=Math.log(Math.max(1,p.chainCount));r[6]=gR!==null?Math.tanh((gClamped(gR)-refG)/0.1):0;r[7+(FAM_IDX[familyOf(p.category)]??FAM_IDX["Other DeFi"])]=1;return r;});
  const y=sorted.map((p)=>(p.tok?1:0)),lams=[0,2,2,2,2,10,2].concat(FAMILIES.map(()=>6)),beta=new Array(d).fill(0);
  for(let it=0;it<12;it++){const pr=X.map((xi)=>sigm(dot(beta,xi))),st=solveNormal(X,d,pr.map((p)=>Math.max(1e-6,p*(1-p))),pr.map((p,i)=>y[i]-p),lams,beta);for(let j=0;j<d;j++)beta[j]+=st[j];}
  const cats=sorted.map((p)=>p.category||"Uncategorized"),uCats=[...new Set(cats)].sort(),catLogit={};for(const c of uCats)catLogit[c]=0;
  for(let step=0;step<3;step++){const cg={},ch={};for(let i=0;i<n;i++){const c=cats[i],pr=sigm(catLogit[c]+dot(beta,X[i]));cg[c]=(cg[c]||0)+(y[i]-pr);ch[c]=(ch[c]||0)+pr*(1-pr);}for(const c of uCats)catLogit[c]=clampNum(catLogit[c]+(cg[c]-1.5*catLogit[c])/(ch[c]+1.5),-2.5,2.5);}
  const fam_eff={},cat_eff={};FAMILIES.forEach((f,k)=>{fam_eff[f]=r6(beta[7+k]);});for(const c of uCats)cat_eff[c]=r6(catLogit[c]);
  return {n,b0:r6(beta[0]),b_tvl:r6(beta[1]),b_age:r6(beta[2]),b_age_hi:r6(beta[3]),b_age_miss:r6(beta[4]),b_ch:r6(beta[5]),b_g:r6(beta[6]),ref_log_tvl:refTvl,ref_log_age:refAge,ref_g:refG,fam_eff,cat_eff};
}

function predictOddsOf(row,O){
  const tvl=Math.max(1,Math.round(row.t)),gR=gRound(row.g),gT=gR!==null?Math.tanh((gClamped(gR)-O.ref_g)/0.1):0,ce=O.cat_eff||(window.BOARD_ROWS&&window.BOARD_ROWS.oc)||{};
  const probAt=(ad)=>{const la=ad!==null?Math.log1p(ad)-O.ref_log_age:0;return sigm(clampNum(O.b0+O.b_tvl*(Math.log(tvl)-O.ref_log_tvl)+(ad!==null?O.b_age*la+O.b_age_hi*Math.max(0,la):O.b_age_miss)+O.b_ch*Math.log(Math.max(1,row.k))+O.b_g*gT+(O.fam_eff[familyOf(row.c)]||0)+(ce[row.c]||0),-12,12));};
  const peer=probAt(row.d),mat=Math.max(peer,probAt(row.d!==null?Math.max(row.d,1460):1460));
  return {peer:Math.round(peer*100),rem:Math.round((row.d!==null?clampNum((mat-peer)/Math.max(0.08,1-peer),0.05,0.85):clampNum(peer*0.4,0.08,0.5))*100)};
}

function maxCoefDiff(a,b,keys,bCat){let d=0;for(const k of keys)d=Math.max(d,Math.abs(a[k]-b[k]));for(const f of FAMILIES)d=Math.max(d,Math.abs((a.fam_eff[f]||0)-(b.fam_eff[f]||0)));for(const c of Object.keys(bCat||b.cat_eff||{}))d=Math.max(d,Math.abs((a.cat_eff[c]||0)-(bCat||b.cat_eff)[c]));return d;}
function verifyLiveFit(modelComps,M){if(!modelComps.length)return{ok:false,maxDiff:1,n:0};const rf=fitValuationModel(modelComps),maxDiff=maxCoefDiff(rf,M,["b0","b_tvl","b_g","b_age","b_ch","lo_mult_log","hi_mult_log"]);return{ok:maxDiff<1e-5,maxDiff,n:rf.n_priced,refit:rf};}
function verifyLiveOdds(eligPeers,rows,O){if(!eligPeers.length)return{ok:false,maxDiff:1,n:0,rowDrift:rows.length};const rf=fitTokenOddsModel(eligPeers),maxDiff=maxCoefDiff(rf,O,["b0","b_tvl","b_age","b_age_hi","b_age_miss","b_ch","b_g"],window.BOARD_ROWS&&window.BOARD_ROWS.oc);let rowDrift=0;for(const r of rows){const od=predictOddsOf(r,rf);if(od.peer!==r.peer||od.rem!==r.rem)rowDrift++;}return{ok:maxDiff<1e-5&&rowDrift===0,maxDiff,n:rf.n,rowDrift,refit:rf};}
