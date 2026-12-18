'use strict';
/* Emberfall Duel — an original head-to-head card duel vs an AI rival.
   Canvas 2D, procedural art, WebAudio synth. No network, no assets. */
const W = 1280, H = 800;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';

function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}
let seed = parseInt(params.get('seed')||'20261218',10)||20261218;
let rng = mulberry32(seed);
const rand=(a,b)=>a+rng()*(b-a);
const irand=(a,b)=>Math.floor(rand(a,b+1));
const choice=arr=>arr[Math.floor(rng()*arr.length)];
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

/* ---------------- Cards ---------------- */
const SUITS={
  flame:{name:'Flame',color:'#e8542f',light:'#ffb347',dark:'#5e1a0c'},
  wave:{name:'Wave',color:'#2f7fe8',light:'#7fd4ff',dark:'#0d2c56'},
  leaf:{name:'Leaf',color:'#3fae5a',light:'#a8e063',dark:'#123d1e'},
  star:{name:'Star',color:'#d9a521',light:'#ffe98a',dark:'#57400a'},
};
const CARDS={
  ember:{name:'Ember Bolt',suit:'flame',cost:1,type:'Spell',text:'Deal 3 damage.',kind:'damage',amt:3},
  lance:{name:'Flame Lance',suit:'flame',cost:2,type:'Spell',text:'Deal 5 damage.',kind:'damage',amt:5},
  meteor:{name:'Meteor Call',suit:'flame',cost:5,type:'Spell',text:'Deal 8 damage.',kind:'damage',amt:8},
  imp:{name:'Cinder Imp',suit:'flame',cost:1,type:'Ally',text:'A fiery spark.',kind:'ally',atk:2,hp:2},
  pyre:{name:'Pyre Nova',suit:'flame',cost:3,type:'Spell',text:'Deal 3 to all enemy allies, 2 to rival.',kind:'nova',amt:3},
  tide:{name:'Tide Guard',suit:'wave',cost:1,type:'Ally · Guard',text:'Guard. Strike it first.',kind:'ally',atk:1,hp:5,guard:true},
  rain:{name:'Healing Rain',suit:'wave',cost:2,type:'Spell',text:'Restore 5 life.',kind:'heal',amt:5},
  current:{name:'Deep Current',suit:'wave',cost:1,type:'Spell',text:'Draw 2 cards.',kind:'draw',amt:2},
  serpent:{name:'Wave Serpent',suit:'wave',cost:3,type:'Ally',text:'Rides the undertow.',kind:'ally',atk:4,hp:4},
  sprite:{name:'Thorn Sprite',suit:'leaf',cost:1,type:'Ally',text:'On play: rival gains Poison 2.',kind:'ally',atk:2,hp:3,poison:2},
  aegis:{name:'Bark Aegis',suit:'leaf',cost:2,type:'Spell',text:'Gain 7 shield.',kind:'shield',amt:7},
  venom:{name:'Venom Bloom',suit:'leaf',cost:2,type:'Spell',text:'Rival gains Poison 4.',kind:'poison',amt:4},
  elder:{name:'Grove Elder',suit:'leaf',cost:4,type:'Ally · Guard',text:'Guard. Older than the table.',kind:'ally',atk:5,hp:6,guard:true},
  spark:{name:'Star Spark',suit:'star',cost:0,type:'Spell',text:'Gain 1 energy. Draw 1.',kind:'spark',amt:1},
  insight:{name:'Astral Insight',suit:'star',cost:1,type:'Spell',text:'Draw 2. Gain 3 shield.',kind:'insight',amt:2},
  knight:{name:'Nova Knight',suit:'star',cost:3,type:'Ally',text:'Sworn to the star.',kind:'ally',atk:4,hp:5},
  hex:{name:'Weakening Hex',suit:'star',cost:2,type:'Spell',text:'Enemy allies get -2 attack. Rival loses 1 energy next turn.',kind:'hex',amt:2},
  blessing:{name:'Solar Blessing',suit:'star',cost:2,type:'Spell',text:'Restore 3 life. Gain 4 shield.',kind:'blessing',amt:3},
};
const DECK_RECIPE=['ember','ember','lance','imp','imp','pyre','tide','tide','rain','current','serpent','sprite','sprite','aegis','venom','elder','spark','insight','knight','hex','blessing','ember','tide','knight'];

/* ---------------- State ---------------- */
let uid=1;
function makeFighter(name,isAI){
  return {name,isAI,life:24,maxLife:24,shield:0,energy:3,maxEnergy:3,hand:[],deck:[],discard:[],board:[],poison:0,energyPenalty:0,fatigue:0};
}
let G=null;
function newGame(difficulty){
  rng=mulberry32(seed);
  G={screen:'play',difficulty:difficulty||'Normal',turn:1,phase:'player',banner:'Your turn',bannerT:2.2,
     player:makeFighter('You',false),ai:makeFighter('Kael, Ember Rival',true),
     log:[],floaters:[],particles:[],shake:0,selected:-1,selectedAlly:-1,hover:-1,hoverAlly:null,
     suitCounts:{},combo:0,comboBanner:'',comboT:0,help:false,muted:false,aiQueue:[],aiTimer:0,over:false,
     stats:{turns:1,damage:0,combos:0,played:0,taken:0},intent:'',time:0,lastPlayed:null,animCard:null};
  for(const f of [G.player,G.ai]){
    f.deck=shuffle(DECK_RECIPE.map(id=>({uid:uid++,id})));
    drawCards(f,5,true);
  }
  if(G.difficulty==='Hard'){G.ai.life=28;G.ai.maxLife=28;}
  if(G.difficulty==='Easy'){G.ai.life=20;G.ai.maxLife=20;}
  log('Duel begins. First to reduce the rival to 0 life wins.');
  log('Combo: play 2+ cards of one suit in a turn for bonuses.');
  updateIntent();
}
function log(s){G.log.push(s);if(G.log.length>7)G.log.shift();}
function drawCards(f,n,silent){
  for(let i=0;i<n;i++){
    if(f.hand.length>=7){log(f.name+' hand is full.');return;}
    if(!f.deck.length){
      // Empty deck = escalating fatigue; the discard pile never reshuffles.
      f.fatigue++;damageFighter(f,f.fatigue,null,'fatigue');
      log(f.name+' deck is empty — '+f.fatigue+' fatigue damage!');
      continue;
    }
    f.hand.push(f.deck.pop());
  }
}
function floater(x,y,text,color,big){G.floaters.push({x,y,text,color:color||'#fff',t:0,big:!!big});}
function burst(x,y,color,n){for(let i=0;i<(n||18);i++)G.particles.push({x,y,vx:rand(-160,160),vy:rand(-190,40),t:0,life:rand(.4,1),color,r:rand(2,5)});}
function damageFighter(f,amt,src,label){
  if(amt<=0||G.over)return 0;
  const absorbed=Math.min(f.shield,amt);f.shield-=absorbed;
  const dealt=amt-absorbed;f.life-=dealt;
  if(f===G.ai)G.stats.damage+=dealt; else G.stats.taken+=dealt;
  const p=f===G.ai?{x:640,y:78}:{x:640,y:512};
  floater(p.x+rand(-30,30),p.y,'-'+amt+(absorbed?' (shield)':''),absorbed&&!dealt?'#7fd4ff':'#ff5a4e',amt>=5);
  burst(p.x,p.y,'#ff7a4e',amt>=5?30:14);
  if(amt>=5)G.shake=Math.max(G.shake,9);
  sfx('hit');
  checkEnd();
  return dealt;
}
function healFighter(f,amt){const before=f.life;f.life=Math.min(f.maxLife,f.life+amt);const got=f.life-before;if(got>0){floater(640,f===G.ai?78:512,'+'+got+' life','#7be495',false);burst(640,f===G.ai?78:512,'#7be495',16);}return got;}
function gainShield(f,amt){f.shield+=amt;floater(700,f===G.ai?78:512,'+'+amt+' shield','#7fd4ff',false);sfx('shield');}
function checkEnd(){
  if(G.over)return;
  if(G.ai.life<=0){G.over=true;G.screen='win';G.banner='VICTORY';sfx('win');burst(640,360,'#ffe98a',90);}
  else if(G.player.life<=0){G.over=true;G.screen='loss';G.banner='DEFEAT';sfx('lose');}
}
function updateIntent(){
  const ai=G.ai;const ready=ai.board.reduce((s,a)=>s+Math.max(0,a.atk),0);
  const playable=ai.hand.filter(c=>CARDS[c.id].cost<=ai.maxEnergy).length;
  if(ai.life<=7)G.intent='Intent: Kael is cornered — expect shield or healing.';
  else if(ready>=5)G.intent='Intent: Kael\'s allies threaten '+ready+' damage next turn.';
  else if(playable>=3)G.intent='Intent: Kael holds '+playable+' playable cards — a big turn brews.';
  else G.intent='Intent: Kael is gathering strength. Strike now.';
}

/* ---------------- Playing cards ---------------- */
function canPlay(f,card){const d=CARDS[card.id];return f.energy>=d.cost && (d.kind!=='ally'||f.board.length<4);}
function playCard(f,handIdx,targetAlly){
  const card=f.hand[handIdx];if(!card)return false;
  const d=CARDS[card.id];const foe=f===G.player?G.ai:G.player;
  if(!canPlay(f,card)){if(f===G.player)log('Not enough energy — or board is full (max 4 allies).');return false;}
  f.energy-=d.cost;f.hand.splice(handIdx,1);f.discard.push(card);
  if(f===G.player){G.stats.played++;G.selected=-1;}
  G.lastPlayed={id:card.id,by:f.name,t:0};
  log(f.name+' plays '+d.name+' ('+d.cost+' energy).');
  sfx('play');
  const cx=f===G.player?640:640, cy=f===G.player?470:250;
  burst(cx,cy,SUITS[d.suit].light,20);
  switch(d.kind){
    case 'damage':
      if(targetAlly){hitAlly(foe,targetAlly,d.amt,f);}else damageFighter(foe,d.amt,f);
      break;
    case 'nova':
      [...foe.board].forEach(a=>hitAlly(foe,a,d.amt,f));damageFighter(foe,2,f);break;
    case 'heal':healFighter(f,d.amt);break;
    case 'shield':gainShield(f,d.amt);break;
    case 'draw':drawCards(f,d.amt);break;
    case 'poison':foe.poison+=d.amt;floater(640,foe===G.ai?78:512,'Poison +'+d.amt,'#a8e063',true);log(foe.name+' is poisoned ('+foe.poison+' stacks).');break;
    case 'spark':f.energy+=1;drawCards(f,1);break;
    case 'insight':drawCards(f,2);gainShield(f,3);break;
    case 'blessing':healFighter(f,3);gainShield(f,4);break;
    case 'hex':foe.board.forEach(a=>a.atk=Math.max(0,a.atk-2));foe.energyPenalty+=1;log('Hex! Enemy allies weakened, energy drained.');break;
    case 'ally':{
      const ally={uid:uid++,id:card.id,atk:d.atk,hp:d.hp,maxHp:d.hp,guard:!!d.guard,ready:false};
      f.board.push(ally);
      if(d.poison){foe.poison+=d.poison;log(d.name+' stings: Poison +'+d.poison+'.');}
      break;}
  }
  // Combo tracking for the human (and mirrored for AI flavour)
  if(f===G.player){
    G.suitCounts[d.suit]=(G.suitCounts[d.suit]||0)+1;
    const n=G.suitCounts[d.suit];
    if(n>=2){
      G.combo=n;G.stats.combos++;
      if(n===2){gainShield(f,3);G.comboBanner='COMBO x2  '+SUITS[d.suit].name+' — +3 shield';}
      else if(n===3){damageFighter(foe,3,f);G.comboBanner='COMBO x3  '+SUITS[d.suit].name+' — 3 bonus damage!';}
      else{healFighter(f,3);damageFighter(foe,2,f);G.comboBanner='COMBO x'+n+'  '+SUITS[d.suit].name+' — heal 3, deal 2!';}
      G.comboT=2.6;log(G.comboBanner);burst(640,400,SUITS[d.suit].light,36);sfx('combo');
    }
  }
  checkEnd();updateIntent();
  return true;
}
function hitAlly(owner,ally,amt,src){
  ally.hp-=amt;floater(ally._x||640,ally._y||300,'-'+amt,'#ff5a4e',amt>=4);burst(ally._x||640,ally._y||300,'#ffb347',16);sfx('hit');
  if(ally.hp<=0){owner.board=owner.board.filter(a=>a!==ally);log(CARDS[ally.id].name+' is destroyed.');burst(ally._x||640,ally._y||300,'#ffffff',30);}
}
function allyAttack(f,ally,targetAlly){
  const foe=f===G.player?G.ai:G.player;
  if(!ally.ready||ally.atk<=0)return false;
  const guards=foe.board.filter(a=>a.guard);
  if(guards.length&&!targetAlly){if(f===G.player)log('A Guard ally blocks the way — attack it first.');return false;}
  if(guards.length&&targetAlly&&!targetAlly.guard){if(f===G.player)log('Guard must be attacked first.');return false;}
  ally.ready=false;ally.lunge=1;
  log(f.name+'\'s '+CARDS[ally.id].name+' attacks for '+ally.atk+'.');
  if(targetAlly){const back=targetAlly.atk;hitAlly(foe,targetAlly,ally.atk,f);if(back>0)hitAlly(f,ally,back,foe);}
  else damageFighter(foe,ally.atk,f);
  if(f===G.player)G.selectedAlly=-1;
  checkEnd();updateIntent();
  return true;
}
function startTurn(f){
  f.maxEnergy=clamp(3+Math.floor((G.turn-1)/2),3,6);
  f.energy=Math.max(0,f.maxEnergy-f.energyPenalty);f.energyPenalty=0;
  f.board.forEach(a=>a.ready=true);
  if(f.poison>0){log(f.name+' takes '+f.poison+' poison damage.');damageFighter(f,f.poison,null,'poison');f.poison=Math.max(0,f.poison-1);}
  drawCards(f,1);
}
function endPlayerTurn(){
  if(G.phase!=='player'||G.over)return;
  G.phase='ai';G.banner='Kael\'s turn';G.bannerT=1.6;G.selected=-1;G.selectedAlly=-1;
  G.suitCounts={};G.combo=0;
  log('— Kael\'s turn —');
  startTurn(G.ai);
  G.aiQueue=planAI();G.aiTimer=0.9;
}
function planAI(){
  const ai=G.ai,steps=[];
  // Simulate greedily on a snapshot of hand indices by id
  const sim={energy:ai.energy,board:ai.board.length,life:ai.life};
  const hand=ai.hand.map((c,i)=>({i,id:c.id}));
  let guard=0;
  while(guard++<8){
    const playable=hand.filter(h=>{const d=CARDS[h.id];return d.cost<=sim.energy&&(d.kind!=='ally'||sim.board<4);});
    if(!playable.length)break;
    playable.sort((a,b)=>aiCardValue(b.id,sim)-aiCardValue(a.id,sim));
    const pick=playable[0];const d=CARDS[pick.id];
    if(aiCardValue(pick.id,sim)<-2)break;
    steps.push({type:'card',uid:ai.hand[pick.i].uid});
    sim.energy-=d.cost;if(d.kind==='ally')sim.board++;
    if(d.kind==='heal'||d.kind==='blessing')sim.life+=4;
    hand.splice(hand.indexOf(pick),1);
  }
  steps.push({type:'attack'});
  steps.push({type:'end'});
  return steps;
}
function aiCardValue(id,sim){
  const d=CARDS[id];let v=d.cost*2;
  if(d.kind==='ally')v+=d.atk+d.hp;
  if(d.kind==='damage')v+=d.amt*1.4;
  if(d.kind==='heal')v+=sim.life<=10?9:-3;
  if(d.kind==='shield')v+=sim.life<=12?7:2;
  if(d.kind==='poison')v+=5;
  if(d.kind==='draw'||d.kind==='insight'||d.kind==='spark')v+=4;
  if(d.kind==='nova')v+=G.player.board.length*3;
  if(d.kind==='hex')v+=G.player.board.length*2;
  if(d.kind==='blessing')v+=sim.life<=12?8:3;
  return v;
}
function runAIStep(){
  const step=G.aiQueue.shift();if(!step)return;
  const ai=G.ai;
  if(step.type==='card'){
    const idx=ai.hand.findIndex(c=>c.uid===step.uid);
    if(idx>=0){
      const d=CARDS[ai.hand[idx].id];
      let target=null;
      if(d.kind==='damage'&&G.player.board.length){
        const killable=G.player.board.filter(a=>a.hp<=d.amt).sort((a,b)=>b.atk-a.atk)[0];
        const guardAlly=G.player.board.find(a=>a.guard);
        if(killable&&(killable.atk>=3||guardAlly===killable))target=killable;
        else if(guardAlly&&d.amt>=guardAlly.hp)target=guardAlly;
      }
      playCard(ai,idx,target);
    }
  }else if(step.type==='attack'){
    for(const ally of [...ai.board]){
      if(G.over)break;
      if(!ally.ready||ally.atk<=0)continue;
      const guards=G.player.board.filter(a=>a.guard);
      let target=null;
      if(guards.length)target=guards[0];
      else{
        const threat=G.player.board.filter(a=>a.atk>=4&&a.hp<=ally.atk)[0];
        if(threat&&G.player.life>ally.atk+4)target=threat;
      }
      allyAttack(ai,ally,target);
    }
  }else if(step.type==='end'){
    if(G.over)return;
    G.turn++;G.stats.turns=G.turn;G.phase='player';G.banner='Your turn — Round '+G.turn;G.bannerT=1.8;
    startTurn(G.player);
    log('— Your turn (round '+G.turn+', energy '+G.player.energy+') —');
    updateIntent();
  }
}

/* ---------------- Audio ---------------- */
let AC=null;
function sfx(kind){
  if(!G||G.muted)return;
  try{
    if(!AC)AC=new (window.AudioContext||window.webkitAudioContext)();
    if(AC.state==='suspended')AC.resume();
    const notes={play:[440,660],hit:[180,90],shield:[520,780],combo:[660,880,1320],win:[523,659,784,1046],lose:[392,330,262,196]}[kind]||[440];
    notes.forEach((fq,i)=>{
      const o=AC.createOscillator(),g=AC.createGain();
      o.type=kind==='hit'?'sawtooth':'triangle';o.frequency.value=fq;
      const t=AC.currentTime+i*0.09;
      g.gain.setValueAtTime(0.12,t);g.gain.exponentialRampToValueAtTime(0.001,t+0.22);
      o.connect(g).connect(AC.destination);o.start(t);o.stop(t+0.25);
    });
  }catch(e){/* audio optional */}
}

/* ---------------- Drawing helpers ---------------- */
function rr(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
function text(s,x,y,size,color,align,weight){ctx.fillStyle=color;ctx.font=(weight||'700')+' '+size+'px Georgia, "Times New Roman", serif';ctx.textAlign=align||'center';ctx.textBaseline='middle';ctx.fillText(s,x,y);}
function wrap(s,x,y,maxW,size,color,lh){
  ctx.font='600 '+size+'px Georgia, serif';ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';
  const words=s.split(' ');let line='',yy=y;
  for(const w of words){const test=line?line+' '+w:w;if(ctx.measureText(test).width>maxW&&line){ctx.fillText(line,x,yy);yy+=lh;line=w;}else line=test;}
  if(line)ctx.fillText(line,x,yy);
  return yy;
}
function drawSuit(suit,x,y,s,color){
  ctx.save();ctx.translate(x,y);ctx.fillStyle=color;ctx.strokeStyle=color;
  if(suit==='flame'){
    ctx.beginPath();ctx.moveTo(0,-s);ctx.bezierCurveTo(s*.75,-s*.25,s*.55,s*.45,0,s);ctx.bezierCurveTo(-s*.55,s*.45,-s*.75,-s*.25,0,-s);ctx.fill();
    ctx.fillStyle='rgba(255,255,255,.75)';ctx.beginPath();ctx.moveTo(0,-s*.25);ctx.bezierCurveTo(s*.35,s*.15,s*.25,s*.6,0,s*.8);ctx.bezierCurveTo(-s*.25,s*.6,-s*.35,s*.15,0,-s*.25);ctx.fill();
  }else if(suit==='wave'){
    ctx.lineWidth=s*.32;ctx.lineCap='round';
    for(const dy of [-s*.45,0,s*.45]){ctx.beginPath();ctx.moveTo(-s,dy);ctx.bezierCurveTo(-s*.4,dy-s*.55,s*.4,dy+s*.55,s,dy);ctx.stroke();}
  }else if(suit==='leaf'){
    ctx.beginPath();ctx.moveTo(0,-s);ctx.bezierCurveTo(s,s*-.4,s*.7,s*.7,0,s);ctx.bezierCurveTo(-s*.7,s*.7,-s,s*-.4,0,-s);ctx.fill();
    ctx.strokeStyle='rgba(0,0,0,.35)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-s*.8);ctx.lineTo(0,s*.85);ctx.stroke();
  }else{
    ctx.beginPath();
    for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?s*.45:s;const px=Math.cos(a)*r,py=Math.sin(a)*r;i?ctx.lineTo(px,py):ctx.moveTo(px,py);}
    ctx.closePath();ctx.fill();
  }
  ctx.restore();
}
function drawArt(d,x,y,w,h){
  const s=SUITS[d.suit];
  const g=ctx.createLinearGradient(x,y,x,y+h);g.addColorStop(0,s.dark);g.addColorStop(.55,s.color);g.addColorStop(1,s.dark);
  ctx.fillStyle=g;rr(x,y,w,h,8);ctx.fill();
  ctx.save();rr(x,y,w,h,8);ctx.clip();
  // procedural rays / hills / bubbles per suit
  ctx.globalAlpha=.28;ctx.fillStyle='#ffffff';
  const seedR=mulberry32(d.name.length*131+d.cost*17);
  for(let i=0;i<14;i++){ctx.beginPath();ctx.arc(x+seedR()*w,y+seedR()*h,2+seedR()*7,0,7);ctx.fill();}
  ctx.globalAlpha=.35;ctx.fillStyle='#000';
  ctx.beginPath();ctx.moveTo(x,y+h);ctx.quadraticCurveTo(x+w*.3,y+h*.55,x+w*.55,y+h);ctx.quadraticCurveTo(x+w*.8,y+h*.7,x+w,y+h);ctx.closePath();ctx.fill();
  ctx.restore();
  drawSuit(d.suit,x+w/2,y+h/2,Math.min(w,h)*.34,s.light);
  ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=1.5;rr(x,y,w,h,8);ctx.stroke();
}
function drawCard(id,x,y,w,h,opts){
  opts=opts||{};const d=CARDS[id],s=SUITS[d.suit];
  ctx.save();
  if(opts.lift)ctx.translate(0,-opts.lift);
  if(opts.dy)ctx.translate(0,opts.dy);
  if(opts.angle){ctx.translate(x+w/2,y+h/2);ctx.rotate(opts.angle);ctx.translate(-x-w/2,-y-h/2);}
  ctx.shadowColor='rgba(0,0,0,.55)';ctx.shadowBlur=opts.hover?22:10;ctx.shadowOffsetY=6;
  const body=ctx.createLinearGradient(x,y,x,y+h);body.addColorStop(0,'#fdf6e3');body.addColorStop(1,'#e8d9b0');
  ctx.fillStyle=body;rr(x,y,w,h,12);ctx.fill();
  ctx.shadowBlur=0;ctx.shadowOffsetY=0;
  ctx.lineWidth=opts.selected?4:2.5;ctx.strokeStyle=opts.selected?'#ffe98a':(opts.comboReady?'#2ecc71':s.color);rr(x,y,w,h,12);ctx.stroke();
  ctx.lineWidth=1;ctx.strokeStyle='rgba(90,60,20,.5)';rr(x+5,y+5,w-10,h-10,9);ctx.stroke();
  if(opts.dim){ctx.fillStyle='rgba(20,20,30,.45)';rr(x,y,w,h,12);ctx.fill();}
  // cost gem
  const cr=Math.max(15,w*.13);
  ctx.beginPath();ctx.arc(x+cr+4,y+cr+4,cr,0,7);
  const cg=ctx.createRadialGradient(x+cr,y+cr,2,x+cr,y+cr,cr);cg.addColorStop(0,'#bfe9ff');cg.addColorStop(1,'#1463c8');
  ctx.fillStyle=cg;ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#eaf7ff';ctx.stroke();
  text(String(d.cost),x+cr+4,y+cr+5,cr*1.15,'#ffffff');
  drawSuit(d.suit,x+w-cr-2,y+cr+4,cr*.72,s.color);
  const nameSize=w>150?19:(w>115?16:14);
  text(d.name,x+w/2,y+cr*2+16,nameSize,'#2b1d08');
  const compact=h<150;
  const artY=compact?y+50:y+cr*2+28, artH=compact?30:h*.32;
  drawArt(d,x+10,artY,w-20,artH);
  if(compact&&d.kind==='ally'){
    text(d.guard?'GUARD':s.name,x+w/2,y+h-38,12,d.guard?'#7d6608':'#6b5320');
  }else{
    text(d.type+' · '+s.name,x+w/2,artY+artH+13,Math.max(11,w*.085),'#6b5320');
  }
  // Compact board/showcase allies skip flavour text so atk/hp badges stay clean.
  if(!(d.kind==='ally'&&h<190)){
    wrap(d.text,x+w/2,artY+artH+34,d.kind==='ally'?w-58:w-18,Math.max(11.5,w*.088),'#3a2a10',Math.max(14,w*.105));
  }
  if(d.kind==='ally'){
    const atk=opts.atk!=null?opts.atk:d.atk,hp=opts.hp!=null?opts.hp:d.hp;
    // attack sword badge
    ctx.beginPath();ctx.arc(x+20,y+h-20,17,0,7);ctx.fillStyle='#c0392b';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#ffd9d0';ctx.stroke();
    text(String(atk),x+20,y+h-19,20,'#fff');
    ctx.beginPath();ctx.arc(x+w-20,y+h-20,17,0,7);ctx.fillStyle=hp<d.hp?'#e67e22':'#1e8449';ctx.fill();ctx.strokeStyle='#d5f5e3';ctx.stroke();
    text(String(hp),x+w-20,y+h-19,20,'#fff');
    if(d.guard&&h>=150)text('GUARD',x+w/2,y+h-20,12,'#7d6608');
  }
  ctx.restore();
}
function drawCardBack(x,y,w,h,angle){
  ctx.save();ctx.translate(x+w/2,y+h/2);ctx.rotate(angle||0);ctx.translate(-w/2,-h/2);
  ctx.shadowColor='rgba(0,0,0,.5)';ctx.shadowBlur=8;ctx.shadowOffsetY=4;
  const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,'#4a235a');g.addColorStop(1,'#1b1035');
  ctx.fillStyle=g;rr(0,0,w,h,10);ctx.fill();ctx.shadowBlur=0;
  ctx.lineWidth=2;ctx.strokeStyle='#c9a227';rr(0,0,w,h,10);ctx.stroke();
  ctx.lineWidth=1;rr(6,6,w-12,h-12,7);ctx.stroke();
  drawSuit('star',w/2,h/2,w*.26,'#e8c766');
  drawSuit('flame',w/2,h*.22,w*.13,'#e8542f');
  ctx.restore();
}
function drawLifeOrb(f,x,y,label){
  const r=34;
  ctx.beginPath();ctx.arc(x,y,r,0,7);
  const g=ctx.createRadialGradient(x-10,y-12,4,x,y,r);
  const frac=clamp(f.life/f.maxLife,0,1);
  g.addColorStop(0,frac>.35?'#ff9d8a':'#ffb3ab');g.addColorStop(1,frac>.35?'#a93226':'#641e16');
  ctx.fillStyle=g;ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='#f5cba7';ctx.stroke();
  text(String(Math.max(0,f.life)),x,y-4,30,'#fff');
  text('/ '+f.maxLife,x,y+17,12,'#ffd9d0');
  text(label,x,y+r+15,15,'#f7ead0');
  if(f.shield>0){
    ctx.beginPath();ctx.arc(x+r-2,y-r+6,16,0,7);ctx.fillStyle='#2471a3';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#aed6f1';ctx.stroke();
    text(String(f.shield),x+r-2,y-r+7,17,'#fff');
    text('shield',x+r+16,y-r+7,12,'#aed6f1','left');
  }
  if(f.poison>0)text('Poison '+f.poison,x,y+r+34,13,'#a8e063');
}
function drawEnergy(f,x,y){
  text('ENERGY',x,y-20,12,'#aed6f1');
  for(let i=0;i<Math.max(f.maxEnergy,f.energy);i++){
    const cx=x-(Math.max(f.maxEnergy,f.energy)-1)*17+i*34;
    ctx.save();ctx.translate(cx,y);ctx.rotate(Math.PI/4);
    ctx.fillStyle=i<f.energy?'#5dade2':'rgba(255,255,255,.14)';
    ctx.strokeStyle='#aed6f1';ctx.lineWidth=1.5;
    rr(-10,-10,20,20,4);ctx.fill();ctx.stroke();ctx.restore();
  }
  text(f.energy+' / '+f.maxEnergy,x,y+24,14,'#d6eaf8');
}
function drawPile(label,count,x,y,color){
  drawCardBack(x-26,y-38,52,76,0);
  ctx.beginPath();ctx.arc(x+24,y+34,15,0,7);ctx.fillStyle=color;ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#fff';ctx.stroke();
  text(String(count),x+24,y+35,16,'#fff');
  text(label,x,y+58,12,'#d8cfae');
}
function button(id,x,y,w,h,label,fill,txtColor){
  hitboxes.push({id,x,y,w,h});
  ctx.save();ctx.shadowColor='rgba(0,0,0,.45)';ctx.shadowBlur=8;ctx.shadowOffsetY=3;
  ctx.fillStyle=fill;rr(x,y,w,h,10);ctx.fill();ctx.shadowBlur=0;ctx.shadowOffsetY=0;ctx.shadowColor='transparent';
  ctx.lineWidth=2;ctx.strokeStyle='rgba(255,255,255,.55)';rr(x,y,w,h,10);ctx.stroke();
  text(label,x+w/2,y+h/2+1,Math.min(20,h*.42),txtColor||'#fff');
  ctx.restore();
}

/* ---------------- Scene ---------------- */
let hitboxes=[];
let embers=[];
for(let i=0;i<70;i++)embers.push({x:Math.random()*W,y:Math.random()*H,r:Math.random()*2.4+.6,s:Math.random()*.35+.08,ph:Math.random()*7});
function drawTable(){
  const g=ctx.createRadialGradient(640,400,120,640,400,780);
  g.addColorStop(0,'#2e5d4b');g.addColorStop(.55,'#1e4234');g.addColorStop(1,'#0d241c');
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  // felt rings
  ctx.strokeStyle='rgba(255,235,190,.10)';ctx.lineWidth=2;
  for(const r of [150,240,340]){ctx.beginPath();ctx.ellipse(640,400,r*1.7,r,0,0,7);ctx.stroke();}
  drawSuit('star',640,400,42,'rgba(255,233,138,.13)');
  // lanterns
  for(const lx of [70,1210]){
    const lg=ctx.createRadialGradient(lx,120,4,lx,120,120);
    lg.addColorStop(0,'rgba(255,190,90,.5)');lg.addColorStop(1,'rgba(255,190,90,0)');
    ctx.fillStyle=lg;ctx.beginPath();ctx.arc(lx,120,120,0,7);ctx.fill();
    ctx.fillStyle='#3a2410';rr(lx-16,84,32,64,12);ctx.fill();
    ctx.fillStyle='#ffca7a';rr(lx-10,94,20,44,9);ctx.fill();
    drawSuit('flame',lx,116,11,'#e8542f');
  }
  // embers
  for(const e of embers){
    e.y-=e.s;e.x+=Math.sin(G.time+e.ph)*.25;
    if(e.y<-4){e.y=H+4;e.x=Math.random()*W;}
    ctx.globalAlpha=.35+.3*Math.sin(G.time*2+e.ph);
    ctx.fillStyle='#ffca7a';ctx.beginPath();ctx.arc(e.x,e.y,e.r,0,7);ctx.fill();
  }
  ctx.globalAlpha=1;
  const v=ctx.createRadialGradient(640,400,420,640,400,900);
  v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(0,0,0,.5)');
  ctx.fillStyle=v;ctx.fillRect(0,0,W,H);
}
function allyPos(side,i,count){
  const spacing=132,startX=640-(count-1)*spacing/2;
  return {x:startX+i*spacing-56,y:side==='ai'?186:356};
}
function handPos(i,count){
  const spacing=count>6?118:132,startX=640-(count-1)*spacing/2;
  return {x:startX+i*spacing-69,y:588,angle:(i-(count-1)/2)*0.035};
}
function drawPlay(){
  drawTable();
  const P=G.player,A=G.ai;
  // top banner
  ctx.fillStyle='rgba(10,16,26,.72)';rr(390,10,500,44,12);ctx.fill();
  ctx.strokeStyle='rgba(255,233,138,.5)';ctx.lineWidth=1.5;rr(390,10,500,44,12);ctx.stroke();
  text((G.phase==='player'?'YOUR TURN':'KAEL\'S TURN')+'  ·  ROUND '+G.turn,640,33,21,'#ffe98a');
  // opponent hand backs
  const n=A.hand.length;
  for(let i=0;i<n;i++){
    const x=640-(n-1)*30+i*60-27;
    drawCardBack(x,56,54,76,(i-(n-1)/2)*0.05);
  }
  text('Kael\'s hand: '+n+' cards',640,140,12,'rgba(232,220,192,.85)');
  drawLifeOrb(A,282,104,'KAEL · RIVAL');
  drawEnergy(A,980,96);
  drawPile('Kael deck',A.deck.length,1130,104,'#7d3c98');
  drawPile('Discard',A.discard.length,150,104,'#616a6b');
  // intent
  ctx.fillStyle='rgba(10,16,26,.66)';rr(370,150,540,28,9);ctx.fill();
  text(G.intent,640,165,15,'#f9e7b2');
  // boards (enemy row above the combo strip, your row below it)
  A.board.forEach((a,i)=>{
    const p=allyPos('ai',i,A.board.length);a._x=p.x+56;a._y=p.y+58;
    const targetable=G.selected>=0&&CARDS[P.hand[G.selected].id].kind==='damage'||G.selectedAlly>=0;
    drawCard(a.id,p.x,p.y,112,128,{atk:a.atk,hp:a.hp,selected:!!targetable,dim:false,dy:(a.lunge||0)*14});
    if(a.ready)text('READY',p.x+56,p.y+138,11,'#ffb3ab');
  });
  if(!A.board.length)text('(no allies yet)',640,238,14,'rgba(255,255,255,.4)');
  if(G.comboT<=0&&G.bannerT<=0)text('— Your allies (click a READY ally, then a target) —',640,340,13,'rgba(255,255,255,.65)');
  P.board.forEach((a,i)=>{
    const p=allyPos('player',i,P.board.length);a._x=p.x+56;a._y=p.y+58;
    drawCard(a.id,p.x,p.y,112,128,{atk:a.atk,hp:a.hp,selected:G.selectedAlly===i,lift:G.selectedAlly===i?8:0,dy:-(a.lunge||0)*14});
    text(a.ready?'READY':'resting',p.x+56,p.y+140,12,a.ready?'#7be495':'rgba(255,255,255,.45)');
    hitboxes.push({id:'ally',index:i,x:p.x,y:p.y,w:112,h:128});
  });
  if(!P.board.length)text('(summon allies from your hand — they attack from next turn)',640,420,14,'rgba(255,255,255,.4)');
  // player status row
  drawLifeOrb(P,282,512,'YOU');
  drawEnergy(P,980,500);
  drawPile('Your deck',P.deck.length,1130,512,'#2471a3');
  drawPile('Discard',P.discard.length,150,512,'#616a6b');
  // combo meter
  const suits=Object.entries(G.suitCounts).filter(([,v])=>v>0);
  ctx.fillStyle='rgba(10,16,26,.72)';rr(24,586,206,82,12);ctx.fill();
  ctx.strokeStyle='rgba(255,233,138,.45)';rr(24,586,206,82,12);ctx.stroke();
  text('COMBO METER',127,606,14,'#ffe98a');
  if(suits.length){
    suits.slice(0,2).forEach(([suit,v],i)=>{
      drawSuit(suit,52,634+i*22,11,SUITS[suit].light);
      text(SUITS[suit].name+' x'+v+(v>=2?'  BONUS!':'  (one more!)'),142,634+i*22,14,v>=2?'#7be495':'#f7ead0');
    });
  }else{
    text('Play 2 cards of one suit',127,632,13,'#d8cfae');
    text('in a turn for a bonus',127,652,13,'#d8cfae');
  }
  // log
  ctx.fillStyle='rgba(10,16,26,.66)';rr(28,210,238,150,12);ctx.fill();
  text('COMBAT LOG',147,230,13,'#ffe98a');
  ctx.font='600 12.5px Georgia, serif';ctx.textAlign='left';
  G.log.slice(-6).forEach((line,i)=>{
    ctx.fillStyle=i===G.log.slice(-6).length-1?'#ffffff':'rgba(240,235,215,.75)';
    // simple truncation to panel
    let s=line;while(ctx.measureText(s).width>222&&s.length>4)s=s.slice(0,-2);
    if(s!==line)s=s.trim()+'…';
    ctx.fillText(s,40,252+i*18);
  });
  // help / mute / end turn
  button('help',978,150,112,36,'? Help (H)','#34495e');
  button('mute',978,194,112,36,G.muted?'Sound: OFF':'Sound: ON','#34495e');
  if(G.phase==='player'&&!G.over)button('end',1032,560,190,62,'END TURN  (E)','#b7950b','#1a1206');
  else{ctx.fillStyle='rgba(10,16,26,.7)';rr(1032,560,190,62,10);ctx.fill();text('Kael is thinking…',1127,592,16,'#f9e7b2');}
  text('Keys 1–7 · Enter play',1127,642,12,'rgba(255,255,255,.65)');
  text('E end · H help · M mute',1127,662,12,'rgba(255,255,255,.65)');
  // last played / hover preview
  const previewIdx=G.hover>=0?G.hover:G.selected;
  if(previewIdx>=0&&P.hand[previewIdx]){
    drawCard(P.hand[previewIdx].id,1058,256,164,210,{hover:true});
    text('PREVIEW',1140,244,12,'#ffe98a');
  }else if(G.lastPlayed){
    drawCard(G.lastPlayed.id,1066,266,148,190,{});
    text('LAST PLAYED by '+G.lastPlayed.by,1140,254,12,'#ffe98a');
  }
  // hand
  P.hand.forEach((c,i)=>{
    const p=handPos(i,P.hand.length);
    const d=CARDS[c.id];const affordable=G.phase==='player'&&canPlay(P,c);
    const lift=G.hover===i?34:(G.selected===i?26:0);
    const comboReady=affordable&&(G.suitCounts[d.suit]||0)===1;
    drawCard(c.id,p.x,p.y,138,196,{angle:p.angle,lift,selected:G.selected===i,hover:G.hover===i,dim:!affordable,comboReady});
    if(comboReady)text('COMBO?',p.x+69,p.y-12-lift,13,'#2ecc71');
    text(String(i+1),p.x+69,p.y+208-lift,13,'rgba(255,255,255,.8)');
    hitboxes.push({id:'hand',index:i,x:p.x,y:p.y-lift,w:138,h:196});
  });
  if(G.selected>=0&&P.hand[G.selected]){
    const d=CARDS[P.hand[G.selected].id];
    ctx.fillStyle='rgba(10,16,26,.82)';rr(380,540,560,36,10);ctx.fill();
    text(d.kind==='damage'?'Click Kael or an enemy ally to strike — or click the card again for Kael.':'Click the card again (or press Enter) to play '+d.name+'.',640,559,15,'#ffe98a');
  }
  // banners
  if(G.comboT>0){
    ctx.fillStyle='rgba(90,40,0,.94)';rr(330,316,620,36,12);ctx.fill();
    ctx.lineWidth=2.5;ctx.strokeStyle='#ffe98a';rr(330,316,620,36,12);ctx.stroke();
    text(G.comboBanner,640,335,22,'#ffe98a');
  }else if(G.bannerT>0){
    ctx.globalAlpha=clamp(G.bannerT,0,1);
    text(G.banner,640,334,28,'#ffffff');
    ctx.globalAlpha=1;
  }
  drawFx();
  if(G.help)drawHelp();
}
function drawFx(){
  for(const p of G.particles){ctx.globalAlpha=1-p.t/p.life;ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,7);ctx.fill();}
  ctx.globalAlpha=1;
  for(const f of G.floaters){
    ctx.globalAlpha=clamp(1.4-f.t,0,1);
    text(f.text,f.x,f.y-f.t*55,f.big?34:24,f.color);
  }
  ctx.globalAlpha=1;
}
function drawHelp(){
  ctx.fillStyle='rgba(5,8,14,.86)';ctx.fillRect(0,0,W,H);
  ctx.fillStyle='#fdf6e3';rr(290,110,700,580,18);ctx.fill();
  ctx.lineWidth=3;ctx.strokeStyle='#c9a227';rr(290,110,700,580,18);ctx.stroke();
  text('HOW TO PLAY',640,158,34,'#2b1d08');
  const lines=[
    'You and Kael each start with 24 life. Reduce Kael to 0.',
    'Energy refills each turn: 3, rising to 6 as rounds pass.',
    'Click a card to select it. Damage cards then click a target',
    '(Kael or an enemy ally). Other cards: click again / Enter.',
    'Allies rest the turn they arrive, then click a READY ally',
    'and click Kael or an enemy ally to attack. Guard allies',
    'must be attacked first. Poison ticks at turn start.',
    'COMBO: play 2+ cards of the same suit in one turn —',
    'x2 grants shield, x3 bonus damage, x4+ heal and damage.',
    'Empty deck? Escalating fatigue damage — finish the duel!',
    'Keys: 1–7 select · Enter play · E end turn · H help · M mute.',
  ];
  lines.forEach((l,i)=>text(l,640,205+i*34,19,'#3a2a10'));
  button('closehelp',540,612,200,52,'CLOSE  (H)','#7d3c14');
}
function drawTitle(){
  drawTable();
  // fanned showcase cards
  const showcase=['meteor','elder','knight','serpent','lance'];
  showcase.forEach((id,i)=>{
    drawCard(id,640+(i-2)*132-59,614-Math.abs(i-2)*10,118,164,{angle:(i-2)*0.07});
  });
  text('EMBERFALL',640,118,84,'#ffe98a');
  text('D U E L',640,178,44,'#ffffff');
  text('A head-to-head card duel against Kael, the Ember Rival.',640,224,22,'#f7ead0');
  text('Allies, poison, guard walls — and same-suit combos that turn the table.',640,254,18,'rgba(247,234,208,.85)');
  // suits legend
  ['flame','wave','leaf','star'].forEach((s,i)=>{
    const x=470+i*115;drawSuit(s,x,302,17,SUITS[s].light);text(SUITS[s].name,x,332,15,'#f7ead0');
  });
  text('HOW TO PLAY:  spend energy on cards · summon allies · click READY allies to attack',640,368,16,'#d8cfae');
  text('Play 2+ cards of one suit in a turn for combo bonuses. First to 0 life loses.',640,394,16,'#d8cfae');
  text('DIFFICULTY',640,432,14,'#ffe98a');
  ['Easy','Normal','Hard'].forEach((d,i)=>{
    button('diff:'+d,470+i*130,448,118,42,d,G.difficulty===d?'#b7950b':'#34495e',G.difficulty===d?'#1a1206':'#fff');
  });
  button('start',520,506,240,62,'START DUEL','#c0392b');
  text('Mouse + keyboard · 1–7 select · Enter play · E end turn · H help · M mute',640,584,14,'rgba(255,255,255,.75)');
  drawFx();
}
function drawEnd(win){
  drawTable();
  ctx.fillStyle=win?'rgba(60,44,0,.55)':'rgba(40,4,4,.6)';ctx.fillRect(0,0,W,H);
  drawSuit(win?'star':'flame',640,150,54,win?'#ffe98a':'#ff8a7a');
  text(win?'VICTORY!':'DEFEAT',640,248,76,win?'#ffe98a':'#ff8a7a');
  text(win?'Kael bows to the better duelist. The embers are yours.':'Kael keeps the table — this time. Shuffle up and take revenge.',640,302,21,'#f7ead0');
  const rows=[
    ['Rounds played',G.stats.turns],['Damage dealt to Kael',G.stats.damage],
    ['Damage taken',G.stats.taken],['Cards played',G.stats.played],
    ['Combos triggered',G.stats.combos],['Your life remaining',Math.max(0,G.player.life)+' / '+G.player.maxLife],
    ['Kael\'s life remaining',Math.max(0,G.ai.life)+' / '+G.ai.maxLife],['Difficulty',G.difficulty],
  ];
  ctx.fillStyle='rgba(10,16,26,.78)';rr(440,340,400,300,16);ctx.fill();
  ctx.strokeStyle='rgba(255,233,138,.5)';rr(440,340,400,300,16);ctx.stroke();
  rows.forEach((r,i)=>{
    text(r[0],480,372+i*34,17,'#d8cfae','left');
    text(String(r[1]),800,372+i*34,18,'#ffffff','right');
  });
  button('rematch',520,668,240,60,'REMATCH','#c0392b');
  button('title',790,668,170,60,'TITLE','#34495e');
  drawFx();
}

/* ---------------- Input ---------------- */
function toGame(ev){
  const r=canvas.getBoundingClientRect();
  return {x:(ev.clientX-r.left)*W/r.width,y:(ev.clientY-r.top)*H/r.height};
}
function hitAt(x,y){
  for(let i=hitboxes.length-1;i>=0;i--){const h=hitboxes[i];if(x>=h.x&&x<=h.x+h.w&&y>=h.y&&y<=h.y+h.h)return h;}
  return null;
}
canvas.addEventListener('mousemove',ev=>{
  const p=toGame(ev);const h=hitAt(p.x,p.y);
  G.hover=h&&h.id==='hand'?h.index:-1;
});
canvas.addEventListener('dblclick',ev=>{
  const p=toGame(ev);const h=hitAt(p.x,p.y);
  if(G.screen==='play'&&G.phase==='player'&&h&&h.id==='hand'){
    const d=CARDS[G.player.hand[h.index].id];
    playCard(G.player,h.index,null);
  }
});
canvas.addEventListener('click',ev=>{
  // First interaction unlocks WebAudio; actual sounds fire on game events.
  if(AC&&AC.state==='suspended')AC.resume();
  const p=toGame(ev);const h=hitAt(p.x,p.y);
  if(G.help){if(h&&h.id==='closehelp')G.help=false;return;}
  if(G.screen==='title'){
    if(h&&h.id.startsWith('diff:'))G.difficulty=h.id.slice(5);
    if(h&&h.id==='start'){seed=(seed+1)%100000000;newGame(G.difficulty);}
    return;
  }
  if(G.screen==='win'||G.screen==='loss'){
    if(h&&h.id==='rematch'){seed=(seed+7)%100000000;newGame(G.difficulty);}
    if(h&&h.id==='title'){G.screen='title';}
    return;
  }
  if(h&&h.id==='help'){G.help=true;return;}
  if(h&&h.id==='mute'){G.muted=!G.muted;return;}
  if(G.phase!=='player'||G.over)return;
  if(h&&h.id==='end'){endPlayerTurn();return;}
  // targeting enemy ally / rival portrait zone
  if(G.selected>=0){
    const d=CARDS[G.player.hand[G.selected].id];
    if(d.kind==='damage'){
      const foeAlly=G.ai.board.find(a=>Math.abs(p.x-a._x)<62&&Math.abs(p.y-a._y)<76);
      if(foeAlly){playCard(G.player,G.selected,foeAlly);return;}
      if(p.y<190&&!(h&&h.id==='hand')){playCard(G.player,G.selected,null);return;}
    }
  }
  if(G.selectedAlly>=0){
    const ally=G.player.board[G.selectedAlly];
    const foeAlly=G.ai.board.find(a=>Math.abs(p.x-a._x)<62&&Math.abs(p.y-a._y)<76);
    if(foeAlly){allyAttack(G.player,ally,foeAlly);return;}
    if(p.y<190&&!(h&&h.id==='hand')){allyAttack(G.player,ally,null);return;}
  }
  if(h&&h.id==='hand'){
    if(G.selected===h.index){
      const d=CARDS[G.player.hand[h.index].id];
      playCard(G.player,h.index,null);
    }else{G.selected=h.index;G.selectedAlly=-1;}
    return;
  }
  if(h&&h.id==='ally'){
    const a=G.player.board[h.index];
    if(a.ready){G.selectedAlly=G.selectedAlly===h.index?-1:h.index;G.selected=-1;}
    else log(CARDS[a.id].name+' is resting — it can attack next turn.');
    return;
  }
  G.selected=-1;G.selectedAlly=-1;
});
window.addEventListener('keydown',ev=>{
  const k=ev.key.toLowerCase();
  if(k==='m'){G.muted=!G.muted;return;}
  if(k==='h'){G.help=!G.help;return;}
  if(G.screen==='title'&&(k==='enter'||k===' ')){newGame(G.difficulty);return;}
  if((G.screen==='win'||G.screen==='loss')&&k==='enter'){seed+=7;newGame(G.difficulty);return;}
  if(G.screen!=='play'||G.phase!=='player'||G.over)return;
  if(k>='1'&&k<='7'){const i=+k-1;if(G.player.hand[i]){G.selected=i;G.selectedAlly=-1;}}
  else if(k==='enter'&&G.selected>=0)playCard(G.player,G.selected,null);
  else if(k==='e')endPlayerTurn();
  else if(k==='escape'){G.selected=-1;G.selectedAlly=-1;G.help=false;}
});

/* ---------------- Loop ---------------- */
let lastT=performance.now();
function frame(now){
  const dt=Math.min(.05,(now-lastT)/1000);lastT=now;
  if(G){
    G.time+=dt;
    if(G.bannerT>0)G.bannerT-=dt;
    if(G.comboT>0)G.comboT-=dt;
    if(G.lastPlayed){G.lastPlayed.t+=dt;if(G.lastPlayed.t>6)G.lastPlayed=null;}
    for(const f of [G.player,G.ai])for(const a of f.board)if(a.lunge)a.lunge=Math.max(0,a.lunge-dt*2.2);
    G.floaters=G.floaters.filter(f=>(f.t+=dt)<1.5);
    G.particles=G.particles.filter(p=>{p.t+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=260*dt;return p.t<p.life;});
    if(G.phase==='ai'&&!G.over&&G.screen==='play'){
      G.aiTimer-=dt;
      if(G.aiTimer<=0){runAIStep();G.aiTimer=0.85;}
    }
    hitboxes=[];
    ctx.save();
    if(G.shake>0){ctx.translate(rand(-G.shake,G.shake),rand(-G.shake,G.shake));G.shake*=0.86;if(G.shake<.4)G.shake=0;}
    if(G.screen==='title')drawTitle();
    else if(G.screen==='win')drawEnd(true);
    else if(G.screen==='loss')drawEnd(false);
    else drawPlay();
    ctx.restore();
  }
  requestAnimationFrame(frame);
}
function fit(){
  const scale=Math.min(innerWidth/W,innerHeight/H);
  canvas.style.width=(W*scale)+'px';canvas.style.height=(H*scale)+'px';
}
window.addEventListener('resize',fit);fit();

/* ---------------- Boot / shot staging ---------------- */
function stageShot(){
  newGame('Normal');
  if(SHOT==='title'){G.screen='title';return;}
  if(SHOT==='play'){
    const P=G.player,A=G.ai;
    P.life=18;P.shield=4;P.energy=4;P.maxEnergy=5;A.life=15;A.shield=3;A.energy=4;A.maxEnergy=5;A.poison=2;
    G.turn=5;G.stats={turns:5,damage:12,combos:2,played:9,taken:9};
    P.hand=['lance','imp','aegis','current','knight','venom'].map(id=>({uid:uid++,id}));
    A.hand=['ember','tide','rain','hex','spark'].map(id=>({uid:uid++,id}));
    P.board=[{uid:uid++,id:'tide',atk:1,hp:4,maxHp:5,guard:true,ready:true},
             {uid:uid++,id:'sprite',atk:2,hp:3,maxHp:3,guard:false,ready:true}];
    A.board=[{uid:uid++,id:'imp',atk:2,hp:2,maxHp:2,guard:false,ready:false},
             {uid:uid++,id:'elder',atk:5,hp:5,maxHp:6,guard:true,ready:false}];
    P.deck=P.deck.slice(0,11);A.deck=A.deck.slice(0,12);P.discard=P.discard.concat([{uid:uid++,id:'ember'},{uid:uid++,id:'spark'}]);
    A.discard=A.discard.concat([{uid:uid++,id:'current'}]);
    G.suitCounts={flame:2};G.combo=2;G.comboBanner='COMBO x2  Flame — +3 shield';G.comboT=99;
    G.banner='Your turn — Round 5';G.bannerT=0;G.selected=0;G.hover=0;
    G.log=[];log('Kael plays Grove Elder (Guard).');log('You play Ember Bolt — Flame x2!');log('COMBO x2 Flame — +3 shield');log('Thorn Sprite stings: Kael Poison 2.');
    G.lastPlayed={id:'ember',by:'You',t:0};
    updateIntent();
    return;
  }
  if(SHOT==='win'||SHOT==='loss'){
    G.stats={turns:9,damage:26,combos:4,played:17,taken:13};
    if(SHOT==='win'){G.player.life=11;G.ai.life=0;G.screen='win';G.over=true;}
    else{G.player.life=0;G.ai.life=8;G.screen='loss';G.over=true;}
  }
}
newGame('Normal');
G.screen='title';
if(SHOT)stageShot();
requestAnimationFrame(frame);

/* Test hooks (also handy for curious players in the console) */
window.__emberfall={
  state:()=>({screen:G.screen,phase:G.phase,turn:G.turn,playerLife:G.player.life,aiLife:G.ai.life,
    hand:G.player.hand.map(c=>c.id),energy:G.player.energy,board:G.player.board.map(a=>a.id),
    aiBoard:G.ai.board.map(a=>a.id),stats:{...G.stats},over:G.over}),
  start:(d)=>{newGame(d||'Normal');},
  play:(i)=>playCard(G.player,i,null),
  attack:(i)=>{const a=G.player.board[i];return a?allyAttack(G.player,a,G.ai.board.find(x=>x.guard)||null):false;},
  endTurn:()=>endPlayerTurn(),
  forceWin:()=>{G.ai.life=1;damageFighter(G.ai,5,null);},
  forceLoss:()=>{G.player.life=1;damageFighter(G.player,5,null);},
};
