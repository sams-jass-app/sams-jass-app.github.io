// ============================================
// Zueluege: spectator view
// ============================================
// A read-only screen with only what spectators care about (scores, dealer,
// fun stats, score sheet), laid out to fit one screen on iPad and MacBook.
// Everything is still rendered by the game itself; this only toggles
// body.spectator, which hides the input sections (see theme.css).
//
// Open directly with ?zueluege=1 (e.g. in a Live link for an iPad).

const Spectator = (() => {
    let active = false;
    let wakeLock = null;

    function headerActions() {
        const header = document.querySelector('header');
        if (!header) return null;
        let box = header.querySelector('.header-actions');
        if (!box) {
            box = document.createElement('div');
            box.className = 'header-actions';
            header.appendChild(box);
        }
        return box;
    }

    function renderButton() {
        const box = headerActions();
        if (!box) return;
        let btn = document.getElementById('spectatorBtn');
        if (!btn) {
            btn = document.createElement('button');
            btn.id = 'spectatorBtn';
            btn.className = 'spectator-btn';
            btn.onclick = toggle;
            box.prepend(btn);
        }
        btn.classList.toggle('active', active);
        btn.innerHTML = active ? '✕ <span class="spectator-btn-label">Zrugg</span>' : '📺 <span class="spectator-btn-label">Zueluege</span>';
        btn.title = active ? 'Zueluege beende' : 'Zueluege (nur aaluege, alles uf eim Bildschirm)';
    }

    // Keep the screen on while spectating (iPad on the table)
    async function keepAwake(on) {
        try {
            if (on && 'wakeLock' in navigator && !wakeLock) {
                wakeLock = await navigator.wakeLock.request('screen');
                wakeLock.addEventListener('release', () => { wakeLock = null; });
            } else if (!on && wakeLock) {
                await wakeLock.release();
                wakeLock = null;
            }
        } catch (e) { /* not supported or not allowed: fine */ }
    }

    function set(on, { fullscreen = false } = {}) {
        active = on;
        document.body.classList.toggle('spectator', on);
        renderButton();
        keepAwake(on);
        window.scrollTo(0, 0);

        // Big screens: real fullscreen (iPhone Safari doesn't support it)
        const el = document.documentElement;
        if (on && fullscreen && el.requestFullscreen && window.innerWidth >= 768) {
            el.requestFullscreen().catch(() => {});
        } else if (!on && document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
        }

        const url = new URL(window.location.href);
        if (on) url.searchParams.set('zueluege', '1');
        else url.searchParams.delete('zueluege');
        history.replaceState(null, '', url.pathname + url.search);
    }

    function toggle() {
        set(!active, { fullscreen: true });
    }

    function init({ game }) {
        const start = () => {
            document.body.dataset.game = game;
            renderButton();
            if (new URLSearchParams(window.location.search).get('zueluege') === '1') set(true);
        };
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', start);
        } else {
            start();
        }
        document.addEventListener('visibilitychange', () => {
            if (active && document.visibilityState === 'visible') keepAwake(true);
        });
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape' && active && !document.fullscreenElement) set(false);
        });
    }

    return {
        init,
        toggle,
        get active() { return active; }
    };
})();
