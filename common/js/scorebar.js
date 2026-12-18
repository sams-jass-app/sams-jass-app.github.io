// ============================================
// Score banner in the sticky header
// ============================================
// Always visible while scrolling: one chip per player with rank, initial
// and score, sorted by ranking. The dealer ("git us") is orange.
//
// Usage: ScoreBar.render([{ name, score, rank, dealer }, ...], { fullNames })
// (items are shown in the given order, so pass them sorted by rank)
// fullNames: show whole names (team games) instead of short initials.

// Teams: ScoreBar.renderTeams(teams, dealerTeamIndex)
// teams = [{ name, score }, { name, score }], higher score ranks first.

const ScoreBar = (() => {
    function esc(str) {
        return String(str).replace(/[&<>"']/g, c => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        })[c]);
    }

    // Shortest prefix that still tells the players apart (Anna/Andi -> Ann/And)
    function shortNames(names) {
        return names.map(name => {
            const others = names.filter(n => n !== name).map(n => n.toLowerCase());
            for (let len = 1; len <= name.length; len++) {
                const prefix = name.slice(0, len).toLowerCase();
                if (!others.some(o => o.startsWith(prefix))) {
                    return name.charAt(0).toUpperCase() + name.slice(1, len);
                }
            }
            return name;
        });
    }

    function renderTeams(teams, dealerTeam) {
        const items = teams.map((t, i) => ({
            name: t.name,
            score: t.score,
            rank: 1 + teams.filter(o => o.score > t.score).length,
            dealer: dealerTeam === i
        }));
        items.sort((a, b) => a.rank - b.rank);
        render(items, { fullNames: true });
    }

    function render(items, { fullNames = false } = {}) {
        const header = document.querySelector('header');
        if (!header) return;
        let bar = document.getElementById('scoreBar');
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'scoreBar';
            bar.className = 'score-bar';
            header.appendChild(bar);
        }
        header.classList.toggle('has-score-bar', items.length > 0);
        if (items.length === 0) {
            bar.innerHTML = '';
            return;
        }
        const shorts = fullNames ? items.map(i => i.name) : shortNames(items.map(i => i.name));
        bar.innerHTML = items.map((item, i) => `
            <div class="score-chip${item.dealer ? ' is-dealer' : ''}${item.rank === 1 ? ' is-first' : ''}" title="${esc(item.name)}${item.dealer ? ' · git us' : ''}">
                <span class="score-chip-rank">${item.rank}</span>
                <span class="score-chip-name">${esc(shorts[i])}</span>
                <span class="score-chip-score">${item.score}</span>
            </div>
        `).join('');
    }

    return { render, renderTeams };
})();
