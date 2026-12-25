#!/usr/bin/env python3
"""Plays the game in a real browser: python3 tools/test.py [--webkit] [--shots DIR]. Needs playwright (and Chrome, or its WebKit)."""
import argparse, functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser(); ap.add_argument('--webkit', action='store_true'); ap.add_argument('--shots'); ap.add_argument('--only', help='only the V3 part', action='store_true'); ap.add_argument('--net', action='store_true', help='only the network'); A = ap.parse_args()
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_port}/?q=low&size=small'
INIT = """
window.__q=[];const raf=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=f=>{window.__q.push(f);return 1};window.__t=1000;
window.run=n=>{for(let i=0;i<n;i++){__t+=33;const q=__q;__q=[];q.forEach(f=>f(__t))}};
{const o=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,a){return o.call(this,t,/webgl/.test(t)?{...a,preserveDrawingBuffer:true}:a)}}
window.PAD=[];navigator.getGamepads=()=>PAD;
window.sim=n=>{const R=__game.renderer,k=R.render;R.render=()=>{};run(n);R.render=k};
window.newPad=(i,id)=>{PAD[i]={id:id||'DUALSHOCK 4 Wireless Controller',index:i,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:18},()=>({pressed:false,value:0}))};return i};
window.btn=(i,b,on)=>{PAD[i].buttons[b]={pressed:on,value:on?1:0}};
window.tap=(i,b)=>{btn(i,b,true);run(2);btn(i,b,false);run(2)};
"""
NETSET = "Object.assign(__game.settings,{mode:'waves',map:'winter',size:'huge'})"
def netmore(h, j):      # V3: waves over the network
    for i in range(60): h.evaluate("sim(6)"); j.evaluate("sim(2)"); h.wait_for_timeout(15)
    a, c = [q.evaluate("[__game.mode,__game.W.n,__game.W.left,__game.tanks.filter(t=>!t.out).length,__game.tanks.map(t=>t.kind).join(),__game.H.length]") for q in (h, j)]
    check('network: waves', a[0] == c[0] == 'waves' and a[1] == c[1] >= 1 and abs(a[3] - c[3]) <= 1 and a[3] > 2, [a, c])
fails = []
def check(name, ok, info=''):
    print(('ok    ' if ok else 'FAIL  ') + name, info if not ok or info else ''); 
    if not ok: fails.append(name)

with sync_playwright() as p:
    b = p.webkit.launch() if A.webkit else p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'])
    errors = []
    def page(size=(900, 560), q=''):
        g = b.new_context(viewport={'width': size[0], 'height': size[1]}).new_page()
        g.on('pageerror', lambda e: errors.append(str(e)[:300])); g.on('console', lambda m: m.type == 'error' and 'Failed to load' not in m.text and errors.append(m.text[:300]))
        g.add_init_script(INIT); g.goto(URL + q); g.wait_for_function('window.__game', timeout=90000, polling=200); g.evaluate("run(2)"); return g
    def shot(g, n):
        if A.shots: os.makedirs(A.shots, exist_ok=True); g.screenshot(path=f'{A.shots}/{n}.png', timeout=90000)

    if A.only:
        import textwrap; g = page(); exec(textwrap.dedent(open(os.path.join(ROOT, 'tools', 'more.py')).read()))
    elif not A.net:
        g = page()
        # ---- music: a tune for the menu, another one for the match, own volume
        g.mouse.click(5, 5); g.wait_for_timeout(1500); m = [g.evaluate('tankMusicInfo()')]
        g.evaluate("__game.startMatch()"); g.wait_for_timeout(1500); m.append(g.evaluate('tankMusicInfo()')); g.evaluate("__game.showMenu();run(2)")
        check('music', 'lobby' in m[0] and 'battle' in m[1], m)
        # ---- controllers
        r = g.evaluate("""()=>{const G=__game,o={};newPad(0);newPad(1);tap(0,0);o.join=[G.settings.humans,G.state];tap(1,0);o.two=G.settings.humans;o.owner=[...G.Pads.owner];
          tap(0,17);tap(0,8);tap(0,11);o.nothing=G.state;tap(0,9);G.skipCountdown();run(3);o.play=G.state;return o}""")
        check('controllers join and start', r['play'] == 'play' and r['owner'][:2] == [0, 1] and r['nothing'] == 'menu', r)
        r = g.evaluate("""()=>{const G=__game,h=G.humans[0],o={};const n=()=>G.shells.filter(s=>s.owner===h).length;run(30);
          for(const k of [0,1,4+13,8,10,11,16]){btn(0,k,true);run(3);btn(0,k,false);run(1)}o.wrong=[n(),h.view,G.paused];btn(0,7,true);run(2);btn(0,7,false);o.fire=h.reload>0?1:0;
          PAD[0].axes[1]=-1;run(30);PAD[0].axes[1]=0;o.speed=h.speed;btn(0,6,true);run(10);o.zoom=h.zoomed;btn(0,6,false);run(2);tap(0,2);o.view=h.view;tap(0,9);o.paused=G.paused;tap(0,9);o.resumed=!G.paused;return o}""")
        check('only the set buttons do something', r['wrong'] == [0, 'behind', False], r['wrong'])
        check('fire, drive, sight, view, pause', r['fire'] == 1 and r['speed'] > 3 and r['zoom'] and r['view'] == 'turret' and r['paused'] and r['resumed'], r)
        shot(g, 'two')
        r = g.evaluate("""()=>{const G=__game,h=G.humans[0];tap(0,9);tap(0,1);const o={menu:G.state};document.querySelector('[data-tab=pads]').click();document.querySelector('[data-pad=fire]').click();run(1);
          return o}"""); g.evaluate("btn(0,3,true)"); g.evaluate("run(2)"); g.evaluate("btn(0,3,false)"); g.evaluate("run(2)")
        r['map'] = g.evaluate("padKeys.buttons"); check('a new button for fire', r['menu'] == 'menu' and r['map']['fire'] == [3] and r['map']['center'] == [], r)
        g.evaluate("document.querySelector('[data-padreset]').click()")
        # ---- keyboards, 1 to 4 players
        for n in (1, 3, 4):
            g.evaluate(f"()=>{{const G=__game;if(G.state!=='menu')G.showMenu();for(const i of [0,1,2,3])G.Pads.release(i);G.settings.humans={n};G.startMatch();G.skipCountdown();run(6)}}")
            r = g.evaluate("[__game.humans.length,__game.tanks.length,__game.views.length]"); check(f'{n} players', r[0] == n, r); shot(g, f'players{n}')
        r = g.evaluate("""()=>{const h=__game.humans[0],k=(t,c)=>dispatchEvent(new KeyboardEvent(t,{code:c}));const y=h.view;k('keydown','KeyV');k('keyup','KeyV');k('keydown','KeyW');run(20);k('keyup','KeyW');return [y!==h.view,h.speed]}""")
        check('keyboard', r[0] and r[1] > 2, r)
        # ---- the player chooses the keys
        r = g.evaluate("""()=>{const G=__game,o={};G.showMenu();run(1);const q=s=>document.querySelector(s),k=(t,code,key)=>{const e=new KeyboardEvent(t,{code,key,bubbles:true,cancelable:true});document.body.dispatchEvent(e);return e.defaultPrevented},set=(a,c,key)=>{q(`[data-key=${a}]`).click();const s=q(`[data-key=${a}]`).textContent;k('keydown',c,key);k('keyup',c,key);return s};
          q('[data-tab=keys]').click();o.wait=set('up','KeyY','z');o.up=[G.KEYSETS.kb1.up,q('[data-key=up]').textContent];set('fire','KeyQ','q');o.fire=G.KEYSETS.kb1.fire;o.tl=[G.KEYSETS.kb1.tl,document.querySelector('.keylist').nextElementSibling.textContent];
          set('center','Enter','Enter');o.menu=G.state;set('zoom','F5','F5');o.f5=G.keyMap.waiting;k('keydown','Escape');o.zoom=G.KEYSETS.kb1.zoom;o.saved=JSON.parse(localStorage['ironclad.v4.keys']).map.kb1.up;o.mouse=G.KEYSETS.kbm.up;
          G.settings.humans=1;G.settings.inputs[0]='kb1';G.startMatch();G.skipCountdown();run(40);const h=G.humans[0];h.pos.set(G.spawns[0].x,0,G.spawns[0].z);k('keydown','KeyW','w');sim(20);o.old=h.speed;k('keyup','KeyW');k('keydown','KeyY','z');sim(20);o.now=h.speed;k('keyup','KeyY');k('keydown','KeyQ','q');run(2);k('keyup','KeyQ');o.shot=h.reload>0;h.turretYaw=1;k('keydown','Enter');run(2);o.center=G.readInput(h).center;k('keyup','Enter');G.showMenu();return o}"""); shot(g, 'keys')
        check('new keys', r['wait'].startswith('press') and r['up'] == [['KeyY'], 'Z'] and r['fire'] == ['KeyQ'] and r['tl'][0] == [] and 'Turret left' in r['tl'][1] and r['menu'] == 'menu' and r['f5'] == 'zoom' and r['zoom'] == ['ShiftLeft', 'KeyC'] and r['saved'] == ['KeyY'] and r['mouse'] == ['KeyW'] and abs(r['old']) < .5 and r['now'] > 2 and r['shot'] and r['center'], r)
        r = g.evaluate("""()=>{const G=__game,o=[],k=c=>{dispatchEvent(new KeyboardEvent('keydown',{code:c}));dispatchEvent(new KeyboardEvent('keyup',{code:c}));o.push(G.state+(G.paused?' paused':''))};document.activeElement.blur();G.startMatch();G.skipCountdown();run(2);
          k('KeyQ');k('Escape');k('Enter');k('Backspace');o.push(document.getElementById('pauseFoot').textContent);k('KeyQ');return o}"""); check('pause, resume and quit with keys', [x for x in r if 'Key' not in x] == ['play', 'play paused', 'play', 'play paused', 'menu'], r)
        r = g.evaluate("()=>{const q=s=>document.querySelector(s);q('[data-keyreset]').click();const a=__game.KEYSETS.kb1.up.join();q('[data-keyset=kb2]').click();const b=q('[data-key=up]').textContent;q('[data-tab=match]').click();return [a,b]}"); check('default keys', r == ['KeyW', '↑'], r)
        # ---- aiming from behind hits what the sight is on
        r = g.evaluate("""()=>{const G=__game;G.showMenu();G.settings.humans=1;G.settings.bots=1;G.startMatch();G.skipCountdown();const h=G.humans[0],e=G.tanks[1];let hits=0,shots=0;const free=(a,b)=>{const f=Math.hypot(b.x-a.x,b.z-a.z),x=(b.x-a.x)/f,z=(b.z-a.z)/f;return !G.trees.some(t=>{const s=(t.x-a.x)*x+(t.z-a.z)*z;return s>0&&s<f&&Math.abs((t.x-a.x)*z-(t.z-a.z)*x)<4})};
          e.bot.think=()=>({throttle:0,steer:0,turret:0,fire:false,zoom:false});h.view='behind';
          for(let n=0;n<8;n++){const S=G.spawns[n];h.pos.set(S.x,G.groundAt(S.x,S.z),S.z);let a=0;for(;a<60;a++){const x=h.pos.x+Math.sin(a)*45,z=h.pos.z+Math.cos(a)*45;if(Math.abs(x)<150&&Math.abs(z)<150&&G.groundAt(x,z)>0){e.pos.set(x,G.groundAt(x,z),z);e.speed=0;h.yaw=Math.atan2(x-h.pos.x,z-h.pos.z);h.turretYaw=0;h.sightPitch=0;sim(25);if(h.lock===e&&free(h.pos,e.pos))break}}
            if(h.lock!==e||!free(h.pos,e.pos))continue;e.hp=100;e.invuln=0;h.reload=0;h.mAim=null;h.fire();shots++;sim(30);if(e.hp<100)hits++;e.hp=100}return [hits,shots]}""")
        check('shots from the view behind hit the target', r[1] >= 4 and r[0] >= r[1] - 1, r)
        # ---- computer tanks play a whole match by themselves
        r = g.evaluate("""()=>{const G=__game;G.showMenu();G.settings.humans=1;G.settings.bots=4;G.settings.kills=3;G.startMatch();G.skipCountdown();let i=0;for(;i<240&&G.state==='play';i++)sim(30);return [G.state,G.tanks.map(t=>t.kills),i]}""")
        check('a match comes to an end', r[0] == 'over' or sum(r[1]) > 2, r); g.wait_for_timeout(6000); shot(g, 'over')
        g.evaluate("run(3)"); r[0] == 'over' and check('standings are shown', g.evaluate("!document.getElementById('over').classList.contains('hidden')"))
        if os.path.exists(os.path.join(ROOT, "tools", "more.py")): import textwrap; exec(textwrap.dedent(open(os.path.join(ROOT, "tools", "more.py")).read()))
    # ---- network play between two pages
    if not A.webkit and not A.only:
        h, j = page(), page()
        h.evaluate("__game.settings.humans=1;__game.settings.bots=2;document.querySelector('[data-tab=lan]').click();document.querySelectorAll('#optLan button')[1].click()")
        act = "([a,v])=>{const e=document.querySelector(`#lanBody [data-act=${a}]`);if(v==null)e.click();else{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))}}"
        h.evaluate(act, ['invite', None]); h.wait_for_function("__game.NET.peers[0]&&(__game.NET.peers[0].code||__game.NET.peers[0].err)", timeout=20000, polling=100); print('      ', h.evaluate("__game.NET.peers[0].err"))
        j.evaluate("document.querySelectorAll('#optLan button')[2].click()"); j.evaluate(act, ['join', h.evaluate("__game.NET.peers[0].code")]); j.evaluate(act, ['answer', None])
        j.wait_for_function("__game.NET.conn&&(__game.NET.conn.code||__game.NET.conn.err)", timeout=20000, polling=100); print('      ', j.evaluate("__game.NET.conn.err"))
        h.evaluate(act, ['reply', j.evaluate("__game.NET.conn.code")]); h.evaluate(act, ['accept', None])
        h.wait_for_function("__game.NET.peers[0]&&__game.NET.peers[0].state==='open'", timeout=20000, polling=100)
        h.evaluate(globals().get('NETSET', '0')); h.evaluate("__game.startMatch();__game.skipCountdown();run(2)"); j.wait_for_function("__game.state==='play'", timeout=20000, polling=100)
        for i in range(25): j.evaluate("dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}));run(2)"); h.evaluate("run(2)"); h.wait_for_timeout(20)
        j.wait_for_timeout(100); j.evaluate('run(3)')
        a, c = h.evaluate("__game.tanks.map(t=>[t.slot,+t.pos.x.toFixed(1),+t.pos.z.toFixed(1),t.speed])"), j.evaluate("__game.tanks.map(t=>[t.slot,+t.pos.x.toFixed(1),+t.pos.z.toFixed(1),t.speed])")
        far = max(abs(x[1] - y[1]) + abs(x[2] - y[2]) for x, y in zip(a, c))
        check('network: guest drives, both see the same', len(a) == len(c) and far < 4 and a[1][3] > 3, [far, a[1]])
        ids = h.evaluate("__game.trees.filter((_,i)=>i%97===0).map(t=>t.id)"); r = [q.evaluate("ids=>{const G=__game;let s=0;for(let i=0;i<G.H.length;i+=61)s+=G.H[i];return [s.toFixed(3),G.spawns.length,G.roads.length,G.decks.length,G.pickups,ids.length,ids.map(i=>{const t=G.treeOf(i);return t&&[t.kind,t.x.toFixed(2),t.z.toFixed(2)]}).join()]}", ids) for q in (h, j)]; check('network: same world', r[0] == r[1] and r[0][5] > 5, [q[:6] for q in r]); shot(j, 'guest')
        if 'netmore' in globals(): netmore(h, j)
    check('no errors', not errors, errors[:4]); b.close()
print('FAILED: ' + ', '.join(fails) if fails else 'ALL GOOD'); sys.exit(bool(fails))
