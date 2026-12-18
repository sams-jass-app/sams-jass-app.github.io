// Figg de Nachber
// One "grossi Rundi" = 11 small rounds with 6,5,4,3,2,1,2,3,4,5,6 cards.
// Each small round: every player bets how many tricks they make, then the
// actual tricks are logged. Whoever has the most points after 11 rounds
// wins the grossi Rundi (ties: all tied players get the win).

const ROUND_CARDS = [6, 5, 4, 3, 2, 1, 2, 3, 4, 5, 6];
const MAX_PLAYERS = 4;
const STORAGE_KEY = 'figgGame';

function newGame(players = []) {
    const wins = {};
    players.forEach(p => { wins[p.id] = 0; });
    return {
        players,
        nextId: players.reduce((m, p) => Math.max(m, p.id), 0) + 1,
        wins,
        rounds: [],          // completed small rounds of the current grossi Rundi
        pendingBets: null,   // bets of the small round being played
        finished: false,     // current grossi Rundi has all 11 rounds
        matches: []          // completed grossi Runde
    };
}

let game = newGame();
let selection = {}; // button selections of the current step (not persisted)

// ---------- Persistence ----------

function loadGame() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
        try {
            game = Object.assign(newGame(), JSON.parse(saved));
        } catch (e) {
            console.error('Could not load saved game', e);
        }
    }
}

function saveGame() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(game));
}

// ---------- Rules ----------

function roundPoints(bet, made) {
    if (bet === made) return Math.max(bet, 1) * 10;
    return -Math.abs(bet - made) * 10;
}

function currentCards() {
    return ROUND_CARDS[game.rounds.length];
}

function previousBet(playerId) {
    if (game.rounds.length === 0) return null;
    return game.rounds[game.rounds.length - 1].bets[playerId];
}

function totalFor(playerId) {
    return game.rounds.reduce((sum, r) => sum + roundPoints(r.bets[playerId], r.made[playerId]), 0);
}

function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
}

function canChangePlayers() {
    return game.rounds.length === 0 && !game.pendingBets;
}

// ---------- Players ----------

function addPlayer() {
    const input = document.getElementById('playerInput');
    const name = input.value.trim();

    if (!name) {
        alert('Bitte gib en Spielername i.');
        return;
    }
    if (game.players.length >= MAX_PLAYERS) {
        alert(`Maximal ${MAX_PLAYERS} Spieler!`);
        return;
    }
    if (game.players.some(p => p.name === name)) {
        alert('De Spieler git\'s scho!');
        return;
    }
    if (!canChangePlayers()) {
        alert('Spieler chönd nur am Aafang vonere grosse Rundi hinzuegfüegt werde.');
        return;
    }

    const id = game.nextId++;
    game.players.push({ id, name });
    game.wins[id] = 0;
    input.value = '';

    saveGame();
    updateUI();
}

function removePlayer(id) {
    const player = game.players.find(p => p.id === id);
    if (!player) return;
    if (!canChangePlayers()) {
        alert('Spieler chönd nur am Aafang vonere grosse Rundi entfernt werde.');
        return;
    }
    if (confirm(`${player.name} vom Spiel entferne?`)) {
        game.players = game.players.filter(p => p.id !== id);
        delete game.wins[id];
        saveGame();
        updateUI();
    }
}

function editPlayerName(id) {
    const player = game.players.find(p => p.id === id);
    if (!player) return;
    const newName = prompt(`Gib en neue Name für ${player.name} i:`, player.name);
    if (!newName || !newName.trim() || newName.trim() === player.name) return;

    const trimmed = newName.trim();
    if (game.players.some(p => p.name === trimmed)) {
        alert('De Name wird scho verwendet!');
        return;
    }
    player.name = trimmed;
    saveGame();
    updateUI();
}

// ---------- Round entry ----------

function selectValue(playerId, value) {
    selection[playerId] = value;
    updateRoundEntry();
}

function submitBets() {
    const cards = currentCards();

    for (const p of game.players) {
        if (selection[p.id] === undefined) {
            alert(`${p.name} het no nüt aagseit.`);
            return;
        }
        if (selection[p.id] === 0 && previousBet(p.id) === 0) {
            alert(`${p.name} het letschti Rundi 0 aagseit und darf jetzt nöd nomal 0 säge.`);
            return;
        }
    }

    const sum = game.players.reduce((s, p) => s + selection[p.id], 0);
    if (sum === cards) {
        alert(`Total Aasäge isch ${sum} – das darf nöd gliich vill sii wie d Rundi (${cards}).`);
        return;
    }

    game.pendingBets = { ...selection };
    selection = {};
    saveGame();
    updateUI();
}

function editBets() {
    selection = { ...game.pendingBets };
    game.pendingBets = null;
    saveGame();
    updateUI();
}

function submitMade() {
    const cards = currentCards();

    for (const p of game.players) {
        if (selection[p.id] === undefined) {
            alert(`Bi ${p.name} fehlt no, wie vill er/si gmacht het.`);
            return;
        }
    }

    const sum = game.players.reduce((s, p) => s + selection[p.id], 0);
    if (sum !== cards) {
        if (!confirm(`Total gmacht isch ${sum}, aber d Rundi het ${cards} Stich.\nWotsch si trotzdem speichere?`)) {
            return;
        }
    }

    game.rounds.push({
        cards,
        bets: { ...game.pendingBets },
        made: { ...selection }
    });
    game.pendingBets = null;
    selection = {};

    if (game.rounds.length === ROUND_CARDS.length) {
        finishMatch();
    }

    saveGame();
    seating.advance();
    updateUI();
}

function finishMatch() {
    const totals = {};
    game.players.forEach(p => { totals[p.id] = totalFor(p.id); });
    const best = Math.max(...Object.values(totals));
    const winners = game.players.filter(p => totals[p.id] === best);

    winners.forEach(p => { game.wins[p.id] = (game.wins[p.id] || 0) + 1; });
    game.matches.push({
        winnerIds: winners.map(p => p.id),
        winners: winners.map(p => p.name),
        totals: game.players.map(p => ({ id: p.id, name: p.name, points: totals[p.id] }))
    });
    game.finished = true;
}

function startNextMatch() {
    game.rounds = [];
    game.pendingBets = null;
    game.finished = false;
    selection = {};
    saveGame();
    updateUI();
}

// Undo the last step: pending bets, or the last saved round (incl. a match win)
function undoLast() {
    if (game.pendingBets) {
        editBets();
        return;
    }
    if (game.rounds.length === 0) return;
    if (!confirm('Letschti Rundi rückgängig mache?')) return;

    if (game.finished) {
        const match = game.matches.pop();
        if (match) {
            match.winnerIds.forEach(id => {
                if (game.wins[id] !== undefined) game.wins[id] = Math.max(0, game.wins[id] - 1);
            });
        }
        game.finished = false;
    }

    const last = game.rounds.pop();
    game.pendingBets = { ...last.bets };
    selection = { ...last.made };
    saveGame();
    seating.back();
    updateUI();
}

function resetGame() {
    if (confirm('Bisch der sicher das spiel neu starte wetsch? D Spielername bliebe erhalte, aber alli pünkt werdend glöscht.')) {
        game = newGame(game.players);
        selection = {};
        saveGame();
        updateUI();
    }
}

// ---------- Rendering ----------

function updateUI() {
    updatePlayersList();
    updateScoresDisplay();
    updateRoundEntry();
    updateRoundsHistory();
    updateMatchesHistory();
    updateStats();
    seating.render();
}

// ---------- Fun stats ----------
function computeStats() {
    const rounds = game.rounds;
    const byName = fn => Object.fromEntries(game.players.map(p => [p.name, fn(p.id)]));
    const hit = (r, id) => r.bets[id] === r.made[id];

    // Streak of hits (or misses) counted back from the latest round
    const streak = (id, wantHit) => {
        let n = 0;
        for (let i = rounds.length - 1; i >= 0; i--) {
            if (hit(rounds[i], id) !== wantHit) break;
            n++;
        }
        return n;
    };

    const stats = [];

    if (rounds.length >= 2) {
        const hits = FunStats.leaders(byName(id => rounds.filter(r => hit(r, id)).length));
        if (hits) stats.push({ icon: '🎯', title: 'Treffsicher', who: hits.names, text: `${hits.value} vo ${rounds.length} Runde genau troffe`, tone: 'good' });
    }

    const hot = FunStats.leaders(byName(id => streak(id, true)), { min: 2 });
    if (hot) stats.push({ icon: '🔥', title: 'Heissi Serie', who: hot.names, text: `${hot.value} Treffer am Stück`, tone: 'good' });

    const cold = FunStats.leaders(byName(id => streak(id, false)), { min: 2 });
    if (cold) stats.push({ icon: '🥶', title: 'Chalti Phase', who: cold.names, text: `${cold.value} Mal am Stück dernebe`, tone: 'bad' });

    const over = FunStats.leaders(byName(id => rounds.reduce((s, r) => s + Math.max(0, r.bets[id] - r.made[id]), 0)), { min: 2 });
    if (over) stats.push({ icon: '🎈', title: 'Überschätzt', who: over.names, text: `${over.value} Stich z vill aagseit`, tone: 'bad' });

    const under = FunStats.leaders(byName(id => rounds.reduce((s, r) => s + Math.max(0, r.made[id] - r.bets[id]), 0)), { min: 2 });
    if (under) stats.push({ icon: '🐢', title: 'Tüüfstapler', who: under.names, text: `${under.value} Stich meh gmacht als aagseit`, tone: 'warn' });

    const zero = FunStats.leaders(byName(id => rounds.filter(r => r.bets[id] === 0 && r.made[id] === 0).length));
    if (zero) stats.push({ icon: '🧘', title: 'Null-Künstler', who: zero.names, text: `${zero.value}× 0 aagseit und 0 gmacht`, tone: 'good' });

    const champ = FunStats.leaders(byName(id => game.wins[id] || 0));
    if (champ) stats.push({ icon: '🏆', title: 'Serie-Sieger', who: champ.names, text: `${champ.value} grossi Runde gwunne`, tone: 'good' });

    return stats;
}

function updateStats() {
    FunStats.render(game.players.length > 1 ? computeStats() : []);
}

// Seating order = order of game.players
const seating = Seating.create({
    key: 'figg',
    mount: 'seatingBar',
    getNames: () => game.players.map(p => p.name),
    setOrder: names => {
        game.players = names.map(n => game.players.find(p => p.name === n));
        saveGame();
        updateUI();
    },
    onChange: () => {
        updateScoresDisplay();
        updateRoundEntry();
    }
});

function updatePlayersList() {
    const list = document.getElementById('playersList');
    if (game.players.length === 0) {
        list.innerHTML = '<p class="empty-message">No kei Spieler!</p>';
        return;
    }
    list.innerHTML = game.players.map(p => `
        <div class="player-tag">
            <span onclick="editPlayerName(${p.id})" class="player-name-editable">${escapeHtml(p.name)}</span>
            <button onclick="removePlayer(${p.id})">Entferne</button>
        </div>
    `).join('');
}

function updateScoresDisplay() {
    const grid = document.getElementById('scoresGrid');
    if (game.players.length === 0) {
        grid.innerHTML = '<p class="empty-message">Füeg Spieler i de Istellige hinzue zum ihri pünkt z gseh.</p>';
        ScoreBar.render([]);
        return;
    }

    // Cards are sorted by ranking (highest points = 1); the entry rows below
    // stay in seating order.
    const items = game.players.map(p => ({ p, total: totalFor(p.id) }));
    items.forEach(item => {
        item.rank = 1 + items.filter(o => o.total > item.total).length;
    });

    items.sort((a, b) => a.rank - b.rank);

    const last = game.rounds[game.rounds.length - 1];
    const dealer = seating.dealerName();
    grid.classList.add('fixed-order');

    ScoreBar.render(items.map(({ p, total, rank }) => ({
        name: p.name,
        score: total,
        rank,
        dealer: p.name === dealer
    })));

    grid.innerHTML = items.map(({ p, total, rank }) => {
        const lastPts = last ? roundPoints(last.bets[p.id], last.made[p.id]) : null;
        const lastText = lastPts === null ? 'no kei Rundi gspillt' : `letschti Rundi ${lastPts > 0 ? '+' : ''}${lastPts}`;
        return `
            <div class="score-card${rank === 1 && game.rounds.length > 0 ? ' is-leader' : ''}${p.name === dealer ? ' is-dealer' : ''}">
                <div class="rank-badge">${rank}</div>
                ${p.name === dealer ? '<div class="dealer-badge" title="Git us">🃏 git us</div>' : ''}
                <div class="player-name" onclick="editPlayerName(${p.id})">${escapeHtml(p.name)}</div>
                <div class="score-value">${total}</div>
                <div class="last-round-score">${lastText}</div>
                <div class="figg-wins">🏆 ${game.wins[p.id] || 0} grossi Runde gwunne</div>
            </div>
        `;
    }).join('');
}

function valueButtons(playerId, max, selected, disabledZero) {
    let html = '<div class="figg-value-buttons">';
    for (let v = 0; v <= max; v++) {
        const disabled = v === 0 && disabledZero;
        html += `<button class="figg-value-btn${selected === v ? ' active' : ''}"
            ${disabled ? 'disabled title="Letschti Rundi 0 aagseit"' : ''}
            onclick="selectValue(${playerId}, ${v})">${v}</button>`;
    }
    return html + '</div>';
}

function sequenceStrip() {
    const done = game.rounds.length;
    return '<div class="figg-sequence">' + ROUND_CARDS.map((c, i) => {
        const cls = i < done ? 'done' : (i === done && !game.finished ? 'current' : '');
        return `<span class="figg-seq-item ${cls}">${c}</span>`;
    }).join('') + '</div>';
}

function updateRoundEntry() {
    const title = document.getElementById('entryTitle');
    const entry = document.getElementById('roundEntry');
    const section = entry.closest('.entry-section');
    section.classList.remove('phase-bet', 'phase-made');

    if (game.players.length < 2) {
        title.textContent = 'Rundi';
        entry.innerHTML = '<p class="empty-message">Füeg i de Istellige mindestens 2 Spieler hinzue (max 4).</p>';
        return;
    }

    if (game.finished) {
        const match = game.matches[game.matches.length - 1];
        title.textContent = `Grossi Rundi ${game.matches.length} fertig`;
        entry.innerHTML = `
            ${sequenceStrip()}
            <div class="figg-winner">🏆 ${match.winners.map(escapeHtml).join(' & ')} ${match.winners.length > 1 ? 'händ' : 'het'} gwunne!</div>
            <button onclick="startNextMatch()" class="submit-btn">Nöchsti grossi Rundi starte</button>
        `;
        return;
    }

    const roundNo = game.rounds.length + 1;
    const cards = currentCards();
    const betting = !game.pendingBets;
    section.classList.add(betting ? 'phase-bet' : 'phase-made');
    title.textContent = `Rundi ${roundNo}/${ROUND_CARDS.length} · ${cards} Charte · ${betting ? 'Aasäge' : 'Gmacht'}`;

    const dealer = seating.dealerName();
    const rows = game.players.map(p => {
        const prev = previousBet(p.id);
        const info = betting
            ? (prev === 0 ? '<span class="figg-hint">kei 0 (letschti Rundi 0)</span>' : '')
            : `<span class="figg-hint">aagseit: <strong>${game.pendingBets[p.id]}</strong></span>`;
        return `
            <div class="figg-player-row${p.name === dealer ? ' is-dealer' : ''}">
                <div class="figg-player-label">
                    <span class="figg-player-name">${p.name === dealer ? '<span class="figg-dealer-mark" title="Git us">🃏</span>' : ''}${escapeHtml(p.name)}</span>
                    ${info}
                    <span class="figg-row-score">${totalFor(p.id)}</span>
                </div>
                ${valueButtons(p.id, betting ? cards + 1 : cards, selection[p.id], betting && prev === 0)}
            </div>
        `;
    }).join('');

    const chosen = game.players.filter(p => selection[p.id] !== undefined);
    const sum = chosen.reduce((s, p) => s + selection[p.id], 0);
    const allChosen = chosen.length === game.players.length;

    let statusText;
    let statusClass;
    if (betting) {
        statusText = `Total aagseit: ${sum} · darf nöd ${cards} sii`;
        statusClass = allChosen && sum === cards ? 'remaining-red' : (allChosen ? 'remaining-green' : 'remaining-blue');
    } else {
        statusText = `Total gmacht: ${sum} vo ${cards}`;
        statusClass = sum === cards ? 'remaining-green' : (sum > cards ? 'remaining-red' : 'remaining-blue');
    }

    entry.innerHTML = `
        <div class="figg-phase-steps">
            <div class="figg-phase-step ${betting ? 'active' : 'done'}"><span>1</span> Aasäge</div>
            <div class="figg-phase-step ${betting ? '' : 'active'}"><span>2</span> Gmacht</div>
        </div>
        <p class="figg-phase-hint">${betting ? 'Wie vill Stich macht jede?' : 'Wie vill Stich het jede gmacht?'}</p>
        ${sequenceStrip()}
        ${rows}
        <div class="points-remaining"><span class="remaining-value ${statusClass}">${statusText}</span></div>
        ${betting
            ? `<button onclick="submitBets()" class="submit-btn">Aasäge Speichere</button>`
            : `<div class="figg-actions">
                   <button onclick="editBets()" class="cancel-btn">← Aasäge ändere</button>
                   <button onclick="submitMade()" class="submit-btn">Rundi Speichere</button>
               </div>`}
    `;
}

function updateRoundsHistory() {
    const wrapper = document.getElementById('roundsHistory');

    if (game.players.length === 0 || (game.rounds.length === 0 && !game.pendingBets)) {
        wrapper.innerHTML = '<p class="empty-message">De Rundeverlauf isch no leer. Füg dini erschte Rundi obe i!</p>';
        return;
    }

    let html = '<table class="history-table"><thead><tr><th class="player-col"></th>';
    ROUND_CARDS.forEach((c, i) => {
        html += `<th class="${i === game.rounds.length && !game.finished ? 'figg-current-col' : ''}">${c}</th>`;
    });
    html += '<th>Total</th></tr></thead><tbody>';

    game.players.forEach(p => {
        html += `<tr><td class="player-col">${escapeHtml(p.name)}</td>`;
        ROUND_CARDS.forEach((c, i) => {
            const r = game.rounds[i];
            if (r) {
                const pts = roundPoints(r.bets[p.id], r.made[p.id]);
                html += `<td><div class="figg-cell-detail">${r.bets[p.id]}/${r.made[p.id]}</div>
                    <div class="${pts > 0 ? 'figg-pos' : 'figg-neg'}">${pts > 0 ? '+' : ''}${pts}</div></td>`;
            } else if (i === game.rounds.length && game.pendingBets) {
                html += `<td class="figg-current-col"><div class="figg-cell-detail">${game.pendingBets[p.id]}/–</div></td>`;
            } else {
                html += '<td></td>';
            }
        });
        html += `<td><strong>${totalFor(p.id)}</strong></td></tr>`;
    });

    html += '</tbody></table>';
    html += '<p class="figg-legend">aagseit/gmacht · Pünkt</p>';
    html += '<button onclick="undoLast()" class="edit-btn figg-undo">↶ Letschte Schritt rückgängig</button>';
    wrapper.innerHTML = html;
}

function updateMatchesHistory() {
    const el = document.getElementById('matchesHistory');
    if (game.matches.length === 0) {
        el.innerHTML = '';
        return;
    }
    el.innerHTML = '<h3 class="figg-matches-title">Grossi Runde</h3>' + game.matches.map((m, i) => {
        const parts = [...m.totals]
            .sort((a, b) => b.points - a.points)
            .map(t => {
                const isWinner = m.winnerIds.includes(t.id);
                return `<span class="${isWinner ? 'figg-match-winner' : ''}">${isWinner ? '🏆 ' : ''}${escapeHtml(t.name)} ${t.points}</span>`;
            }).join(' · ');
        return `<div class="figg-match-row"><strong>#${i + 1}</strong> ${parts}</div>`;
    }).reverse().join('');
}

function togglePlayersSection() {
    document.getElementById('playersSetup').classList.toggle('hidden');
}

document.addEventListener('DOMContentLoaded', function () {
    loadGame();
    updateUI();
    document.getElementById('playerInput').addEventListener('keypress', function (e) {
        if (e.key === 'Enter') addPlayer();
    });
});

// ---------- Live-Spiel (shared across phones) ----------
Live.init({
    game: 'figg',
    keys: ['figgGame', 'jassSeating-figg'],
    onRemote: () => {
        seating.reload();
        loadGame();
        updateUI();
    }
});

// ---------- Zueluege (spectator view) ----------
Spectator.init({ game: 'figg' });
