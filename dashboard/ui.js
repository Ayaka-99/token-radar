// Token Radar UI: dual live refit (92-comp L1-IRLS + 436-peer survival odds),
// capital simulator, SVG calibration/survival charts, and 758-protocol audit.
(function(){
  const S=window.SUMMARY,R=window.BOARD_ROWS;
  if(!S||!R||!Array.isArray(R.rows))return;
  const cats=R.cats||[],chs=R.chs||[],rsns=R.rsns||[],secs=R.secs||[],M=S.m,U=S.u,V=S.val,O=S.o;
  const trading=(R.trading||[]).map((t)=>({slug:t[0],name:t[1],symbol:t[2],category:cats[t[3]]||"Other",tvl_usd:t[4],mcap_usd:t[5],loo_pred_usd:t[6],change_7d:t[7],ageDays:t[8],chainCount:t[9],status:t[10]}));
  const exclPre=(R.excl||[]).map((e)=>({slug:e[0],name:e[1],category:cats[e[2]]||"Other",tvl_usd:e[3],reason:rsns[e[4]]||"Excluded"}));
  const rows=R.rows.map((t)=>{const r={r:t[0],s:t[1],n:t[2],c:cats[t[3]]||"Other",w:t[4],t:t[5],g:t[6],d:t[7],h:(t[8]||[]).map((i)=>chs[i]),k:t[9],v:t[10],peer:t[11],rem:t[12],sd:t[13]||0,sib:t[14]||null},imp=impliedOf(r,M);r.rawV=r.v+r.sd;r.impV=imp.value;r.lo=Math.min(imp.lo,r.v);r.hi=Math.max(imp.hi,r.v);return r;});
  const modelComps=trading.filter((c)=>c.status===3),liveFit=verifyLiveFit(modelComps,M);
  const eligPeers=rows.map((r)=>({slug:r.s,category:r.c,tvl_usd:r.t,change_7d:r.g,ageDays:r.d,chainCount:r.k,tok:0})).concat(trading.filter((c)=>c.status>=2).map((c)=>({slug:c.slug,category:c.category,tvl_usd:c.tvl_usd,change_7d:c.change_7d,ageDays:c.ageDays,chainCount:c.chainCount,tok:1})));
  const liveOdds=verifyLiveOdds(eligPeers,rows,O);

  const st={tier:"all",ver:"",sec:"",ch:"",q:"",cap:null,sk:"r",sd:"asc",sel:null,capOv:null,cs:"3",cq:""};
  const $=(i)=>document.getElementById(i),$$=(s,p=document)=>p.querySelectorAll(s),on=(e,v,f)=>e.addEventListener(v,f);
  const esc=(s)=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const fFull=(n)=>"$"+Math.round(n).toLocaleString("en-US"),fChg=(g)=>(g==null||isNaN(g)?"n/a":(g>0?"+":"")+Number(g).toFixed(1)+"%");
  const fSgn=(n)=>(n>=0?"+":"−")+fmtUsd(Math.abs(n)),fT=(x,s)=>(x>=0?"+ ":"− ")+(Math.abs(x)<0.01?Math.abs(x).toFixed(3):Math.abs(x).toFixed(2))+s,fPct=(x)=>Math.round(x*100)+"%";
  const vLbl=(c)=>["SKIP","THIN","FARM"][c],vCls=(c)=>["p-sk","p-th","p-fm"][c];
  const tl=(cl,k,v,vc)=>`<div class="${cl}"><span>${k}</span><b${vc?` class="${vc}"`:""}>${v}</b></div>`;
  const td=(v,c)=>`<td${c?` class="${c}"`:""}>${v}</td>`,tn=(v,c)=>td(v,c?"num "+c:"num"),tx=(i,v)=>{$(i).textContent=v;};
  const hasQ=(q,...xs)=>!q||xs.some((x)=>String(x||"").toLowerCase().includes(q)),pill=(cl,t)=>`<span class="p ${cl}">${t}</span>`;
  const bar=(v,w,o)=>`<div class="${o?"oc":"mc"}"><span>${v}</span><span class="btk${o?" otk":""}"><span class="bf${o?" of":""}" style="width:${w}%"></span></span></div>`;
  const ths=(cols)=>cols.map((c)=>Array.isArray(c)?`<th class="${c[1]}">${c[0]}</th>`:`<th>${c}</th>`).join("");
  const sRow=(l,v)=>`<span>${l} <strong>${v}</strong></span>`;
  const trH=(c)=>c.map((x)=>Array.isArray(x)?tn(x[0],x[1]):td(x)).join("");
  const farmInOf=(r)=>({slug:r.s,name:r.n,category:r.c,chains:r.h,chainCount:r.k,tvl_usd:r.t,change_7d:r.g,ageDays:r.d,implied_value_usd:r.v,rem_launch_odds:r.rem/100});

  function refreshRowEconomics(){
    const vc={FARM:0,THIN:0,SKIP:0};
    for(const r of rows){const e=evaluateFarmEconomics(farmInOf(r),st.cap);r.vc=e.verdict==="FARM"?2:e.verdict==="THIN"?1:0;r.net=e.expNetUsd;r.apr=e.expAprPct;r.cost=e.cashCostUsd;r.wks=e.holdWeeks;vc[e.verdict]++;}
    tx("k-fm",`${vc.FARM} FARM`);tx("k-fms",`${vc.THIN} thin · ${vc.SKIP} skip${st.cap?` at ${fmtUsd(st.cap)}`:" at plan size"}`);
  }

  function verifyBoardIntegrity(){
    let drift=0,wl=0,mono=true;
    for(let i=0;i<rows.length;i++){if(rows[i].w===1)wl++;if(i>0&&rows[i].v>=rows[i-1].v)mono=false;if(rows[i].impV!==rows[i].rawV)drift++;}
    return {drift,wl,mono,acc:U.watchlist_covered+U.discovery_total+U.excluded_total+U.trading_total};
  }

  function renderHeader(){
    const chk=verifyBoardIntegrity(),fm=Math.round(S.floor/1e6);
    $("bh").innerHTML=[["r","Rank","rk "],["n","Protocol",""],["c","Sector",""],["k","Chains",""],["t","TVL","num "],["g","7d","num "],["d","Age","num "],["m","Multiple","num "],["v","Implied Value","num "],["o","4y Odds","num "],["e","Farm Verdict","num "]].map(([k,l,c])=>`<th class="${c}srt" data-s="${k}">${l}<span class="sa"></span></th>`).join("");
    [["sp",`DefiLlama ${S.as_of} · $${fm}M floor`],["k-wl",`${U.watchlist_covered} / ${U.watchlist_total}`],["k-wls",`100% of $${fm}M+ watchlist`],["k-rk",rows.length],["k-rks",`${U.watchlist_covered} watchlist + ${U.discovery_total} discovery`],["k-un",`${chk.acc} / ${U.total}`],["k-uns",`${U.trading_total} trading · ${U.excluded_total} excluded`],["k-cv",`${V.lm.mx.toFixed(2)}× / ${V.wm.mx.toFixed(2)}×`],["k-cvs",`vs ${V.lf.toFixed(2)}× / ${V.wf.toFixed(2)}× flat 0.25×`],["tcb",rows.length],["tcc",U.trading_total],["ah",`Joint Feature Contribution (n=${V.lm.n} LOO + n=${O.n} Odds 10f)`]].forEach(([i,v])=>tx(i,String(v)));
    $("ichk").innerHTML=[[chk.wl===U.watchlist_total,`Watchlist ${chk.wl}/${U.watchlist_total} (100%)`],[chk.acc===U.total,`Universe ${chk.acc}/${U.total}`],[liveFit.ok,`Val L1-IRLS (${liveFit.n}): ${liveFit.maxDiff.toFixed(6)} drift`],[liveOdds.ok,`Odds Logistic (${liveOdds.n}): ${liveOdds.maxDiff.toFixed(6)} drift`],[chk.drift+liveOdds.rowDrift===0,`${chk.drift+liveOdds.rowDrift}/${rows.length} row drift`],[chk.mono,`Ranked 1..${rows.length}`],[1,`Odds AUC ${O.auc.toFixed(3)} (+${fPct(O.skill)} Brier)`]].map(([ok,t])=>`<span class="chk${ok?"":" fail"}">${ok?"✓":"✗"} ${esc(t)}</span>`).join('<span class="csep">·</span>');
    $("mlin").innerHTML=`<span class="eq">log(mcap/TVL) = ${M.b0.toFixed(2)} ${fT(M.b_tvl,"·ln(TVL)")} + fam + cat ${fT(M.b_ch,"·ln(ch)")} ${fT(M.b_age,"·ln(age)")} ${fT(M.b_g,"·g7d")}</span><span>Uniform λ=50 aux prior on ${M.n_priced} clean DeFi comps (LOO ${V.lm.mx.toFixed(2)}×, WF ${V.wm.mx.toFixed(2)}×; 0 hardcoded names).</span>`;
  }

  function populateFilters(){
    const sc={},cc={};for(const r of rows){sc[r.c]=(sc[r.c]||0)+1;for(const ch of r.h)cc[ch]=(cc[ch]||0)+1;}
    const opts=(m)=>Object.keys(m).sort((a,b)=>m[b]-m[a]||a.localeCompare(b)).map((c)=>`<option value="${esc(c)}">${esc(c)} (${m[c]})</option>`).join("");
    $("fs").innerHTML=`<option value="">All sectors (${Object.keys(sc).length})</option>`+opts(sc);
    $("fc").innerHTML=`<option value="">All chains</option>`+opts(cc);
  }

  const sortVal=(r,k)=>(k==="m"?(r.t?r.v/r.t:null):k==="o"?r.rem:k==="e"?r.net:r[k]);

  function filteredRows(){
    const q=st.q.trim().toLowerCase(),dir=st.sd==="asc"?1:-1,txt=st.sk==="n"||st.sk==="c";
    return rows.filter((r)=>!((st.tier==="watchlist"&&!r.w)||(st.tier==="discovery"&&r.w)||(st.ver!==""&&String(r.vc)!==st.ver)||(st.sec&&r.c!==st.sec)||(st.ch&&r.h.indexOf(st.ch)<0))&&hasQ(q,r.n,r.s,r.c,r.h.join(" "))).sort((a,b)=>{
      const va=sortVal(a,st.sk),vb=sortVal(b,st.sk);if(txt)return String(va).localeCompare(String(vb))*dir||a.r-b.r;
      const an=va==null||isNaN(va),bn=vb==null||isNaN(vb);return an&&bn?a.r-b.r:an?1:bn?-1:va<vb?-dir:va>vb?dir:a.r-b.r;
    });
  }

  function renderSliceSummary(list,act){
    const el=$("sbar");if(!act||!list.length){el.hidden=true;return;}
    let tvl=0,wl=0,net=0,cost=0,odds=0;const imps=[];
    for(const r of list){tvl+=r.t;imps.push(r.v);net+=r.net;cost+=r.cost;odds+=r.rem;if(r.w)wl++;}
    const avg=net/list.length;
    el.innerHTML=`<span class="stag">Active slice</span><span><strong>${list.length}</strong> (${wl} WL · ${list.length-wl} disc.)</span>${sRow("TVL",fmtShortUsd(tvl))}${sRow("Med. Implied",fmtShortUsd(medianArr(imps)))}${sRow("Avg 4y Odds",Math.round(odds/list.length)+"%")}${sRow("Avg Cost",fmtUsd(cost/list.length))}<span>Avg Net EV <strong class="${avg>=0?"pos":"neg"}">${fSgn(avg)}</strong></span>`;
    el.hidden=false;
  }

  function renderBoard(){
    const list=filteredRows(),act=Boolean(st.tier!=="all"||st.ver!==""||st.sec||st.ch||st.q.trim()||st.cap);
    tx("fst",list.length===rows.length?`All ${rows.length} shown`:`${list.length} of ${rows.length} shown`);
    $("be").hidden=list.length>0;$("fcl").hidden=!act;renderSliceSummary(list,act);
    let minM=0.015,maxM=0.8;for(const r of rows){const m=r.v/Math.max(1,r.t);if(m<minM)minM=m;if(m>maxM)maxM=m;}
    const lMin=Math.log10(Math.max(minM,0.005)),lRng=Math.max(0.2,Math.log10(maxM)-lMin);
    $("bb").innerHTML=list.map((r)=>{
      const m=r.v/Math.max(1,r.t),pct=clampNum(((Math.log10(Math.max(m,0.005))-lMin)/lRng)*100,5,100).toFixed(0);
      const cf=st.ch&&r.h.includes(st.ch)?st.ch:(r.h[0]||"—"),chH=(st.ch&&cf===st.ch?`<span class="ch">${esc(cf)}</span>`:esc(cf))+(r.k>1?` <span class="cm">+${r.k-1}</span>`:"");
      const gC=r.g==null?"mut":r.g>=0?"pos":"neg",nC=r.net>=3?"pos":r.net<0?"neg":"mut";
      return `<tr data-slug="${esc(r.s)}" class="${r.r<=3?"top":""}${st.sel===r.s?" sel":""}">${td(r.r,"rk")}${trH([`<div class="pc"><div class="pt"><span class="pn">${esc(r.n)}</span>${pill(r.w?"p-wl":"p-dc",r.w?"Watchlist":"Discovery")}</div><span class="ps">${esc(r.s)}</span></div>`,esc(r.c),chH,[fmtShortUsd(r.t)],[fChg(r.g),gC],[r.d==null?'<span class="mut">—</span>':r.d+"d"],[bar(m.toFixed(3)+"×",pct,0)],[`<span class="vm">${fmtShortUsd(r.v)}</span><span class="vb">${fmtShortUsd(r.lo)}–${fmtShortUsd(r.hi)}</span>`],[bar(r.rem+"%",clampNum(r.rem,5,100),1)],[`<div class="vc">${pill(vCls(r.vc),vLbl(r.vc))}<span class="nw"><span class="nm ${nC}">${fSgn(r.net)}</span><span class="am">${r.apr>=0?"+":""}${r.apr.toFixed(1)}% · ${fmtUsd(r.cost)}/${r.wks}w</span></span></div>`]])}</tr>`;
    }).join("");
  }

  function renderCalibrationScatter(){
    const W=580,H=144,L=40,Rt=12,T=9,B=20,mn=5,mx=9.8,pw=W-L-Rt,ph=H-T-B;
    const sc=(v,a,b,i)=>{const p=(clampNum(Math.log10(Math.max(1e5,v)),mn,mx)-mn)/(mx-mn);return i?b-p*(b-a):a+p*(b-a);};
    const sx=(v)=>sc(v,L,W-Rt,0),sy=(v)=>sc(v,T,H-B,1),x1=sx(1e5),y1=sy(1e5),x2=sx(6e9),y2=sy(6e9),d3=sy(1e6)-sy(3e6),ls=[],lb=[];
    for(const[lg,t]of[[6,"$1M"],[7,"$10M"],[8,"$100M"],[9,"$1B"]]){const gx=sx(10**lg).toFixed(1),gy=sy(10**lg).toFixed(1);ls.push(`<line x1="${gx}" y1="${T}" x2="${gx}" y2="${H-B}"/><line x1="${L}" y1="${gy}" x2="${W-Rt}" y2="${gy}"/>`);lb.push(`<text x="${gx}" y="${H-5}" text-anchor="middle">${t}</text><text x="${L-5}" y="${(+gy+3).toFixed(1)}" text-anchor="end">${t}</text>`);}
    const pts=modelComps.filter((c)=>c.loo_pred_usd>0).map((c)=>`<circle cx="${sx(c.loo_pred_usd).toFixed(1)}" cy="${sy(c.mcap_usd).toFixed(1)}" r="3" fill="${Math.max(c.mcap_usd/c.loo_pred_usd,c.loo_pred_usd/c.mcap_usd)<=3?"#0d5c63":"#b97828"}"><title>${esc(c.name)}: ${fmtShortUsd(c.mcap_usd)} vs LOO ${fmtShortUsd(c.loo_pred_usd)}</title></circle>`).join("");
    return `<div class="scap"><span>Blind LOO Predicted (x) vs. Actual MCap (y), log-log (n=${modelComps.length})</span><span><strong style="color:#0d5c63">●</strong> ≤3× (${fPct(V.lm.w3)}) &nbsp;<strong style="color:#b97828">●</strong> &gt;3×</span></div><svg class="svgc" viewBox="0 0 ${W} ${H}"><defs><clipPath id="cp"><rect x="${L}" y="${T}" width="${pw}" height="${ph}"/></clipPath></defs><g stroke="#e5e3dc">${ls.join("")}</g><g fill="#6c7480">${lb.join("")}</g><g clip-path="url(#cp)"><polygon points="${x1},${y1-d3} ${x2},${y2-d3} ${x2},${y2+d3} ${x1},${y1+d3}" fill="#0d5c63" fill-opacity=".09"/><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#0d5c63" stroke-width="1.2" stroke-dasharray="4 3"/><g fill-opacity=".78">${pts}</g></g><rect x="${L}" y="${T}" width="${pw}" height="${ph}" fill="none" stroke="#c5c0b4"/></svg>`;
  }

  function renderSurvivalSvg(age,peer,rem){
    const cv=S.age||[];if(!cv.length)return"";
    const W=450,H=82,L=32,Rt=10,T=12,B=18,sw=(W-L-Rt)/cv.length;
    const bs=cv.map((b,i)=>{const x=L+i*sw+8,bw=Math.max(24,sw-16),bh=b[5]*(H-T-B),y=H-B-bh,a=age!=null&&age>=b[1]&&age<b[2],cx=(x+bw/2).toFixed(1);return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="${a?"#0d5c63":"#c7dce0"}"/><text x="${cx}" y="${(y-3).toFixed(1)}" fill="${a?"#0d5c63":"#47505c"}" font-weight="${a?700:500}">${fPct(b[5])}</text><text x="${cx}" y="${H-4}" fill="${a?"#14181f":"#6c7480"}" font-weight="${a?700:400}">${esc(b[0])}</text>`;}).join("");
    return `<div class="scap"><span>Empirical Peer Tokenization by Age (n=${O.n})</span><span>Cohort: <strong>${age==null?"unlisted":age+"d"}</strong> · ${peer}% peers · ${rem}% 4y</span></div><svg class="svgc" viewBox="0 0 ${W} ${H}"><line x1="${L}" y1="${H-B}" x2="${W-Rt}" y2="${H-B}" stroke="#c5c0b4"/><g text-anchor="end" fill="#6c7480"><text x="${L-4}" y="${T+4}">100%</text><text x="${L-4}" y="${H-B}">0%</text></g><g text-anchor="middle">${bs}</g></svg>`;
  }

  function renderTradingRows(){
    const q=st.cq.trim().toLowerCase();
    if(st.cs==="ex"){
      const list=exclPre.filter((e)=>hasQ(q,e.name,e.slug,e.category,e.reason));tx("cst",`${list.length} of ${exclPre.length}`);
      $("chd").innerHTML=ths(["Protocol","Sector",["TVL","num"],"Exclusion rule"]);
      $("cb").innerHTML=list.slice(0,150).map((e)=>`<tr>${trH([`<strong>${esc(e.name)}</strong> <span class="ps">${esc(e.slug)}</span>`,esc(e.category),[fmtShortUsd(e.tvl_usd)],`<span class="sym">${esc(e.reason)}</span>`])}</tr>`).join("");
      return;
    }
    const list=trading.filter((c)=>!((st.cs==="3"&&c.status!==3)||(st.cs==="1"&&c.status!==1)||(st.cs==="nm"&&c.status!==2&&c.status!==0))&&hasQ(q,c.name,c.slug,c.symbol,c.category));
    tx("cst",`${list.length} of ${trading.length}`);
    $("chd").innerHTML=ths(["Protocol","Sector",["TVL","num"],["Actual MCap","num"],["mcap÷TVL","num"],["Blind LOO","num"]]);
    $("cb").innerHTML=list.slice(0,120).map((c)=>{const m=c.mcap_usd&&c.tvl_usd?c.mcap_usd/c.tvl_usd:0;return `<tr>${trH([`<strong>${esc(c.name)}</strong>${c.symbol?` <span class="sym">${esc(c.symbol)}</span>`:""}`,esc(c.category),[fmtShortUsd(c.tvl_usd)],[c.mcap_usd?fmtShortUsd(c.mcap_usd):'<span class="mut">—</span>'],[m?(m<0.01?m.toFixed(3):m.toFixed(2))+"×":"—"],[c.loo_pred_usd?fmtShortUsd(c.loo_pred_usd):`<span class="mut">${c.status===1?"excl. comp":"no MCap"}</span>`]])}</tr>`;}).join("");
  }

  function renderValidationAndComps(){
    const exA=Object.entries(U.excluded_reasons||{}),exR=exA.slice(6).reduce((a,[,v])=>a+v,0);
    const ex=exA.slice(0,6).map(([k,v])=>`${k} (${v})`).join(", ")+(exR?`, Other (${exR})`:"");
    $("vg").innerHTML=[[`Leave-One-Out CV (n=${V.lm.n})`,`${V.lm.mx.toFixed(2)}× med err`,`RMSE ${V.lm.rm.toFixed(2)} · ${fPct(V.lm.w2)} ≤2× · ${fPct(V.lm.w3)} ≤3×<br>Beats Flat 0.25× (${V.lf.toFixed(2)}×) &amp; Median (${V.lg.toFixed(2)}×)`],["Walk-Forward Older → Newer",`${V.wm.mx.toFixed(2)}× med err`,`Trained on ${V.wt} oldest (≤ ${V.ws}), blind on ${V.wm.n} newest<br>Beats Flat 0.25× (${V.wf.toFixed(2)}×, ${fPct(V.wm.w3)} ≤3×)`],["Peer Token Survival Odds",`AUC ${O.auc.toFixed(3)}`,`10-fold CV over ${O.n} clean peers (${O.nt} trading tokens)<br>Brier ${O.brier.toFixed(3)} vs ${O.base.toFixed(3)} base (+${fPct(O.skill)} skill)`],[`${U.total} / ${U.total} Snapshot Accounting`,`${U.watchlist_covered}/${U.watchlist_total} WL`,`${rows.length} pre-token (${U.watchlist_covered} WL + ${U.discovery_total} disc.) · ${U.trading_total} trading (${U.trading_model_priced} model)<br>${U.excluded_total} excl.: ${esc(ex)}`]].map(([h,b,m])=>`<div class="vc2"><h3>${h}</h3><div class="vbig">${b}</div><div class="vmeta">${m}</div></div>`).join("");
    $("fb").innerHTML=S.fams.map((f)=>`<tr>${trH([esc(f[0]),[f[1]],[f[1]?f[2].toFixed(3)+"×":"—"],[`<strong>${f[3].toFixed(2)}×</strong>`],[`${f[4]}/${f[5]} (${fPct(f[4]/Math.max(1,f[5]))})`]])}</tr>`).join("");
    $("ab").innerHTML=V.ab.map((a)=>`<tr>${trH([`<strong>${esc(a[0])}</strong>`,[esc(a[1])],[a[2]>0.01?`+${a[2].toFixed(2)}×`:"0.00×",a[2]>0.01?"pos":"mut"],[a[3]>0.001?`+${a[3].toFixed(3)}`:"0.000",a[3]>0.001?"pos":"mut"],esc(a[4])])}</tr>`).join("");
    [["c3",U.trading_model_priced],["c1",U.trading_excl_priced],["c0",U.trading_unpriced],["ca",U.trading_total],["cx",U.excluded_total]].forEach(([i,n])=>tx(i,`(${n})`));
    $("sc").innerHTML=renderCalibrationScatter();renderTradingRows();
  }

  function closeDetail(){$("dbx").hidden=true;$("dbg").hidden=true;st.sel=null;st.capOv=null;renderBoard();}

  function openDetail(row){
    if(!row)return;st.sel=row.s;
    const cap=st.capOv??st.cap??getPlanCapital(row.t),live=impliedOf(row,M),od=predictOddsOf(row,O),p=live.parts,m=row.v/Math.max(1,row.t),fam=familyOf(row.c);
    const s0=row.t,s1=s0*p.base,s2=s1*p.fam*p.cat,s3=s2*p.scale,s4=s3*p.chains,s5=s4*p.growth,s6=s5*p.age;
    const wf=[["TVL","",s0,"",1],["Base",p.base.toFixed(3)+"×",s1,`Med TVL ${fmtShortUsd(Math.exp(M.ref_log_tvl))}`,1],["Sector",(p.fam*p.cat).toFixed(3)+"×",s2,`${fam} ${p.fam.toFixed(2)}× · ${row.c} EB ${p.cat.toFixed(2)}×`,p.fam*p.cat],["TVL scale",p.scale.toFixed(3)+"×",s3,`Elasticity β=${M.b_tvl.toFixed(3)}`,p.scale],["Chains",p.chains.toFixed(3)+"×",s4,`${row.k} ch (β=${M.b_ch.toFixed(3)})`,p.chains],["7d growth",p.growth.toFixed(3)+"×",s5,`7d ${fChg(row.g)} (β=${M.b_g.toFixed(3)}; #2 odds/entry)`,p.growth],["No-token age",p.age.toFixed(3)+"×",s6,`${row.d==null?"unlisted":row.d+"d"} (β=${M.b_age.toFixed(3)}; #1 odds)`,p.age]];
    if(live.clamped){const cm=Math.exp(live.logMult-live.rawLogMult);wf.push(["P5–P95 guard",cm.toFixed(3)+"×",live.value,`Comp guard (${Math.exp(M.lo_mult_log).toFixed(3)}×–${Math.exp(M.hi_mult_log).toFixed(2)}×)`,cm]);}
    const mx=Math.max(...wf.map((x)=>x[2]),1);
    const wfH=wf.map(([l,mp,v,nt,fc])=>`<div><div class="wfr"><span class="wfl">${l}</span><span class="wfm">${mp}</span><span class="wfbw"><span class="wfb${fc>1.03?" up":fc<0.97?" dn":""}" style="width:${clampNum((v/mx)*100,3,100).toFixed(0)}%"></span></span><span class="wfv">${fmtShortUsd(v)}</span></div>${nt?`<div class="wfn">${esc(nt)}</div>`:""}</div>`).join("")+`<div class="wfr wffin"><span class="wfl">Implied</span><span class="wfm">${m.toFixed(3)}×</span><span></span><span class="wfv">${fFull(row.v)}</span></div>`;
    const par=live.value===row.rawV&&od.peer===row.peer&&od.rem===row.rem?`✓ impliedOf() = ${fFull(live.value)}${row.sd?` (−$${row.sd} tie)`:""} · predictOddsOf() = ${od.peer}%/${od.rem}%`:"✗ Mismatch";
    const sec=secs.find((x)=>x[0]===cats.indexOf(row.c)),sp=sec?sec[1]:0,sm=sec?sec[2]:0,sk=sec?`${sec[3]}/${sec[4]}`:"0/0";
    const peers=modelComps.filter((c)=>c.category===row.c||familyOf(c.category)===fam).sort((a,b)=>(a.category===row.c?0:1)-(b.category===row.c?0:1)||Math.abs(Math.log(a.tvl_usd/Math.max(1,row.t)))-Math.abs(Math.log(b.tvl_usd/Math.max(1,row.t)))).slice(0,4);
    const pTbl=peers.length?`<div class="tw iw"><table class="tbl"><thead><tr>${ths(["Traded peer",["TVL","num"],["MCap","num"],["Mult","num"],["LOO","num"]])}</tr></thead><tbody>`+peers.map((c)=>`<tr>${trH([`<strong>${esc(c.name)}</strong>${c.category===row.c?"":` <span class="mut">${esc(c.category)}</span>`}`,[fmtShortUsd(c.tvl_usd)],[fmtShortUsd(c.mcap_usd)],[(c.mcap_usd/c.tvl_usd).toFixed(2)+"×"],[fmtShortUsd(c.loo_pred_usd)]])}</tr>`).join("")+`</tbody></table></div>`:"";
    const fi=farmInOf(row),e=evaluateFarmEconomics(fi,cap),steps=buildFarmPlan(fi,cap),ev=e.verdict==="FARM"?2:e.verdict==="THIN"?1:0;
    const cBtns=[500,1000,2500,5000,10000].map((a)=>`<button type="button" class="cb${cap===a?" on":""}" data-cap="${a}">$${a>=1e3?a/1e3+"k":a}</button>`).join("");
    const stH=steps.map((x,i)=>`<li class="sli"><span class="snum">${i+1}</span><div><div class="shd"><span class="stl">${esc(x.title)}</span><div class="sch"><span class="chp">${esc(x.cost)}</span><span class="chp">${esc(x.time)}</span></div></div><div class="sbd">${esc(x.body)}</div></div></li>`).join("");
    const beT=e.breakEvenExpUsd>0?fFull(e.breakEvenExpUsd):e.breakEvenCondUsd>0?`${fFull(e.breakEvenCondUsd)} cond`:"n/a";
    const sibH=row.sib?`<div class="sib">Snapshot note: sibling <strong>${esc(row.sib)}</strong> records a token (retained per watchlist).</div>`:"";
    const d=$("dbx");
    d.innerHTML=`<div class="dtop"><div><div class="dtr"><h2>${esc(row.n)}</h2>${pill(row.w?"p-wl":"p-dc",row.w?"Watchlist":"Discovery")}${pill(vCls(ev),e.verdict)}</div><div class="dsub">Rank ${row.r}/${rows.length} · ${esc(row.c)} (${esc(fam)}) · ${esc(row.s)} · ${row.k}ch: ${esc(row.h.join(", "))}${row.k>row.h.length?" +"+(row.k-row.h.length):""}</div></div><div class="dhr"><div><div class="dhv">${fFull(row.v)}</div><div class="dhs">${(m*100).toFixed(1)}% TVL · P25–P75 ${fmtShortUsd(row.lo)}–${fmtShortUsd(row.hi)}</div></div><button type="button" class="dcls" aria-label="Close">×</button></div></div>${sibH}`+
      `<div class="dmet">${[["TVL",fmtShortUsd(row.t)],["7-Day",fChg(row.g),row.g==null?"mut":row.g>=0?"pos":"neg"],["No-Token Age",row.d==null?"unknown":row.d+"d"],["Multiple",m.toFixed(3)+"×"],["Peer Rate",row.peer+"%"],["4y Odds",row.rem+"%"]].map(([k,v,c])=>tl("dt",k,v,c)).join("")}</div>`+
      `<div class="dcols"><div><div class="dbox"><h3>Fitted Valuation Waterfall</h3><div class="wf">${wfH}</div><p class="pnote">${esc(par)}</p></div><div class="dbox"><h3>Peer Survival &amp; Traded Comps</h3><p class="pp"><strong>${esc(row.c)}</strong> (${esc(fam)}): ${sp} comp${sp===1?"":"s"}${sp?` (med ${sm.toFixed(3)}×)`:""}; ${sk} peers trade (AUC ${O.auc.toFixed(3)}).</p>${renderSurvivalSvg(row.d,row.peer,row.rem)}${pTbl}</div></div>`+
      `<div class="dbox"><h3><span>Farm Playbook (${esc(e.primaryChain)})</span><div class="cb2">${cBtns}</div></h3><div class="eg">${[["Capital",fmtUsd(e.capitalUsd)],["Cash Cost",fmtUsd(e.cashCostUsd)],["Exp / Cond",`${fmtUsd(e.expGrossUsd)} / ${fmtUsd(e.condGrossUsd)}`],["Exp Net EV",fSgn(e.expNetUsd),e.expNetUsd>=0?"pos":"neg"],["Exp APR / Min Cap",`${e.expAprPct>=0?"+":""}${e.expAprPct.toFixed(1)}% · ${beT}`,e.expAprPct>=0?"pos":"neg"]].map(([k,v,c])=>tl("et",k,v,c)).join("")}</div><ol class="sol">${stH}</ol></div></div>`;
    on(d.querySelector(".dcls"),"click",closeDetail);
    $$(".cb",d).forEach((b)=>on(b,"click",()=>{st.capOv=Number(b.dataset.cap);openDetail(row);}));
    d.hidden=false;$("dbg").hidden=false;renderBoard();
  }

  function setupEvents(){
    const setTab=(w)=>{const b=w==="board";$("t-b").classList.toggle("on",b);$("t-c").classList.toggle("on",!b);$("s-b").hidden=!b;$("bf").hidden=!b;$("s-c").hidden=b;};
    on($("t-b"),"click",()=>setTab("board"));on($("t-c"),"click",()=>setTab("comps"));
    const sbs=$$(".sb"),setTier=(t)=>{st.tier=t;sbs.forEach((b)=>b.classList.toggle("on",b.dataset.t===t));renderBoard();};
    sbs.forEach((b)=>on(b,"click",()=>setTier(b.dataset.t)));
    [["fv","ver"],["fs","sec"],["fc","ch"]].forEach(([i,k])=>on($(i),"change",(e)=>{st[k]=e.target.value;renderBoard();}));
    on($("fp"),"change",(e)=>{st.cap=e.target.value?Number(e.target.value):null;refreshRowEconomics();renderBoard();});
    on($("fq"),"input",(e)=>{st.q=e.target.value;renderBoard();});
    on($("fcl"),"click",()=>{st.ver=st.sec=st.ch=st.q="";st.cap=null;["fv","fs","fc","fp","fq"].forEach((i)=>{$(i).value="";});refreshRowEconomics();setTier("all");});
    const thE=$$("#bt th[data-s]"),syncS=()=>thE.forEach((h)=>{const a=h.dataset.s===st.sk;h.classList.toggle("sd",a);h.querySelector(".sa").textContent=a?(st.sd==="asc"?"▲":"▼"):"";});
    thE.forEach((h)=>on(h,"click",()=>{const k=h.dataset.s;st.sd=st.sk===k?(st.sd==="asc"?"desc":"asc"):("rnc".includes(k)?"asc":"desc");st.sk=k;syncS();renderBoard();}));syncS();
    $$(".csb").forEach((b)=>on(b,"click",()=>{st.cs=b.dataset.cs;$$(".csb").forEach((x)=>x.classList.toggle("on",x===b));renderTradingRows();}));
    on($("cq"),"input",(e)=>{st.cq=e.target.value;renderTradingRows();});
    on($("bb"),"click",(e)=>{const tr=e.target&&e.target.closest&&e.target.closest("tr[data-slug]");if(tr){st.capOv=null;openDetail(rows.find((x)=>x.s===tr.dataset.slug));}});
    on($("dbg"),"click",closeDetail);on(document,"keydown",(e)=>{if(e.key==="Escape")closeDetail();});
  }

  function init(){refreshRowEconomics();renderHeader();populateFilters();renderValidationAndComps();setupEvents();renderBoard();}
  if(document.readyState==="loading")on(document,"DOMContentLoaded",init);else init();
})();
