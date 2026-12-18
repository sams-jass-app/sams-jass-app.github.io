// ============================================
// Live-Spiel: share one game across several phones
// ============================================
// Uses Firebase Realtime Database. Every game already saves its state to
// localStorage; this module mirrors the game's storage keys into
// rooms/<CODE>/data/<key> and writes remote changes back into localStorage,
// then asks the game to reload (onRemote).
//
// Without a connection everything keeps working locally; Firebase queues
// the writes and sends them once the phone is online again.
//
// Database rules (Firebase console → Realtime Database → Rules):
// {
//   "rules": {
//     "rooms": {
//       "$room": {
//         ".read": "auth != null && $room.matches(/^[A-Z2-9]{5}$/)",
//         ".write": "auth != null && $room.matches(/^[A-Z2-9]{5}$/)"
//       }
//     }
//   }
// }

const LIVE_FIREBASE_CONFIG = {
    apiKey: 'AIzaSyCXysLhT8o5OuHo5O9YgCEaCVAqv-hkMuU',
    authDomain: 'jassapp-f4cbd.firebaseapp.com',
    databaseURL: 'https://jassapp-f4cbd-default-rtdb.europe-west1.firebasedatabase.app',
    projectId: 'jassapp-f4cbd',
    storageBucket: 'jassapp-f4cbd.firebasestorage.app',
    messagingSenderId: '756086983100',
    appId: '1:756086983100:web:946edcb1cb616b64cb43b9'
};

const LIVE_GAMES = {
    molotov: 'Molotov',
    figg: 'Figg de Nachber',
    schieber: 'Schieber',
    coifeuer: 'Coiffeur'
};

const Live = (() => {
    const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
    const CODE_RE = /^[A-Z2-9]{5}$/;

    let cfg = null;           // { game, keys, onRemote }
    let code = null;          // current room code
    let dataRef = null;       // rooms/<code>/data
    let online = false;
    let ready = null;         // Promise of the signed-in database
    const lastKnown = {};     // key -> last value seen in / sent to the room

    const origSetItem = Storage.prototype.setItem;

    // ---------- Firebase ----------

    function available() {
        return typeof firebase !== 'undefined' && firebase.initializeApp;
    }

    function connect() {
        if (ready) return ready;
        if (!available()) return Promise.reject(new Error('offline'));
        if (!firebase.apps.length) firebase.initializeApp(LIVE_FIREBASE_CONFIG);
        ready = firebase.auth().signInAnonymously().then(() => {
            const db = firebase.database();
            db.ref('.info/connected').on('value', snap => {
                online = snap.val() === true;
                renderButton();
                renderPanelStatus();
            });
            return db;
        });
        ready.catch(() => { ready = null; });
        return ready;
    }

    function roomRef(db, c) {
        return db.ref(`rooms/${c}`);
    }

    // ---------- Sync ----------

    // Mirror the game's saves into the room
    Storage.prototype.setItem = function (key, value) {
        origSetItem.call(this, key, value);
        if (this === window.localStorage && dataRef && cfg && cfg.keys.includes(key)) {
            const str = String(value);
            if (lastKnown[key] !== str) {
                lastKnown[key] = str;
                dataRef.child(key).set(str);
                dataRef.parent.child('updated').set(firebase.database.ServerValue.TIMESTAMP);
            }
        }
    };

    function applyRemote(data) {
        let changed = false;
        cfg.keys.forEach(key => {
            const v = data ? data[key] : null;
            if (v === null || v === undefined) return;
            lastKnown[key] = v;
            if (localStorage.getItem(key) !== v) {
                origSetItem.call(localStorage, key, v);
                changed = true;
            }
        });
        if (changed && cfg.onRemote) {
            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', () => cfg.onRemote(), { once: true });
            } else {
                cfg.onRemote();
            }
        }
    }

    function subscribe(c) {
        return connect().then(db => {
            unsubscribe();
            code = c;
            origSetItem.call(localStorage, `jassLive-${cfg.game}`, c);
            dataRef = roomRef(db, c).child('data');
            dataRef.on('value', snap => applyRemote(snap.val()), err => {
                console.error('Live sync stopped', err);
                alert('Live-Spiel: kei Zuegriff meh. Bisch no im richtige Ruum?');
            });
            renderButton();
            renderPanel();
        });
    }

    function unsubscribe() {
        if (dataRef) dataRef.off();
        dataRef = null;
        code = null;
    }

    function backupLocal() {
        cfg.keys.forEach(key => {
            const v = localStorage.getItem(key);
            if (v !== null) origSetItem.call(localStorage, `${key}__vorLive`, v);
        });
    }

    function gameUrl(game, c, fromHome) {
        const path = fromHome ? `games/${game}/${game}.html` : `../${game}/${game}.html`;
        return `${path}?room=${c}`;
    }

    function shareUrl(spectate) {
        const url = new URL(window.location.href);
        url.search = spectate ? `?room=${code}&zueluege=1` : `?room=${code}`;
        url.hash = '';
        return url.toString();
    }

    // ---------- Actions ----------

    function newCode() {
        let c = '';
        const rnd = new Uint32Array(5);
        crypto.getRandomValues(rnd);
        rnd.forEach(n => { c += CODE_CHARS[n % CODE_CHARS.length]; });
        return c;
    }

    async function create() {
        setBusy(true);
        try {
            const db = await connect();
            let c;
            for (let i = 0; i < 5; i++) {
                c = newCode();
                const exists = await roomRef(db, c).child('game').once('value');
                if (!exists.exists()) break;
            }
            const data = {};
            cfg.keys.forEach(key => {
                const v = localStorage.getItem(key);
                if (v !== null) {
                    data[key] = v;
                    lastKnown[key] = v;
                }
            });
            await roomRef(db, c).set({
                game: cfg.game,
                created: firebase.database.ServerValue.TIMESTAMP,
                updated: firebase.database.ServerValue.TIMESTAMP,
                data
            });
            await subscribe(c);
        } catch (e) {
            console.error(e);
            alert('Live-Spiel het nöd chöne gstartet werde. Hesch Internet?');
        } finally {
            setBusy(false);
        }
    }

    async function join(rawCode) {
        const c = String(rawCode || '').trim().toUpperCase();
        if (!CODE_RE.test(c)) {
            alert('De Code het 5 Zeiche, z.B. K7MPQ.');
            return;
        }
        setBusy(true);
        try {
            const db = await connect();
            const game = (await roomRef(db, c).child('game').once('value')).val();
            if (!game) {
                alert(`Kei Live-Spiel mit em Code ${c} gfunde.`);
                return;
            }
            if (game !== cfg.game) {
                window.location.href = gameUrl(game, c, false);
                return;
            }
            if (code !== c) backupLocal();
            await subscribe(c);
            closePanel();
        } catch (e) {
            console.error(e);
            alert('Biiträte het nöd funktioniert. Hesch Internet?');
        } finally {
            setBusy(false);
        }
    }

    function leave() {
        if (!confirm('Live-Spiel verloh? S Spiel blibt uf dem Handy gspeicheret.')) return;
        unsubscribe();
        localStorage.removeItem(`jassLive-${cfg.game}`);
        renderButton();
        renderPanel();
    }

    async function share(spectate) {
        const url = shareUrl(spectate);
        const text = spectate
            ? `Lueg bim ${LIVE_GAMES[cfg.game]} zue: Code ${code}`
            : `Chum is ${LIVE_GAMES[cfg.game]} Live-Spiel: Code ${code}`;
        try {
            if (navigator.share) {
                await navigator.share({ title: 'Jass Live-Spiel', text, url });
                return;
            }
            await navigator.clipboard.writeText(url);
            flash('Link kopiert ✓');
        } catch (e) {
            if (e && e.name === 'AbortError') return;
            prompt('Link zum Teile:', url);
        }
    }

    // ---------- UI ----------

    let panel = null;
    let flashTimer = null;

    function renderButton() {
        const header = document.querySelector('header');
        if (!header || !cfg) return;
        let box = header.querySelector('.header-actions');
        if (!box) {
            box = document.createElement('div');
            box.className = 'header-actions';
            header.appendChild(box);
        }
        let btn = document.getElementById('liveBtn');
        if (!btn) {
            btn = document.createElement('button');
            btn.id = 'liveBtn';
            btn.className = 'live-btn';
            btn.onclick = openPanel;
            box.appendChild(btn);
        }
        btn.classList.toggle('is-live', !!code);
        btn.classList.toggle('is-offline', !!code && !online);
        btn.innerHTML = code
            ? `<span class="live-dot"></span>${code}`
            : '📡 Live';
        btn.title = code ? (online ? 'Live verbunde' : 'Live – im Moment offline') : 'Live-Spiel';
    }

    function openPanel() {
        if (!panel) {
            panel = document.createElement('div');
            panel.className = 'live-overlay';
            panel.onclick = e => { if (e.target === panel) closePanel(); };
            document.body.appendChild(panel);
        }
        panel.classList.add('open');
        renderPanel();
    }

    function closePanel() {
        if (panel) panel.classList.remove('open');
    }

    function renderPanelStatus() {
        const el = document.getElementById('liveStatus');
        if (el) {
            el.textContent = online ? '● verbunde' : '● offline – wird nachegschickt';
            el.className = `live-status ${online ? 'ok' : 'off'}`;
        }
    }

    function renderPanel() {
        if (!panel || !panel.classList.contains('open')) return;
        const body = code
            ? `
                <p class="live-sub">Alli wo mit dem Code drin sind, gsehnd d Pünkt live.</p>
                <div class="live-code">${code}</div>
                <p id="liveStatus" class="live-status"></p>
                <button class="submit-btn live-full" onclick="Live.share(false)">🔗 Link zum Mitspiele</button>
                <button class="live-secondary" onclick="Live.share(true)">📺 Zueluege-Link (z.B. fürs iPad)</button>
                <button class="live-leave" onclick="Live.leave()">Live-Spiel verloh</button>
            `
            : `
                <p class="live-sub">Teil das Spiel mit de andere Handys – alli gsehnd d Pünkt live.</p>
                <button class="submit-btn live-full" onclick="Live.create()">Neus Live-Spiel starte</button>
                <div class="live-or">oder biiträte</div>
                <div class="live-join">
                    <input type="text" id="liveCodeInput" placeholder="CODE" maxlength="5"
                        autocapitalize="characters" autocomplete="off" spellcheck="false"
                        onkeydown="if(event.key==='Enter') Live.join(this.value)">
                    <button onclick="Live.join(document.getElementById('liveCodeInput').value)">Biiträte</button>
                </div>
                <p class="live-hint">Biiträte ersetzt s Spiel uf dem Handy (es Backup wird gmacht).</p>
            `;
        panel.innerHTML = `
            <div class="live-sheet" role="dialog" aria-label="Live-Spiel">
                <div class="live-head">
                    <h2>📡 Live-Spiel</h2>
                    <button class="live-close" onclick="Live.close()" aria-label="Zue">✕</button>
                </div>
                ${body}
                <div id="liveFlash" class="live-flash"></div>
            </div>`;
        renderPanelStatus();
    }

    function setBusy(busy) {
        if (panel) panel.classList.toggle('busy', busy);
    }

    function flash(text) {
        const el = document.getElementById('liveFlash');
        if (!el) return;
        el.textContent = text;
        clearTimeout(flashTimer);
        flashTimer = setTimeout(() => { el.textContent = ''; }, 2000);
    }

    // ---------- Init ----------

    // Called by each game: Live.init({ game, keys, onRemote })
    function init(options) {
        cfg = options;
        const start = () => {
            renderButton();
            const params = new URLSearchParams(window.location.search);
            const fromLink = params.get('room');
            if (fromLink) {
                // Remove ?room= so a later reload doesn't re-join after leaving
                params.delete('room');
                const rest = params.toString();
                history.replaceState(null, '', window.location.pathname + (rest ? `?${rest}` : ''));
                join(fromLink);
                return;
            }
            const saved = localStorage.getItem(`jassLive-${cfg.game}`);
            if (saved && CODE_RE.test(saved)) {
                subscribe(saved).catch(() => renderButton());
            }
        };
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', start);
        } else {
            start();
        }
    }

    // Home page: look up the room and open the right game
    async function joinFromHome(rawCode) {
        const c = String(rawCode || '').trim().toUpperCase();
        if (!CODE_RE.test(c)) {
            alert('De Code het 5 Zeiche, z.B. K7MPQ.');
            return;
        }
        try {
            const db = await connect();
            const game = (await roomRef(db, c).child('game').once('value')).val();
            if (!game || !LIVE_GAMES[game]) {
                alert(`Kei Live-Spiel mit em Code ${c} gfunde.`);
                return;
            }
            window.location.href = gameUrl(game, c, true);
        } catch (e) {
            console.error(e);
            alert('Biiträte het nöd funktioniert. Hesch Internet?');
        }
    }

    return {
        init,
        create,
        join,
        leave,
        share,
        joinFromHome,
        close: closePanel,
        get code() { return code; }
    };
})();
