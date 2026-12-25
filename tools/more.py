        # ---- V3: maps, teams, difficulty, waves (run by test.py, inside its page g)
        for m in ('winter', 'desert', 'evening', 'summer'):
            r = g.evaluate("""m=>{const G=__game;G.showMenu();G.settings.map=m;G.settings.mode='ffa';G.settings.humans=2;G.settings.bots=3;G.settings.kills=20;G.startMatch();G.skipCountdown();sim(300);const h=G.humans[0];run(2);
              return [G.tanks.every(t=>isFinite(t.pos.x+t.pos.y+t.pos.z)),G.trees.length,[...new Set(G.trees.map(t=>t.kind))].join()]}""", m)
            check('map ' + m, r[0] and r[1] > 40, r[1:]); shot(g, 'map_' + m)
        r = g.evaluate("""()=>{const G=__game,o={};G.showMenu();G.settings.map='winter';G.startMatch();G.skipCountdown();const h=G.humans[0];let best=null;for(let x=-150;x<150;x+=3)for(let z=-150;z<150;z+=3){let ok=true;for(const [a,b] of [[0,0],[6,0],[-6,0],[0,6],[0,-6],[0,12],[0,20]])if(G.groundAt(x+a,z+b)>-1.6)ok=false;if(ok)best=[x,z]}
          if(!best)return 'no lake';h.pos.set(best[0],-1.6,best[1]);h.yaw=0;h.speed=0;for(const t of G.tanks)if(t.bot)t.bot.think=()=>({throttle:0,steer:0,turret:0});sim(10);return [h.inWater,+h.pos.y.toFixed(2),h.icy]}""")
        check('winter: tanks drive on the frozen lake', r == 'no lake' or (not r[0] and r[1] > -1.8 and r[2]), r)
        r = g.evaluate("""()=>{const G=__game,o={};G.showMenu();Object.assign(G.settings,{map:'summer',mode:'teams',teams:'players',humans:2,bots:3,kills:3});G.startMatch();G.skipCountdown();const [a,b,c]=G.tanks;o.teams=G.tanks.map(t=>t.team);
          for(const t of G.tanks){t.invuln=0;if(t.bot)t.bot.think=()=>({throttle:0,steer:0,turret:0})}
          const hit=(from,to,hp=100)=>{to.hp=hp;to.invuln=0;const p=to.center.clone();G.spawnShell(from,p.clone().setX(p.x+3),p.clone().set(-60,0,0));sim(3);return to.hp};
          o.friend=hit(a,b);o.foe=hit(a,c);for(let i=0;i<30&&G.state==='play';i++){if(!c.alive){c.respawnT=0;sim(2)}hit(a,c,1)}
          o.kills=a.kills;o.state=G.state;o.text=document.getElementById('winner').textContent;return o}""")
        check('teams: friends are not hurt, the team wins', r['teams'] == [0, 0, 1, 1, 1] and r['friend'] == 100 and r['foe'] < 100 and r['state'] == 'over' and r['text'] == 'BLUE TEAM WINS', r)
        for s in ('easy', 'medium', 'hard'):        # a player who stands still and is repaired all the time: how much does he get?
            r = g.evaluate("""s=>{const G=__game;G.showMenu();Object.assign(G.settings,{map:'summer',mode:'ffa',skill:s,humans:1,bots:1,kills:20});let got=0,n=0;for(let k=0;k<16&&n<8;k++){G.startMatch();G.skipCountdown();const [h,e]=G.tanks;
              let ok=false;for(let a=0;a<60&&!ok;a++){const x=h.pos.x+Math.sin(a)*70,z=h.pos.z+Math.cos(a)*70;if(Math.abs(x)<160&&Math.abs(z)<160&&G.groundAt(x,z)>0){e.pos.set(x,G.groundAt(x,z),z);sim(3);h.yaw=Math.atan2(x-h.pos.x,z-h.pos.z);h.turretYaw=0;sim(12);ok=h.lock===e}}if(!ok)continue;n++;let last=h.hp;dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}));for(let i=0;i<1200;i++){if(i%200===0)dispatchEvent(new KeyboardEvent(i%400?'keyup':'keydown',{code:'KeyA'}));sim(1);h.invuln=0;if(h.hp<last)got+=last-h.hp;h.hp=1e4;last=1e4}}for(const c of ['KeyW','KeyA'])dispatchEvent(new KeyboardEvent('keyup',{code:c}));return [Math.round(got/n),n]}""", s); print('       damage from one', s, 'tank in 40 s:', r)
        r = g.evaluate("""()=>{const G=__game,o={waves:[]};G.showMenu();Object.assign(G.settings,{mode:'waves',skill:'medium',humans:2});G.startMatch();G.skipCountdown();o.out=G.tanks.filter(t=>t.out).length;
          for(let w=1;w<=6;w++){const kinds={};let most=0;for(let i=0;i<4000&&(G.W.n<w||G.W.left||G.W.queue.length);i++){sim(3);for(const h of G.humans){h.hp=100;h.invuln=5}const f=G.tanks.filter(t=>t.waveFoe&&t.alive);most=Math.max(most,f.length);for(const t of f){kinds[t.kind]=1;if(i%12===0){t.invuln=0;t.hp=1;G.spawnShell(G.humans[0],t.center.clone().setY(t.center.y+1.2),t.center.clone().set(0,-50,0))}}if(G.W.rest>0&&G.W.n===w&&!G.W.left)break}
            o.waves.push([G.W.n,Object.keys(kinds).join('+'),most])}
          o.lives=G.W.lives;G.W.lives=0;for(let i=0;i<400&&G.state==='play';i++){for(const h of G.humans)if(h.alive){h.invuln=0;h.hp=1;G.spawnShell(G.tanks.find(t=>t.waveFoe),h.center.clone().setY(h.center.y+1.2),h.center.clone().set(0,-50,0))}sim(5)}
          o.state=G.state;o.win=document.getElementById('winner').textContent;return o}""")
        check('waves: come, end, bring a boss, lives run out', r['out'] == 6 and [w[0] for w in r['waves']] == [1, 2, 3, 4, 5, 6] and 'boss' in r['waves'][4][1] and r['state'] == 'over', r)
        g.wait_for_timeout(2500); shot(g, 'waves_over')
        r = g.evaluate("""()=>{const G=__game;G.showMenu();G.settings.humans=1;G.startMatch();G.skipCountdown();const h=G.humans[0];for(let i=0;i<900&&G.tanks.filter(t=>t.waveFoe&&t.alive).length<2;i++){h.hp=100;sim(3)};
          const f=G.tanks.filter(t=>t.waveFoe&&t.alive);h.invuln=9;h.yaw=0;for(const [i,t] of f.entries()){t.pos.set(h.pos.x+(i-.5)*9,0,h.pos.z+20);t.setKind(i?'boss':'scout');t.hp=t.maxHp*(i?.4:.8);t.yaw=2.5;t.bot.think=()=>({throttle:0,steer:0,turret:0,fire:false})}h.view='behind';run(20);return f.length}"""); shot(g, 'waves')
        g.evaluate("()=>{const G=__game;G.showMenu();Object.assign(G.settings,{mode:'ffa',map:'summer',skill:'medium'})}")
        # ---- V3.1: the size of the map
        for size, half in (('medium', 600), ('large', 1500)):
            r = g.evaluate("""s=>{const G=__game,o={};G.showMenu();Object.assign(G.settings,{size:s,mode:'ffa',humans:1,bots:4,kills:20});G.startMatch();G.skipCountdown();run(2);o.size=G.size;const h=G.humans[0],near=t=>Math.min(...G.tanks.filter(q=>q!==t&&q.alive&&!q.out).map(q=>q.pos.distanceTo(t.pos)));
              o.start=G.tanks.map(t=>near(t)|0);let shot=0;for(let i=0;i<900&&!shot;i++){sim(3);h.hp=100;if(G.shells.length)shot=i/10}o.shot=shot;o.again=[];for(let i=0;i<8;i++){h.spawn();o.again.push(near(h)|0)}
              h.pos.set(G.size[1]-40,0,-G.size[1]+45);h.yaw=.7;sim(90);run(2);o.edge=[h.pos.x,h.pos.z].map(v=>Math.round(v));o.grass=G.size[6];o.ok=G.tanks.every(t=>isFinite(t.pos.x+t.pos.y+t.pos.z));o.perf=G.perf;return o}""", size)
            check('map size ' + size, r['size'][1] == half and min(r['start']) > 60 and max(r['start']) < 450 and 0 < r['shot'] < 60 and min(r['again']) > 100 and max(r['again']) < 600 and r['ok'] and r['grass'] > 5 and all(abs(v) <= half - 28 for v in r['edge']), r); shot(g, 'size_' + size)
        r = g.evaluate("""()=>{const G=__game,o={};G.showMenu();Object.assign(G.settings,{size:'large',mode:'teams',teams:'players',humans:4,bots:4});G.startMatch();run(2);const T=G.tanks,d=(a,b)=>a.pos.distanceTo(b.pos);let own=0,foe=1e9,close=1e9;for(const a of T)for(const b of T)if(a!==b){close=Math.min(close,d(a,b));if(a.team===b.team)own=Math.max(own,d(a,b));else foe=Math.min(foe,d(a,b))}return [own|0,foe|0,close|0]}""")
        check('big map: a team starts together', r[0] < 60 and r[1] > 150 and r[2] >= 8, r)
        g.evaluate("()=>{const G=__game;G.showMenu();run(2);document.getElementById('startBtn').click()}"); seen = g.evaluate("!document.getElementById('busy').classList.contains('hidden')"); g.wait_for_function("__game.state==='play'", polling=100, timeout=60000)
        check('big map: says that it is building', seen and g.evaluate("document.getElementById('busy').classList.contains('hidden')"))
        g.evaluate("()=>{const G=__game;G.showMenu();Object.assign(G.settings,{size:'small',mode:'ffa',humans:2,bots:2})}")
