// ============================================
// Fun-Stats: shared helpers + card rendering
// ============================================
// Each game computes a list of stats and passes it to FunStats.render():
//   { icon, title, who: [names], text, tone: 'good' | 'warn' | 'bad' }
// The section (#statsSection / #statsGrid) is hidden while there is nothing
// to show.

const FunStats = (() => {
    function esc(str) {
        return String(str).replace(/[&<>"']/g, c => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        })[c]);
    }

    function join(names) {
        return names.length <= 1
            ? names.join('')
            : names.slice(0, -1).join(', ') + ' & ' + names[names.length - 1];
    }

    // Who has the highest (or lowest) value in { name: value }?
    // Returns null if nobody reaches `min` or if everyone is tied.
    function leaders(values, { lowest = false, min = 1 } = {}) {
        const entries = Object.entries(values);
        if (entries.length === 0) return null;
        const nums = entries.map(e => e[1]);
        const best = lowest ? Math.min(...nums) : Math.max(...nums);
        if (!lowest && best < min) return null;
        const names = entries.filter(e => e[1] === best).map(e => e[0]);
        if (names.length === entries.length && entries.length > 1) return null;
        return { names, value: best };
    }

    function render(stats) {
        const section = document.getElementById('statsSection');
        const grid = document.getElementById('statsGrid');
        if (!section || !grid) return;
        section.classList.toggle('hidden', stats.length === 0);
        grid.innerHTML = stats.map(s => `
            <div class="stat-card stat-${s.tone || 'good'}">
                <div class="stat-icon">${s.icon}</div>
                <div class="stat-body">
                    <div class="stat-title">${esc(s.title)}</div>
                    <div class="stat-who">${esc(join(s.who))}</div>
                    <div class="stat-text">${esc(s.text)}</div>
                </div>
            </div>
        `).join('');
    }

    return { render, join, leaders };
})();
