"use strict";

(() => {
  const el = byId;
  const viewer = el("viewer");
  const video = el("dog");
  const excerpt = el("snippet");
  const player = el("cinema");
  const seek = el("seek");
  const play = el("go");
  const scoreSteps = Array.from(document.querySelectorAll(".mathnav button"));
  const chapters = [...player.querySelectorAll(".chapters button")];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const times = [0, 5, 29, 35, 43, 51, 58];
  const duration = times.at(-1);
  const last = rounds.at(-1);
  const clock = t => "0:" + String(Math.floor(t)).padStart(2, "0");
  const seconds = frame => frame * 1001 / 30000;
  const jpg = frame => "assets/frames/" + frame + ".jpg";
  const heatmap = (r, i) => "assets/maps/" + String(16 * r + i).padStart(2, "0") + ".webp";
  const clamp = value => Math.min(1, Math.max(0, value));
  const ease = x => x * x * (3 - 2 * x);
  const xPos = frame => frame * 640 / 1347;
  const yPos = score => 128 - 108 * score;
  const frameFor = i => i === 90 ? 1347 : i * 15;
  const warm = "#82a6ff";
  const lime = "#eaff45";
  const cold = "#b1c0d3";
  const phaseNames = ["Sample", "Score", "Estimate", "Resample", "Refine", "Answer"];
  let t = 0, isPlaying = false, entered = false, stage = -1;
  let origin = 0, previousPaint = 0, raf = 0, inspection = null;
  let selectedIndex = -1, shownFrames = null, chapterLine = "";
  let currentImage = "", currentMap = "", snippetOn = false;
  let prefetched = false;
  const images = [];
  const paint = (id, value) => {
    if (el(id).textContent !== value) el(id).textContent = value;
  };
  function warmUp() {
    if (prefetched) return;
    prefetched = true;
    const urls = new Set(rounds.flatMap(r => r.frames.map(jpg)));
    rounds.forEach((r, j) => r.frames.forEach((f, k) => urls.add(heatmap(j, k))));
    for (const src of urls) {
      const image = new Image();
      image.src = src;
      images.push(image);
    }
    excerpt.preload = "metadata";
  }
  function say(title, text) {
    if (chapterLine === text) return;
    chapterLine = text;
    paint("story-title", title);
    el("explain").innerHTML = text;
    if (!reduced.matches && isPlaying) {
      el("explain").animate([{opacity:.4,transform:"translateY(4px)"},{opacity:1,transform:"translateY(0)"}],
                             {duration:270,easing:"ease-out"});
    }
  }
  const tiles = Array.from({length:16}, (_, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.innerHTML = "<img alt=''><span></span>";
    btn.addEventListener("click", () => {
      pause();
      inspection = i;
      render();
    });
    el("sample-strip").appendChild(btn);
    return btn;
  });

  function filmstrip(frames, index) {
    if (shownFrames !== frames) {
      tiles.forEach((button, i) => {
        const name = time(frames[i]);
        button.children[0].src = jpg(frames[i]);
        button.children[1].textContent = name;
        button.title = "Inspect " + name;
        button.setAttribute("aria-label", button.title);
        if (!reduced.matches && shownFrames && isPlaying && frames[i] !== shownFrames[i]) {
          button.children[0].animate([{opacity:.15,transform:"translateY(6px)"},{opacity:1,transform:"translateY(0)"}],
            {duration:230,delay:i*13,easing:"ease-out"});
        }
      });
      shownFrames = frames;
    }
    if (index !== selectedIndex) {
      tiles.forEach((button,i) => button.setAttribute("aria-pressed",String(index === i)));
      selectedIndex = index;
    }
  }
  const line = (x1,y1,x2,y2,color,width=1,alpha=1) =>
    '<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="'+color+'" stroke-width="'+width+'" opacity="'+alpha+'"/>';
  const dot = (x,y,color,r=3.8) =>
    '<circle cx="'+x+'" cy="'+y+'" fill="'+color+'" r="'+r+'" stroke="#0b1021" stroke-width="1.3"/>';
  const curve = coords => coords.length < 2 ? "" :
    '<path d="M'+coords.join(" L")+' L'+coords.at(-1).split(" ")[0]+' 128 L0 128Z" fill="url(#volume)"/>'+
    '<path d="M'+coords.join(" L")+'" fill="none" stroke="'+warm+'" stroke-linejoin="round" stroke-width="2.2"/>';
  const cdf = [];
  let sum = 0;
  for (const y of rounds[0].fit) cdf.push(sum += y*y);
  cdf.forEach((v,i) => cdf[i] = v/sum);
  const mesh = Array.from({length:91},(_,j) => {
    const x = xPos(frameFor(j));
    return line(x,124,x,132,"#68736b");
  }).join("");

  function plot(s, u, r, index, frames, scoreGrowth) {
    const data = rounds[r];
    let bg = "", fg = "", paths = "";
    let label = "", value = "";
    if (s === 0) {
      label = "91 candidates";
      value = "16 evenly spaced frames";
      bg = Array.from({length:91},(_,j) => {
        const x = xPos(frameFor(j));
        return line(x,128,x,87,"#525d56",1);
      }).join("");
      frames.forEach((f,j) => {
        const x = xPos(f);
        const y = 126 - 92*ease(clamp(2.1*u - j/15 + .16));
        fg += line(x,128,x,y,j===index ? lime : warm,2) + dot(x,y,j===index ? lime : warm,j===index ? 6 : 4);
      });
      paths = line(xPos(frames[index]),10,xPos(frames[index]),140,lime,1,.6);
    } else if (s === 3) {
      label = "Cumulative probability";
      value = (index / 15 * 100).toFixed(1) + "% → " + time(frames[index]);
      const progress = clamp(u/.23);
      bg = curve(cdf.slice(0,1+Math.floor(90*progress)).map((v,i)=>xPos(frameFor(i))+" "+(128-116*v)));
      frames.forEach((f,j) => {
        const k = clamp((u-.15)*1.6*16 - j);
        if (!k && inspection !== j) return;
        const active = j===index;
        const y = 128-116*j/15;
        const x = xPos(f);
        const p = active && inspection!==null ? 1 : k;
        const color = active ? lime : "#d8dfd8";
        paths += line(0,y,x*clamp(p*2),y,color,active?1.8:1,active?1:.36);
        if (p>.5) {
          paths += line(x,y,x,y+(139-y)*clamp(p*2-1),color,active?1.8:1,active?1:.5);
          fg += dot(x,y,active ? lime : "#fff",active?5:3) + dot(x,139,color,3.3);
        }
      });
    } else {
      if (s === 1) {
        label = "Frame saliency";
        value = time(frames[index]) + "  ·  " + data.scores[index].toFixed(3);
      } else if (s === 2) {
        label = "Gaussian process regression";
        value = "16 measured + 75 estimated";
      } else if (s === 4) {
        label = data.mask.length + " distinct frames scored";
        value = "KL " + data.kl.toFixed(4) + (data.kl<.01 ? " < " : " > ") + "0.01";
      } else {
        label = "Final distribution";
        value = "16 frames for the answer";
      }
      const growth = s === 2 ? ease(clamp(u*1.45)) : 1;
      if (s > 1) {
        bg = curve(data.fit.slice(0,1+Math.floor(growth*90)).map((v,j) => {
          const before = s===4 ? rounds[r-1].fit[j] : v;
          const h = s===4 ? before+(v-before)*ease(clamp((u*4-(r-1))*4)) : v;
          return xPos(frameFor(j))+" "+yPos(s===5 ? h*h : h);
        }));
      }
      if (s===2) {
        data.fit.forEach((v,j) => {
          if (j<=growth*90 && !data.mask.includes(j)) fg+=dot(xPos(frameFor(j)),yPos(v),cold,2.2);
        });
      }
      frames.forEach((f,j) => {
        const x=xPos(f);
        const v = s===5 ? data.fit[Math.round(f/15)]**2 : data.scores[j];
        let reveal = s===1 ? ease(clamp(scoreGrowth*1.32 - j*.02)) : 1;
        if (j===index && s===1) reveal = ease(clamp(scoreGrowth*2.25));
        const y = yPos(v * reveal);
        const active = index===j;
        const color = active ? lime : s===5 ? "#ffffff" : warm;
        paths += line(x,128,x,y,color,active ? 2.2 : 1,active ? 1 : .55);
        fg += dot(x,y,color,active?6.5:4.1);
      });
    }
    if (inspection !== null) {
      label = time(frames[index]);
      if (s!==3 && s!==5) value = "Saliency " + data.scores[index].toFixed(3);
    }
    paint("measure",label);
    paint("figure",value);
    const parts = {density:mesh+bg, projections:paths, marks:fg};
    for (const [id,html] of Object.entries(parts)) {
      const node=el(id);
      if (node._last !== html) {
        node.innerHTML=html;
        node._last=html;
      }
    }
  }

  function updateExcerpt(on) {
    if (!on) {
      if (snippetOn) { excerpt.pause(); excerpt.style.opacity=0; }
      snippetOn=false;
      return;
    }
    const target = 18.7 + t - times[5];
    if (!snippetOn || !isPlaying || Math.abs(excerpt.currentTime-target)>.35) {
      if (excerpt.readyState>0) excerpt.currentTime=target;
      else if (!snippetOn) {
        excerpt.addEventListener("loadedmetadata", () => {
          if (snippetOn) excerpt.currentTime=18.7 + t-times[5];
        }, {once:true});
        excerpt.load();
      }
    }
    if (isPlaying && excerpt.paused && (!snippetOn || excerpt.readyState>=2)) {
      excerpt.muted = true;
      excerpt.play().catch(() => {});
    }
    snippetOn = true;
    excerpt.style.opacity = excerpt.readyState>=2 && excerpt.currentTime>=18 ? 1 : 0;
    if (excerpt.readyState>=2 && excerpt.currentTime>=18) paint("stamp",target.toFixed(2)+" s");
  }

  function render() {
    const s = Math.min(5,times.filter(begin=>t>=begin).length-1);
    const u = clamp((t-times[s])/(times[s+1]-times[s]));
    const r = s === 4 ? Math.min(4,1+Math.floor(u*4)) : s===5 ? 4 : 0;
    const data = rounds[r];
    const frames = (s===3 || s===5) ? data.next : data.frames;
    if (s !== stage) {
      stage = s;
      chapters.forEach((b,j)=>b.setAttribute("aria-pressed",String(s===j)));
      paint("phase","0"+(s+1)+" / 06");
    }
    paint("pass",s===5 ? "Final QA" : s===3 ? "Round 1 → 2" : "Round "+(r+1));
    let i=6, heat=0, grid=0;
    if (s===0) {
      i=Math.min(15,Math.floor(16*u));
      say("Start with 16 frames.", "Why did the dog bend down at the fence? QSTAR takes about two candidate frames per second. It starts with <b>16 evenly spaced views</b> of the 45-second video.");
    } else if (s===1) {
      const sub = Math.min(3,Math.floor(u*4));
      const progress = clamp(u*4-sub);
      i = inspection ?? 6;
      const shown = showArithmetic(sub,progress,i);
      say(shown.title,shown.description);
      grid = sub<3 ? .65 : .34;
      heat = sub===0 ? ease(progress)*.74 : 1;
      scoreSteps.forEach((button,j) => button.setAttribute("aria-pressed",String(j===sub)));
    } else if (s===2) {
      say("Fill in the gaps.", "The blue dots are measured scores. Gaussian process regression estimates the other <b>75 scores</b> from nearby observations. The fitted curve rises around the middle of the clip.");
      i = Math.min(15,Math.round(ease(clamp(u*1.45))*15));
      if (u>.74) i=6;
    } else if (s===3) {
      i = Math.min(15,Math.max(0,Math.floor((u-.15)*1.6*16)));
      if (u>.82) i=7;
      if (u<.52) {
        say("Turn scores into samples.", "Normalize the frame weights so they add up to one. Add them from left to right to get the <b>cumulative probability</b>. The curve climbs fastest where the evidence is strong.");
      } else {
        say("Follow each line down.", "Pick 16 equally spaced probability levels. For each, move right to the first frame that reaches it, then drop down to the timeline. <b>Steeper sections get more frames.</b>");
      }
    } else if (s===4) {
      i = data.scores.indexOf(Math.max(...data.scores));
      heat=.85;
      if (r<4) {
        say("Look again. Then compare.", "More frames now show the dog near the fence. The draft changes to <b>“play with toy.”</b> QSTAR reuses previous scores, updates the curve and measures its change with KL divergence.");
      } else {
        say("The curve settles.", "The fifth update changes the distribution by just <b>0.0056</b>, below the stopping threshold of 0.01. QSTAR draws the final 16 frames from this distribution.");
      }
    } else {
      const target = (18.7+t-times[5])*30000/1001;
      i = frames.reduce((j,f,k)=>Math.abs(f-target)<Math.abs(frames[j]-target)?k:j,0);
      say("D. Enjoy the ball.", "QSTAR asks the multiple-choice question using the final frames. The dog slows, bends down and settles with the ball between its paws. The model selects <b>D</b>, matching the reference answer.");
    }
    el("arithmetic").hidden=s!==1;
    el("plot").hidden=s===1;
    player.classList.toggle("scoring",s===1);
    if (inspection!==null) {
      i=inspection;
      heat=s===3 || s===5 ? 0 : 1;
      grid=0;
    }
    const frame=frames[i];
    const source=jpg(frame);
    if (source!==currentImage) {
      el("sample").src=source;
      el("sample").alt="Dog video, "+time(frame);
      currentImage=source;
    }
    if (heat>0 && heatmap(r,i)!==currentMap) {
      currentMap=heatmap(r,i);
      el("heat").src=currentMap;
    }
    el("heat").style.opacity=heat;
    player.querySelector(".patches").style.opacity=grid;
    player.querySelector(".heat-key").style.opacity=heat;
    paint("stamp",time(frame));
    paint("mode",heat>.4 ? "HEAT" : s===5 && inspection===null ? "VIDEO" : "RGB");
    filmstrip(frames,i);
    if (s!==1) plot(s,u,r,i,frames,1);
    updateExcerpt(s===5 && inspection===null);
    paint("clock",clock(t));
    seek.value = t;
    seek.setAttribute("aria-valuetext",phaseNames[s]+", "+clock(t)+" of 0:58");
    seek.style.setProperty("--progress",t/duration*100+"%");
  }
  function controls() {
    const title = isPlaying ? "Pause animation" : t>=duration ? "Replay animation" : "Play animation";
    play.setAttribute("aria-label",title);
    play.title=title;
    play.querySelector("path").setAttribute("d",isPlaying?"M5 4H10V20H5ZM14 4H19V20H14Z":"M7 4 20 12 7 20Z");
  }
  function pause() {
    isPlaying=false;
    cancelAnimationFrame(raf);
    excerpt.pause();
    controls();
  }
  function tick(now) {
    if (!isPlaying) return;
    if (now-previousPaint>=32) {
      previousPaint=now;
      t=Math.min(duration,Math.max(0,(now-origin)/1000));
      if (t===duration) pause();
      render();
    }
    if (isPlaying) raf=requestAnimationFrame(tick);
  }
  function run(from=t) {
    pause();
    warmUp();
    entered=true;
    inspection=null;
    t=from>=duration?0:from;
    origin=performance.now()-t*1000;
    isPlaying=true;
    render();
    controls();
    raf=requestAnimationFrame(tick);
  }
  scoreSteps.forEach((button,i)=>button.addEventListener("click",()=> {
    const keep = inspection;
    run(times[1]+6*i);
    inspection = keep;
    render();
  }));
  const openScore = () => {
    player.scrollIntoView({block:"center",behavior:reduced.matches?"instant":"smooth"});
    run(times[1]);
  };
  el("jump-score").addEventListener("click",openScore);
  window.addEventListener("hashchange",()=>{
    if (location.hash==="#score") openScore();
  });
  play.addEventListener("click",()=>isPlaying?pause():run());
  el("reset").addEventListener("click",()=>run(0));
  seek.addEventListener("input",()=>{
    entered=true;
    t=Number(seek.value);
    pause();
    inspection=null;
    warmUp();
    render();
  });
  chapters.forEach((b,i)=>b.addEventListener("click",()=>run(times[i])));
  el("start-demo").addEventListener("click",event=>{
    event.preventDefault();
    player.scrollIntoView({block:"center",behavior:reduced.matches?"instant":"smooth"});
    run(0);
  });
  el("play-here").addEventListener("click",()=>watch(seconds(rounds[iteration].frames[selected])));
  el("watch").addEventListener("click",event=>{ event.preventDefault(); watch(0); });
  function watch(from) {
    pause();
    viewer.showModal();
    video.currentTime=from;
    video.play().catch(()=>{});
  }
  el("dismiss").addEventListener("click",()=>viewer.close());
  viewer.addEventListener("click",e=>{if (e.target===viewer) viewer.close();});
  viewer.addEventListener("close",()=>video.pause());
  document.addEventListener("visibilitychange",()=>{if(document.hidden){pause();video.pause();}});
  new IntersectionObserver(([entry])=>{
    if (entry.intersectionRatio>.48 && !entered && !reduced.matches && !viewer.open) run();
    else if (entry.intersectionRatio===0 && isPlaying && performance.now()-origin-t*1000> -100 && entered && !entry.isIntersecting) pause();
  },{threshold:[0,.5]}).observe(player);
  controls();
  render();
  if (location.hash==="#score") {
    entered=true;
    window.addEventListener("load",openScore,{once:true});
  }
})();
