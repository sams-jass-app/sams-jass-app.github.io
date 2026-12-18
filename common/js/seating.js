// ============================================
// Sitzornig & Geber (seating order & dealer)
// ============================================
// Shared by all games. The seating order is the order in which the deal
// goes around the table. The game calls advance() whenever a round is
// saved, so the next person in the order deals.
//
// Two modes:
//  - synced: the game owns the players (Molotov, Figg). getNames() returns
//    them in seating order and setOrder(names) lets the game store a new order.
//  - own list: no getNames given (Schieber, Coiffeur). Names are entered
//    directly in the seating editor and stored here.

const Seating = (() => {
    function esc(str) {
        return String(str).replace(/[&<>"']/g, c => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        })[c]);
    }

    function create({ key, mount, getNames, setOrder, onChange, onRender }) {
        const storageKey = `jassSeating-${key}`;
        const synced = typeof getNames === 'function';
        let state = { names: [], dealer: 0, dealerName: null };
        let editorOpen = false;

        function load() {
            state = { names: [], dealer: 0, dealerName: null };
            try {
                const saved = JSON.parse(localStorage.getItem(storageKey));
                if (saved) state = Object.assign(state, saved);
            } catch (e) { /* ignore broken storage */ }
        }
        load();

        function names() {
            return synced ? getNames() : state.names;
        }

        // Keep the dealer on the same person when names are reordered/removed
        function dealerIndex() {
            const list = names();
            if (list.length === 0) return -1;
            if (state.dealerName !== null && list[state.dealer] !== state.dealerName) {
                const found = list.indexOf(state.dealerName);
                if (found !== -1) state.dealer = found;
            }
            state.dealer = ((state.dealer % list.length) + list.length) % list.length;
            state.dealerName = list[state.dealer];
            return state.dealer;
        }

        function save() {
            localStorage.setItem(storageKey, JSON.stringify(state));
        }

        function setDealer(index) {
            const list = names();
            if (list.length === 0) return;
            state.dealer = ((index % list.length) + list.length) % list.length;
            state.dealerName = list[state.dealer];
            save();
            render();
            if (onChange) onChange();
        }

        function applyOrder(newNames) {
            const dealerName = names()[dealerIndex()];
            if (synced) {
                setOrder(newNames);
            } else {
                state.names = newNames;
            }
            const idx = newNames.indexOf(dealerName);
            state.dealer = idx === -1 ? 0 : idx;
            state.dealerName = newNames[state.dealer] ?? null;
            save();
            render();
        }

        function move(index, delta) {
            const list = [...names()];
            const target = index + delta;
            if (target < 0 || target >= list.length) return;
            [list[index], list[target]] = [list[target], list[index]];
            applyOrder(list);
        }

        function addName() {
            const input = document.getElementById(`${mount}-input`);
            const name = input.value.trim();
            if (!name) return;
            if (state.names.includes(name)) {
                alert('De Name isch scho dra.');
                return;
            }
            state.names.push(name);
            if (state.names.length === 1) {
                state.dealer = 0;
                state.dealerName = name;
            }
            save();
            render();
            const again = document.getElementById(`${mount}-input`);
            if (again) again.focus();
        }

        function removeName(index) {
            const list = [...state.names];
            list.splice(index, 1);
            applyOrder(list);
        }

        function toggleEditor() {
            editorOpen = !editorOpen;
            render();
        }

        function render() {
            const el = document.getElementById(mount);
            if (!el) return;
            const list = names();
            const d = dealerIndex();
            el.classList.toggle('has-dealer', list.length > 0);

            let bar;
            if (list.length === 0) {
                bar = `<div class="seat-current">
                    <span class="seat-label">Sitzornig</span>
                    <span class="seat-empty">${synced ? 'Füeg zerscht Spieler hinzue' : 'No kei Sitzornig festgleit'}</span>
                </div>`;
            } else {
                const next = list[(d + 1) % list.length];
                bar = `<div class="seat-current">
                    <span class="seat-label">🃏 Git us</span>
                    <span class="seat-dealer">${esc(list[d])}</span>
                    ${list.length > 1 ? `<span class="seat-next">nächst: ${esc(next)}</span>` : ''}
                </div>
                <div class="seat-controls">
                    <button class="seat-icon-btn" onclick="${mount}Seating.back()" title="Vorherige Geber" aria-label="Vorherige Geber">‹</button>
                    <button class="seat-icon-btn" onclick="${mount}Seating.advance()" title="Nächste Geber" aria-label="Nächste Geber">›</button>
                </div>`;
            }

            let editor = '';
            if (editorOpen) {
                const rows = list.map((n, i) => `
                    <li class="seat-row ${i === d ? 'is-dealer' : ''}">
                        <span class="seat-pos">${i + 1}</span>
                        <span class="seat-name">${esc(n)}</span>
                        <button class="seat-chip ${i === d ? 'active' : ''}" onclick="${mount}Seating.setDealer(${i})">${i === d ? '🃏 git us' : 'git us'}</button>
                        <button class="seat-icon-btn" onclick="${mount}Seating.move(${i}, -1)" ${i === 0 ? 'disabled' : ''} aria-label="Uf">↑</button>
                        <button class="seat-icon-btn" onclick="${mount}Seating.move(${i}, 1)" ${i === list.length - 1 ? 'disabled' : ''} aria-label="Ab">↓</button>
                        ${synced ? '' : `<button class="seat-icon-btn seat-remove" onclick="${mount}Seating.removeName(${i})" aria-label="Entferne">✕</button>`}
                    </li>`).join('');
                editor = `<div class="seat-editor">
                    <p class="seat-help">Reihefolg wie mer sitzed, i de Richtig wo gää wird. Tipp uf <b>git us</b> zum de Geber festlege.</p>
                    <ol class="seat-list">${rows}</ol>
                    ${synced ? '' : `<div class="seat-add">
                        <input type="text" id="${mount}-input" placeholder="Name" onkeydown="if(event.key==='Enter') ${mount}Seating.addName()">
                        <button onclick="${mount}Seating.addName()">Hinzuefüege</button>
                    </div>`}
                </div>`;
            }

            el.innerHTML = `<div class="seat-bar">
                ${bar}
                <button class="seat-edit-btn ${editorOpen ? 'active' : ''}" onclick="${mount}Seating.toggleEditor()">${editorOpen ? 'Fertig' : '🪑 Sitzornig'}</button>
            </div>${editor}`;

            markDealerTeam();
            if (onRender) onRender();
        }

        // Team games: with 4 people the partners sit opposite, so seats
        // 1 & 3 are Team 1 (0) and seats 2 & 4 are Team 2 (1).
        function dealerTeam() {
            if (synced || names().length !== 4) return null;
            return dealerIndex() % 2;
        }

        // Team games (Schieber, Coiffeur): with 4 people the partners sit
        // opposite, so seats 1 & 3 are Team 1 and seats 2 & 4 are Team 2.
        function markDealerTeam() {
            if (synced) return;
            const cards = document.querySelectorAll('.teams-section .team-card');
            if (cards.length !== 2) return;
            const list = names();
            const d = dealerIndex();
            const team = dealerTeam();
            cards.forEach((card, teamIdx) => {
                card.classList.remove('is-dealer');
                const old = card.querySelector('.dealer-badge');
                if (old) old.remove();
                if (team === teamIdx) {
                    card.classList.add('is-dealer');
                    card.insertAdjacentHTML('afterbegin',
                        `<div class="dealer-badge" title="Git us">🃏 ${esc(list[d])} git us</div>`);
                }
            });
        }

        const api = {
            advance() { setDealer(dealerIndex() + 1); },
            back() { setDealer(dealerIndex() - 1); },
            setDealer,
            dealerTeam,
            // Re-read the saved order/dealer (e.g. after a Live update)
            reload() {
                load();
                render();
                if (onChange) onChange();
            },
            dealerName() {
                const list = names();
                const d = dealerIndex();
                return d === -1 ? null : list[d];
            },
            move,
            addName,
            removeName,
            toggleEditor,
            render
        };
        // Expose for inline onclick handlers
        window[`${mount}Seating`] = api;
        return api;
    }

    return { create };
})();
