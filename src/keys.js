// Keyboard setup: which key does what, for every keyboard layout (two players can share one keyboard).
// Only keys in these lists reach the tanks. Saved in localStorage under `store`: { map: { layout: { action: [codes] } }, names: { code: 'Ž' } }
export const ACTIONS = [['up', 'Forward'], ['down', 'Back'], ['left', 'Turn left'], ['right', 'Turn right'], ['tl', 'Turret left'], ['tr', 'Turret right'],
  ['eu', 'Gun up'], ['ed', 'Gun down'], ['center', 'Turret to the front'], ['fire', 'Fire'], ['zoom', 'Gunner sight (hold)'], ['view', 'View: turret / behind'], ['ammo', 'Other shells'], ['item', 'Mine, smoke, air strike'], ['map', 'Map']];
// the same for everybody at the keyboard. Quit works only while the game is paused or over, so it may share a key with a tank
const COMMON = [['pause', 'Pause (Esc too)'], ['quit', 'Quit to menu (in pause)']], ALL = [...ACTIONS, ...COMMON];
const IDS = ACTIONS.map(a => a[0]);
const FIXED = /^(Escape|Tab|CapsLock|Fn|FnLock|Meta.*|OS.*|F\d+|ContextMenu|Unidentified|)$/;      // the browser, the Mac or the menus need these
export function keySetup({ store, sets, label, twins, changed }) {
  const layouts = Object.keys(sets).filter(k => !sets[k].touch), copy = s => Object.fromEntries(IDS.map(a => [a, [...(s[a] || [])]]));
  const first = Object.fromEntries(layouts.map(k => [k, copy(sets[k])])), names = {};
  let shown = layouts[0], waiting = null, note = '';
  for (const k of layouts) Object.assign(sets[k], copy(sets[k]));
  try {
    const s = JSON.parse(localStorage.getItem(store) || 'null') || {};
    for (const k of layouts) for (const a of IDS) { const l = s.map?.[k]?.[a]; if (Array.isArray(l)) sets[k][a] = l.filter(c => typeof c === 'string' && !FIXED.test(c)); }
    for (const [c, n] of Object.entries(s.names || {})) if (typeof n === 'string' && n.length <= 2) names[c] = n;
  } catch (e) { /* blocked or unreadable: the usual keys */ }
  const common = { pause: ['Backspace'], quit: ['KeyQ'] }, usual = { pause: ['Backspace'], quit: ['KeyQ'] }, home = a => a in common ? common : sets[shown];
  try { const c = JSON.parse(localStorage.getItem(store) || 'null')?.common; for (const a in common) if (Array.isArray(c?.[a])) common[a] = c[a].filter(x => typeof x === 'string' && !FIXED.test(x)); } catch (e) { /* the usual keys */ }
  const save = () => { try { localStorage.setItem(store, JSON.stringify({ map: Object.fromEntries(layouts.map(k => [k, copy(sets[k])])), common, names })); } catch (e) { /* for this visit */ } };
  const esc = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), name = l => l.map(c => esc(label(c))).join(' or ');
  function give(code) {
    const id = waiting, taken = [], also = []; waiting = null;
    if (id !== 'quit') for (const [a, text] of ALL) if (a !== id && a !== 'quit' && home(a)[a].includes(code)) { home(a)[a] = home(a)[a].filter(c => c !== code); taken.push(text); }
    home(id)[id] = [code];
    if (id !== 'quit') for (const k of layouts) if (k !== shown && !twins(k, shown)) for (const [a, text] of ACTIONS) if (sets[k][a].includes(code)) also.push(`${sets[k].label}: ${text}`);
    note = (taken.length ? `${esc(label(code))} was used for: ${taken.join(', ')}. ` : '') + (also.length ? `${esc(label(code))} is also in ${also.join(', ')}. Change one if you play with both at the same time.` : '');
    save(); changed();
  }
  return {
    get waiting() { return waiting; }, get shown() { return shown; }, names,
    cancel() { waiting = null; note = ''; },
    common, has: (a, code) => common[a].includes(code), name: a => name(common[a]),
    used: () => new Set([...common.pause, ...layouts.flatMap(k => IDS.flatMap(a => sets[k][a]))]),
    // what is printed on the key (Z and Y change places on Czech and Slovenian keyboards); Safari tells it only when the key is pressed
    learn(e) {
      if (e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || !e.key || e.key.length !== 1 || !/^(Key|Digit|Semicolon|Quote|Comma|Period|Slash|Backslash|Bracket|Minus|Equal|Backquote|Intl)/.test(e.code)) return false;
      const n = e.key.toLocaleUpperCase().slice(0, 1); if (names[e.code] === n) return false; names[e.code] = n; save(); return true;
    },
    // a key was pressed while one is being chosen
    press(e) {
      e.preventDefault(); if (e.repeat) return;
      if (e.code === 'Escape') { this.cancel(); changed(); return; }
      if (FIXED.test(e.code)) { note = 'This key cannot be used: the browser or the computer needs it.'; changed(); return; }
      give(e.code);
    },
    html() {
      const S = { ...sets[shown], ...common };
      return `<div class="seg keysets">${layouts.map(k => `<button data-keyset="${k}"${k === shown ? ' class="on"' : ''}>${sets[k].label.replace('Keyboard — ', '')}</button>`).join('')}</div>
        <div class="padlist keylist">${ALL.map(([a, text]) => `<div class="keyline"><span>${text}</span><span class="padpair"><button data-key="${a}"${waiting === a ? ' class="wait"' : S[a].length ? '' : ' class="none"'}>${waiting === a ? 'press a key …' : name(S[a]) || 'none'}</button><button class="off" data-keyoff="${a}" aria-label="${text}: no key"${S[a].length ? '' : ' disabled'}>✕</button></span></div>`).join('')}</div>
        <small class="padnote">${note || `Click a button in the list, then press the key. ✕ removes it, Esc cancels. Keys that are not in the list do nothing in the game.${S.mouse ? ' The left mouse button always fires, the right one is the sight.' : ''}`}</small>
        <div class="padall"><button data-keyreset="1">Default keys</button><button data-keyclear="1">Remove all</button></div>`;
    },
    click(e) {
      const d = e.target.closest('button')?.dataset; if (!d) return;
      if (d.key) { const same = waiting === d.key; this.cancel(); if (!same) waiting = d.key; }
      else {
        this.cancel();
        if (d.keyset) shown = d.keyset; else if (d.keyoff) home(d.keyoff)[d.keyoff] = []; else if (d.keyreset) Object.assign(sets[shown], copy(first[shown])), Object.assign(common, structuredClone(usual)); else if (d.keyclear) for (const [a] of ALL) home(a)[a] = []; else return;
        if (!d.keyset) save();
      }
      changed();
    },
  };
}
