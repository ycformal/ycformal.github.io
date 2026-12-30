"use strict";

const patchScores = (round,frame) => {
  const archive=heatData[round];
  return archive.quantized[frame].map(bin=>bin*archive.scale+archive.offset);
};
const add = values => values.reduce((sum,v)=>sum+v,0);
const maxZero = x => Math.max(0,x);
const formatSec = idx => (idx*1001/30000).toFixed(2)+" s";

function filteredPatch(neighborhood) {
  const sorted=[...neighborhood].sort((a,b)=>a-b);
  const mean=add(sorted)/sorted.length;
  if (mean===0) return 0;
  const sd=Math.sqrt(add(sorted.map(v=>(v-mean)**2))/sorted.length);
  const sigma=Math.max(sd/mean,1e-6);
  const weights=sorted.map((v,n)=>Math.exp(-((n-4)**2)/(2*sigma*sigma)));
  return add(sorted.map((v,i)=>v*weights[i]))/add(weights);
}

const showArithmetic = (() => {
  const target=byId("numbers");
  const hidden=[2,1,-1], word=[.8,.6,.2];
  const products=hidden.map((v,i)=>v*word[i]);
  const raw=maxZero(add(products));
  const context=.60*1+.40*.50;
  const beta=.75;
  const clean=maxZero(raw-beta*context);
  const neighborhood=[.90,.95,1.1,1,clean,.91,1.25,1.05,1.10];
  const ball=filteredPatch(neighborhood);
  const chase=filteredPatch([.31,.42,.8,.7,.55,.58,.4,.55,1]);
  let key="";
  const pages=[
    {
      title:"Does a patch support “ball”?",
      description:"The first draft is <b>“chase ball.”</b> For each patch, multiply its features by the output weights for “ball.” Sum the products and keep positive values."
    },
    {
      title:"Subtract what the text predicts.",
      description:"Earlier words explain part of this response. QSTAR weights their maps by relevance and fits a scale β across all patches. Subtract the fitted context, then clip at zero."
    },
    {
      title:"Filter noise. Average the words.",
      description:"For each word, sort the nine nearby values and give ranks near the median more weight. Then average the filtered values for <b>“chase”</b> and <b>“ball”</b> at this patch."
    },
    {
      title:"Now average the whole frame.",
      description:"Each patch contributes one value. Add them and divide by the number of patches. This score is the height of the corresponding dot in the next chart."
    }
  ];
  const snippet=(caption,body) => '<div class="math-caption">'+caption+'</div>'+body;
  const tableRow=(label,cells,style="")=>'<div class="math-row '+style+'"><span>'+label+'</span>'+cells.map((value,n)=>'<b style="--j:'+n+'">'+value+'</b>').join("")+'</div>';
  const runLine=(a,b)=>'<div class="equation"><span>'+a+'</span><strong>'+b+'</strong></div>';
  return (step,u,frame)=>{
    const signature=step+"-"+frame;
    if (signature!==key) {
      key=signature;
      if (step===0) {
        target.innerHTML=snippet("Worked example · one patch, three features",
          '<div class="product">'+tableRow('Patch h',hidden)+tableRow('Weight w',word.map(v=>v.toFixed(1)))+
          tableRow('h × w',products.map(v=>v.toFixed(1)),'totals')+'</div>'+
          runLine("max(0, 1.6 + 0.6 − 0.2)","= "+raw.toFixed(2)));
      } else if (step===1) {
        target.innerHTML=snippet("Worked example · context correction",
          '<div class="context-band"><span style="width:'+100*clean/raw+'%">Kept '+clean.toFixed(2)+'</span><span>Text '+(context*beta).toFixed(2)+'</span></div>'+
          '<div class="ctx-terms">Context = 0.6 × 1.0 + 0.4 × 0.5 = 0.80 &nbsp; · &nbsp; β = 0.75</div>'+
          runLine("max(0, "+raw.toFixed(2)+" − 0.75 × 0.80)","= "+clean.toFixed(2)));
      } else if (step===2) {
        const sorted=[...neighborhood].sort((a,b)=>a-b);
        target.innerHTML=snippet("Worked example · 3 × 3 rank-Gaussian filter",
          '<div class="rank-row">'+sorted.map((v,j)=>'<span class="'+(j===4?'median':'')+'" style="--j:'+j+'">'+v.toFixed(2)+'</span>').join('')+'</div>'+
          '<div class="ctx-terms">“ball” → '+ball.toFixed(2)+' &nbsp; · &nbsp; “chase” → '+chase.toFixed(2)+'</div>'+
          runLine('('+ball.toFixed(2)+' + '+chase.toFixed(2)+') ÷ 2', '≈ '+((ball+chase)/2).toFixed(2)));
      } else {
        const seconds=formatSec(rounds[0].frames[frame]);
        target.innerHTML=snippet("Reconstructed heatmap · "+seconds,
          '<div class="accumulate"><div id="rolling-grid" aria-hidden="true"></div><div><div id="row-counter"></div><div class="recorded">Recorded score <b>'+heatData[0].scores[frame].toFixed(6)+'</b></div></div></div>'+
          runLine('<span id="adding"></span>','<span id="result-mean"></span>'));
        const values=patchScores(0,frame);
        byId("rolling-grid").innerHTML=values.map(n=>'<i style="--power:'+Math.min(1,.15+n/3.5)+'"></i>').join('');
      }
    }
    if (step===3) {
      const cells=patchScores(0,frame);
      const count=16*Math.min(16,1+Math.floor(u*24));
      const total=add(cells.slice(0,count));
      const grid=byId('rolling-grid');
      if (grid.dataset.count!==String(count)) {
        grid.dataset.count=String(count);
        grid.style.setProperty("--scan",100*count/256+"%");
        byId("row-counter").textContent=(count/16)+" of 16 rows";
        byId("adding").textContent=total.toFixed(2)+" ÷ "+count;
        byId("result-mean").textContent="≈ "+(total/count).toFixed(3);
      }
    }
    return pages[step];
  };
})();

(() => {
  const round=byId("lab-round");
  const frame=byId("lab-frame");
  const rows=byId("rows");
  const matrix=byId("matrix");
  const label=byId("patch-info");
  let cells=[], current=159, pending=0;
  const palette=[[15,23,62],[31,66,190],[11,160,225],[10,210,177],[214,250,81],[255,205,43],[245,70,49]];
  const paintCell = v => {
    const p=Math.sqrt(v/255)*(palette.length-1);
    const i=Math.min(palette.length-2,Math.floor(p));
    return "rgb("+palette[i].map((val,j)=>Math.round(val+(palette[i+1][j]-val)*(p-i))).join(",")+")";
  };
  const buttons=Array.from({length:256},(_,j)=>{
    const b=document.createElement("button");
    b.type="button";
    b.setAttribute("role","gridcell");
    b.tabIndex=-1;
    b.addEventListener("pointerenter",e=>{if(e.pointerType==="mouse") inspect(j);});
    b.addEventListener("click",()=>inspect(j));
    b.addEventListener("keydown",e=>{
      const delta = {ArrowRight:1,ArrowLeft:-1,ArrowUp:-16,ArrowDown:16}[e.key];
      if(!delta) return;
      e.preventDefault();
      const k=Math.min(255,Math.max(0,j+delta));
      inspect(k);
      buttons[k].focus();
    });
    matrix.appendChild(b);
    return b;
  });
  function inspect(j) {
    buttons[current].classList.remove("hot");
    buttons[current].tabIndex=-1;
    current=j;
    buttons[j].classList.add("hot");
    buttons[j].tabIndex=0;
    label.textContent="Row "+(Math.floor(j/16)+1)+" · Column "+(j%16+1)+"  ≈ "+cells[j].toFixed(3);
  }
  function compute() {
    const n=Number(rows.value)*16;
    const total=add(cells.slice(0,n));
    byId("included").textContent=rows.value+" / 16";
    byId("patch-total").textContent=total.toFixed(2);
    byId("patch-count").textContent=n;
    byId("patch-mean").textContent=(total/n).toFixed(3);
    byId("mean-label").textContent=n===256?"Frame score":"Partial mean";
    buttons.forEach((b,j)=>b.classList.toggle("off",j>=n));
    rows.style.setProperty("--pct",100*(n-16)/240+"%");
  }
  function stopScan() {
    if(pending) cancelAnimationFrame(pending);
    pending=0;
    byId("sum-play").textContent="▶  Replay average";
  }
  function choose() {
    stopScan();
    const r=Number(round.value), f=Number(frame.value);
    const group=rounds[r], idx=group.frames[f];
    cells=patchScores(r,f);
    byId("lab-still").src="assets/frames/"+idx+".jpg";
    byId("lab-clock").textContent="Round "+(r+1)+" / "+formatSec(idx);
    byId("draft").textContent="“"+group.draft+"”";
    byId("logged").textContent="Recorded "+heatData[r].scores[f].toFixed(6);
    buttons.forEach((b,j)=>{
      b.style.backgroundColor=paintCell(heatData[r].quantized[f][j]);
      b.setAttribute("aria-label","Row "+(Math.floor(j/16)+1)+", column "+(j%16+1)+", approximately "+cells[j].toFixed(3));
    });
    rows.value=16;
    inspect(cells.indexOf(Math.max(...cells)));
    compute();
  }
  function chooseRound(){
    const r=rounds[Number(round.value)];
    frame.replaceChildren(...r.frames.map((v,k)=>new Option(formatSec(v),String(k))));
    frame.value=String(r.scores.indexOf(Math.max(...r.scores)));
    choose();
  }
  rounds.forEach((r,j)=>round.add(new Option("0"+(j+1),String(j))));
  round.addEventListener("change",chooseRound);
  frame.addEventListener("change",choose);
  rows.addEventListener("input",()=>{stopScan();compute();});
  byId("sum-play").addEventListener("click",()=>{
    if(pending){stopScan();return;}
    const start=performance.now();
    byId("sum-play").textContent="Ⅱ  Pause average";
    const step=now=>{
      const r=Math.max(1,Math.min(16,Math.floor((now-start)/190)+1));
      if(+rows.value!==r) {rows.value=r; compute();}
      if(r<16) pending=requestAnimationFrame(step);
      else stopScan();
    };
    pending=requestAnimationFrame(step);
  });
  chooseRound();
})();
