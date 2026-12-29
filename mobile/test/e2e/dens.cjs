// Mattresses on the roofs (decision 330): you beside one, then asleep on it. PICK=0,1,.. which of the city's, ZOOM, DPR.
// node dens.cjs <webDir> <outPrefix> [hour] [w] [h]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, hour='13', w=1100, h=800] = process.argv.slice(2);
(async()=>{
 const srv=await serve(dir), b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await b.newPage({viewport:{width:+w,height:+h},deviceScaleFactor:+(process.env.DPR??1)}); p.on('pageerror',e=>console.log('ERR',e.message));
 const G=(f,a)=>p.evaluate(f,a), wait=ms=>p.waitForTimeout(ms);
 await p.goto(srv.url); await p.waitForFunction(()=>window.__game,null,{timeout:30000}); await wait(1000);
 await G(()=>window.__game.introDone()); await wait(400); await G(()=>window.__game.skipLineup()); await wait(400); await G(()=>window.__game.breakoutSkip());
 for(let i=0;i<40&&!(await G(()=>{const g=window.__game;return g.screen==='none'&&!g.breakout&&g.started;}));i++) await wait(300);
 for (const pick of (process.env.PICK??'0,1').split(',').map(Number)) {
 const info=await G(([hour,pick])=>{const g=window.__game,s=g.s,r=s.runner;const all=[];
  for(let i=0;i<window.__city.length;i++){const R=window.__roofs({...s,d:i});for(const n of R.dens)all.push({d:i,n,l:R.ladders.find(l=>l.island===n.island),h:R.h[n.cell.y*R.CW+n.cell.x]});}
  const q=all[(pick*7)%all.length]; s.d=q.d; g.closeControls?.(); g.skipTips(); g.tip=null; s.ping.next=1e9; s.leads=[]; s.wanted=0; s.rivals=[]; g.cues.dayPending=0; s.t=Math.floor(s.t/1440)*1440+hour*60; s.talk=null;
  s.hunters.forEach(h=>{h.pos={x:2,y:2};h.path=[];h.mode='patrol';h.blindUntil=1e9;h.district=(s.d+1)%4;});
  Object.assign(r,{current:null,idle:null,queue:[],path:[],sleep:null,pos:{...q.n.at,y:q.n.at.y+1},z:1,needs:{hunger:90,thirst:90,energy:30}}); g.zoom=+(process.env.ZOOM??g.zoom); g.setSpeed(1);
  return {...q,total:all.length};},[+hour,pick]);
 console.log(JSON.stringify(info)); await wait(+(process.env.W1??3500));
 await p.screenshot({path:`${out}-${pick}-stand.png`});
 await G(n=>{const g=window.__game,s=g.s;s.runner.queue=[{kind:'spot',spot:'den',verb:'sleep',dest:n.id,at:n.at}];},info.n);
 await wait(5000); console.log(await G(()=>JSON.stringify({sleep:window.__game.s.runner.sleep,e:window.__game.s.runner.needs.energy})));
 await p.screenshot({path:`${out}-${pick}-sleep.png`});
 }
 await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
