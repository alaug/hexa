const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const SYMBOLS = ['+', '=', '~', '#', '*'];
const WIPE_ORIGINS = ['bottom-right', 'bottom-left', 'top-left', 'top-right', 'left', 'right'];
const BOARD_WIPE_ORIGINS = WIPE_ORIGINS;
const EDGE_ORIGINS = ['right', 'bottom-right', 'bottom-left', 'left', 'top-left', 'top-right'];

function wipeOriginFromVector(dx, dy) {
    const angle = Math.atan2(dy, dx);
    const sector = Math.floor(((angle + Math.PI * 2 + Math.PI / 6) % (Math.PI * 2)) / (Math.PI / 3));
    return EDGE_ORIGINS[sector];
}
const THEMES = [
    ['#F7931E', '#8CC63F', '#29ABE2', '#7B8CDE', '#DF438E'],
    ['#F5A623', '#7ED4D1', '#EC8C99', '#8FD47E', '#9267BC'],
    ['#6B9370', '#B5D4A1', '#A8CEE2', '#D4C89E', '#BB7098'],
    ['#2D3436', '#4A5F8C', '#B8C5E0', '#F4E63D', '#E469AA']
];
const EMPTY_STATS = {
    gamesPlayed: 0, highScore: 0, roundsCleared: 0, highestMultiplier: 1, longestStreak: 0, powerUpsUsed: 0,
    gamesWithoutExtras: 0, lastGameAt: null, mostHexagonsInMatch: 0, mostHexagonsInMatchVersion: 1
};
const PROMPTS = [
    'Tap and freeze three hexagons.',
    'Freeze some hexagons and let them thaw.',
    'Freeze the hexagon that matches the small hexagon.',
    'Freeze the hexagon when it matches the small hexagon.',
    'Freeze and re-freeze hexagons until you match the small hexagons.'
];

function readStored(key, defaults) {
    try {
        const data = JSON.parse(localStorage.getItem(key));
        return typeof defaults === 'object' ? { ...defaults, ...data } : data ?? defaults;
    } catch (error) {
        console.warn(`Cannot load ${key}; using defaults.`, error);
        return typeof defaults === 'object' ? { ...defaults } : defaults;
    }
}

function save(key, data) {
    try {
        localStorage.setItem(key, JSON.stringify(data));
    } catch (error) {
        console.warn(`Cannot persist ${key} in this browser.`, error);
    }
}

function queryFlag(params, names) {
    return names.some(name => {
        const value = params.get(name);
        return value !== null && (value === '' || value === '1' || value.toLowerCase() === 'true');
    });
}

function setText(element, text) {
    if (element.textContent !== String(text)) element.textContent = text;
}

function daysSinceLastGame(lastGameAt, now = Date.now()) {
    if (lastGameAt === null || lastGameAt === undefined) return '\u2014';
    const day = date => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
    return Math.max(0, day(new Date(now)) - day(new Date(lastGameAt)));
}

// Both grids use the same row order so position i always maps to position i.
class BoardView {
    constructor(screen, round, animateEntrance = false) {
        this.round = round;
        this.cells = [];
        this.targetCells = [];
        this.entranceDuration = 0;
        this.indicator = screen.querySelector('.pattern-indicator');
        for (const mini of [false, true]) {
            const grid = screen.querySelector(mini ? '.pattern-indicator' : '.game-board');
            const expanded = round.tiles.length === 19;
            const expanding = expanded && !grid.classList.contains('expanded');
            grid.replaceChildren();
            grid.hidden = mini && !round.targets.length;
            grid.classList.toggle('expanded', expanded);
            let index = 0;
            const positions = [];
            for (const [rowIndex, length] of round.rows.entries()) {
                const row = document.createElement('div');
                row.className = 'tile-row';
                for (let col = 0; col < length; col++, index++) {
                    const cell = document.createElement(mini ? 'span' : 'button');
                    cell.className = 'tile';
                    cell.append(document.createElement('span'));
                    row.append(cell);
                    positions.push({
                        cell,
                        x: col - (length - 1) / 2,
                        y: rowIndex - (round.rows.length - 1) / 2
                    });
                    if (mini) {
                        this.targetCells.push(cell);
                    } else {
                        cell.dataset.index = index;
                        this.cells.push(cell);
                    }
                }
                grid.append(row);
            }
            if (animateEntrance || expanding) {
                const initialBoardEntrance = animateEntrance && !mini;
                const duration = this.animateExpansion(positions, initialBoardEntrance ? 425 : 420, initialBoardEntrance ? 300 : 0);
                if (initialBoardEntrance) this.entranceDuration = duration;
            }
            if (mini) {
                grid.setAttribute('role', 'img');
            }
        }
        this.update();
    }

    animateExpansion(positions, duration, initialDelay = 0) {
        const topRight = positions.reduce((best, position) =>
            position.y < best.y || (position.y === best.y && position.x > best.x) ? position : best);
        const startAngle = Math.atan2(topRight.y, topRight.x);
        const clockwise = positions
            .filter(position => position !== topRight && (position.x || position.y))
            .sort((a, b) => {
                const angleA = (Math.atan2(a.y, a.x) - startAngle + Math.PI * 2) % (Math.PI * 2);
                const angleB = (Math.atan2(b.y, b.x) - startAngle + Math.PI * 2) % (Math.PI * 2);
                return angleA - angleB;
            });
        const center = positions.find(position => !position.x && !position.y);
        const order = [topRight, ...clockwise, center].filter(Boolean);
        order.forEach((position, index) => {
            const { cell } = position;
            const prev = index > 0 ? order[index - 1] : null;
            cell.dataset.wipeOrigin = prev
                ? wipeOriginFromVector(prev.x - position.x, prev.y - position.y)
                : 'top-left';
            cell.classList.add('entering');
            cell.style.setProperty('--entrance-duration', `${duration}ms`);
            cell.style.setProperty('--entrance-delay', `${initialDelay + index * 95}ms`);
        });
        return initialDelay + (order.length - 1) * 95 + duration;
    }

    paint(cell, color) {
        const name = HEX_COLORS[color];
        cell.dataset.color = name;
        cell.firstChild.textContent = SYMBOLS[color];
        cell.style.setProperty('--tile-color', `var(--hex-${name})`);
    }

    update() {
        if (this.targets !== this.round.targets) {
            this.targets = this.round.targets;
            this.indicator.hidden = !this.targets.length;
            this.targetCells.forEach((cell, i) => {
                const target = this.targets.find(t => t.index === i);
                if (target) {
                    this.paint(cell, target.color);
                } else {
                    delete cell.dataset.color;
                    cell.firstChild.textContent = '';
                    cell.style.removeProperty('--tile-color');
                }
            });
            this.indicator.setAttribute('aria-label', 'Target: ' + this.targets.map(t =>
                `tile ${t.index + 1}, ${HEX_COLORS[t.color]} (${SYMBOLS[t.color]})`).join('; '));
        }
        this.round.tiles.forEach(({ color, frozenUntil }, i) => {
            const cell = this.cells[i];
            if (cell.dataset.color !== HEX_COLORS[color]) {
                const previous = cell.dataset.color;
                this.paint(cell, color);
                cell.setAttribute('aria-label', `Tile ${i + 1}, ${HEX_COLORS[color]} (${SYMBOLS[color]})`);
                if (previous && !cell.classList.contains('entering')) {
                    cell.style.setProperty('--previous', `var(--hex-${previous})`);
                    cell.dataset.wipeOrigin = BOARD_WIPE_ORIGINS[Math.floor(Math.random() * BOARD_WIPE_ORIGINS.length)];
                    cell.classList.add('wiping');
                }
            }
            const frozen = Boolean(frozenUntil);
            if (frozen) cell.classList.remove('wiping');
            if (cell.getAttribute('aria-pressed') !== String(frozen)) cell.setAttribute('aria-pressed', frozen);
            const freezeOpacity = frozen
                ? Math.max(0, Math.min(1, (frozenUntil - performance.now()) / RULES.freeze))
                : 0;
            cell.style.setProperty('--freeze-opacity', freezeOpacity.toFixed(3));
        });
    }
}

class HexaApp {
    constructor() {
        const storedStats = readStored('hexaStats', {});
        this.stats = { ...EMPTY_STATS, ...storedStats };
        if (storedStats.gamesWithoutExtras === undefined && storedStats.gamesPlayed > 0 && storedStats.powerUpsUsed === 0) {
            this.stats.gamesWithoutExtras = storedStats.gamesPlayed;
        }
        if (storedStats.mostHexagonsInMatch !== undefined && storedStats.mostHexagonsInMatchVersion === undefined) {
            this.stats.mostHexagonsInMatch = 0;
            save('hexaStats', this.stats);
        }
        this.inventory = readStored('hexaInventory', STARTING_INVENTORY);
        this.settings = readStored('hexaSettings', { symbols: false });
        this.clusterWipes = new WeakMap();
        this.bindControls();
        this.applyTheme(Number(readStored('hexaTheme', 0)));
        this.applySettings();
        this.navigateTo(location.hash.slice(1), false);
        history.replaceState({ screen: this.currentScreen }, '');
        window.addEventListener('pageshow', () => {
            if (this.currentScreen === 'home') this.animateHomeLogo();
        });
    }

    bindControls() {
        const params = new URLSearchParams(location.search);
        const showSymbols = queryFlag(params, ['symbols', 'showSymbols', 'showColorSymbols', 'show-symbols', 'show-color-symbols']);
        const showResetStats = queryFlag(params, ['resetStats', 'reset-stats', 'showResetStats', 'show-reset-stats', 'reset']);
        $('#symbols-setting').hidden = !showSymbols;
        $('#reset-stats').hidden = !showResetStats;
        $$('[data-screen]').forEach(btn => {
            if (btn.classList.contains('back-btn')) btn.setAttribute('aria-label', 'Back to Home');
            btn.onclick = () => this.navigateTo(btn.dataset.screen);
        });
        window.onpopstate = () => this.navigateTo(location.hash.slice(1), false);
        $$('.more-tab').forEach(tab => tab.onclick = () => {
            $$('.more-tab').forEach(t => t.classList.toggle('active', t === tab));
            $$('.tab-content').forEach(t => t.classList.toggle('active', t.id === `${tab.dataset.tab}-tab`));
        });
        $$('.theme-option').forEach((option, i) => {
            const swatch = document.createElement('div');
            swatch.className = 'theme-color';
            swatch.style.background = THEMES[i][4];
            option.querySelector('.theme-preview').append(swatch);
            option.onclick = () => {
                this.applyTheme(i);
                save('hexaTheme', i);
            };
        });
        $('#symbols').onchange = event => {
            if (!showSymbols) return;
            this.settings.symbols = event.target.checked;
            this.applySettings();
            save('hexaSettings', this.settings);
        };
        $('#reset-stats').onclick = () => {
            if (showResetStats && confirm('Reset all game statistics? Your boosters and settings will be kept.')) {
                this.stats = { ...EMPTY_STATS };
                save('hexaStats', this.stats);
            }
        };
        $$('.game-board').forEach(grid => {
            grid.onclick = event => {
                const cell = event.target.closest('button[data-index]');
                if (cell) this.tap(Number(cell.dataset.index));
            };
            grid.onanimationend = event => {
                if (event.animationName === 'tile-wipe') event.target.classList.remove('wiping');
                if (event.animationName === 'tile-enter' || event.animationName === 'tile-wipe') {
                    event.target.classList.remove('entering');
                }
            };
        });
        $$('.power-up').forEach(btn => btn.onclick = () => {
            const now = performance.now();
            if (now < (this.gameReadyAt || 0)) return;
            if (this.run?.use(btn.dataset.type, now)) {
                this.stats.powerUpsUsed++;
                if (!this.run.usedExtras) {
                    this.run.usedExtras = true;
                    this.stats.gamesWithoutExtras = Math.max(0, (this.stats.gamesWithoutExtras ?? 0) - 1);
                }
                this.saveProgress();
            }
            this.refresh(now);
        });
        $('#play-again').onclick = () => this.navigateTo('play', false);
        $('#tutorial-again').onclick = () => this.navigateTo('tutorial', false);
    }

    applyTheme(index) {
        const theme = THEMES[index] || THEMES[0];
        HEX_COLORS.forEach((name, i) => document.documentElement.style.setProperty(`--hex-${name}`, theme[i]));
        $$('.theme-option').forEach((option, i) => {
            option.classList.toggle('selected', i === index);
            option.querySelector('.theme-radio').classList.toggle('selected', i === index);
        });
    }

    applySettings() {
        document.body.classList.toggle('symbols', this.settings.symbols);
        $('#symbols').checked = this.settings.symbols;
    }

    navigateTo(name, push = true) {
        const screen = document.getElementById(`${name}-screen`) || $('#home-screen');
        clearInterval(this.clock);
        this.stopHomeClusterAnimation();
        $$('.confetti-burst').forEach(el => el.remove());
        this.run = this.lesson = this.view = null;
        this.gameReadyAt = 0;
        this.screen = screen;
        this.currentScreen = screen.id.replace('-screen', '');
        $$('.screen').forEach(item => {
            item.classList.toggle('active', item === screen);
            item.inert = item !== screen;
        });
        if (push) history.pushState({ screen: this.currentScreen }, '', `#${this.currentScreen}`);
        if (this.currentScreen === 'home') {
            this.startHomeClusterAnimation();
            this.animateHomeLogo();
        }
        const now = performance.now();
        if (this.currentScreen === 'stats') {
            this.renderStats();
            this.clock = setInterval(() => this.renderStats(), 60000);
        } else if (this.currentScreen === 'play' || this.currentScreen === 'tutorial') {
            if (this.currentScreen === 'play') {
                this.inventory = { ...STARTING_INVENTORY };
                this.run = new HexRun(now, this.inventory);
                this.run.usedExtras = false;
                this.stats.gamesPlayed++;
                this.stats.gamesWithoutExtras = (this.stats.gamesWithoutExtras ?? 0) + 1;
                this.stats.lastGameAt = Date.now();
                this.saveProgress();
                $('#game-result').hidden = true;
                screen.querySelector('.game-board').hidden = false;
            } else {
                this.startLesson(1, now);
            }
            this.refresh(now);
            this.clock = setInterval(() => this.refresh(performance.now()), 80);
        }
    }

    renderStats() {
        const s = this.stats;
        const values = {
            gamesPlayed: s.gamesPlayed, highScore: s.highScore, roundsCleared: s.roundsCleared,
            highestMultiplier: `x${s.highestMultiplier}`, longestStreak: s.longestStreak, powerUpsUsed: s.powerUpsUsed,
            gamesWithoutExtras: s.gamesWithoutExtras, daysSinceLastGame: daysSinceLastGame(s.lastGameAt),
            mostHexagonsInMatch: s.mostHexagonsInMatch
        };
        $$('.stat-card').forEach(card => setText(card.querySelector('.stat-value'), values[card.dataset.stat]));
    }

    saveProgress() {
        save('hexaStats', this.stats);
        save('hexaInventory', this.inventory);
    }

    animateHomeLogo() {
        const logo = $('#home-screen .logo-container');
        if (!logo) return;
        cancelAnimationFrame(this.homeLogoFrame);
        logo.classList.remove('logo-animating');
        void logo.offsetWidth;
        this.homeLogoFrame = requestAnimationFrame(() => {
            logo.classList.add('logo-animating');
        });
    }

    startHomeClusterAnimation() {
        const polygons = $$('.hex-cluster polygon');
        if (!polygons.length) return;

        polygons.forEach(polygon => {
            const original = polygon.getAttribute('fill');
            polygon.dataset.originalColor = original;
            polygon.dataset.currentColor = original;
        });

        clearInterval(this.homeClusterTimer);
        this.homeClusterTimer = setInterval(() => {
            const polygon = polygons[Math.floor(Math.random() * polygons.length)];
            const previous = polygon.dataset.currentColor;
            const original = polygon.dataset.originalColor;
            const background = getComputedStyle(document.documentElement).getPropertyValue('--background').trim() || '#ffffff';
            const target = previous.toLowerCase() === background.toLowerCase() ? original : background;

            const existing = this.clusterWipes.get(polygon);
            if (existing) existing.remove();

            polygon.setAttribute('fill', target);
            polygon.dataset.currentColor = target;

            const overlay = polygon.cloneNode(false);
            overlay.removeAttribute('data-original-color');
            overlay.removeAttribute('data-current-color');
            overlay.setAttribute('fill', previous);
            overlay.dataset.wipeOrigin = WIPE_ORIGINS[Math.floor(Math.random() * WIPE_ORIGINS.length)];
            overlay.classList.add('hex-wipe-overlay');
            polygon.after(overlay);
            this.clusterWipes.set(polygon, overlay);
            overlay.onanimationend = event => {
                if (event.animationName === 'hex-wipe') {
                    overlay.remove();
                    if (this.clusterWipes.get(polygon) === overlay) this.clusterWipes.delete(polygon);
                }
            };
        }, 500);
    }

    stopHomeClusterAnimation() {
        clearInterval(this.homeClusterTimer);
        this.homeClusterTimer = null;
        $$('.hex-wipe-overlay').forEach(overlay => overlay.remove());
        $$('.hex-cluster polygon').forEach(polygon => {
            const original = polygon.dataset.originalColor || polygon.getAttribute('fill');
            polygon.setAttribute('fill', original);
            polygon.dataset.currentColor = original;
        });
    }

    startLesson(step, now) {
        const done = step === 6;
        $('#tutorial-again').hidden = !done;
        this.screen.classList.toggle('complete', done);
        setText($('#tutorial-prompt'), PROMPTS[step - 1] || '');
        const grid = this.screen.querySelector('.game-board');
        grid.inert = done;
        if (done) {
            this.lesson = null;
            clearInterval(this.clock);
            this.screen.querySelector('.pattern-indicator').hidden = true;
            $('#tutorial-again').focus();
            return;
        }
        const round = new HexRound(7, step < 3 ? 0 : step === 5 ? 2 : 1, now);
        if (step === 3 || step === 4) {
            const { index, color } = round.targets[0];
            round.tiles[index].color = step === 3 ? color : (color + 4) % 5;
        }
        this.lesson = { step, round, practiced: new Set() };
    }

    frozenCells(round, now, tappedIndex = -1) {
        return this.view ? this.view.cells.filter((cell, i) =>
            i === tappedIndex || round.tiles[i].frozenUntil > now) : [];
    }

    burstConfetti(frozenCells) {
        if (!frozenCells.length) return;

        const burst = document.createElement('div');
        burst.className = 'confetti-burst';
        burst.setAttribute('aria-hidden', 'true');
        const piecesPerTile = 16;

        for (const cell of frozenCells) {
            const rect = cell.getBoundingClientRect();
            const cx = rect.left + rect.width / 2;
            const cy = rect.top + rect.height / 2;
            for (let k = 0; k < piecesPerTile; k++) {
                const piece = document.createElement('span');
                piece.className = 'confetti-piece';
                const angle = ((k + Math.random() * 0.7) / piecesPerTile) * Math.PI * 2;
                const dist = rect.width * (0.55 + Math.random() * 0.65);
                const startX = cx + (Math.random() - 0.5) * rect.width * 0.35;
                const startY = cy + (Math.random() - 0.5) * rect.height * 0.35;
                const color = HEX_COLORS[Math.floor(Math.random() * HEX_COLORS.length)];
                const rot = (Math.random() < 0.5 ? -1 : 1) * (160 + Math.random() * 200);
                piece.style.left = `${startX.toFixed(1)}px`;
                piece.style.top = `${startY.toFixed(1)}px`;
                piece.style.setProperty('--dx', `${(Math.cos(angle) * dist).toFixed(1)}px`);
                piece.style.setProperty('--dy', `${(Math.sin(angle) * dist).toFixed(1)}px`);
                piece.style.setProperty('--rot', `${rot.toFixed(0)}deg`);
                piece.style.setProperty('--cw', `${(5 + Math.random() * 4).toFixed(1)}px`);
                piece.style.setProperty('--ch', `${(3 + Math.random() * 3).toFixed(1)}px`);
                piece.style.setProperty('--confetti-color', `var(--hex-${color})`);
                burst.append(piece);
            }
        }

        document.body.append(burst);
        setTimeout(() => burst.remove(), 370);
    }

    tap(index) {
        const now = performance.now();
        if (this.run) {
            if (now < (this.gameReadyAt || 0)) return;
            const prevRound = this.run.round;
            const frozenCells = this.frozenCells(prevRound, now, index);
            const selectedHexagons = prevRound.tiles.filter((tile, i) => i === index || tile.frozenUntil > now).length;
            const cleared = this.run.tap(index, now);
            if (cleared) {
                this.burstConfetti(frozenCells);
                this.stats.roundsCleared++;
                this.stats.highScore = Math.max(this.stats.highScore, this.run.score);
                this.stats.highestMultiplier = Math.max(this.stats.highestMultiplier, this.run.multiplier);
                this.stats.longestStreak = Math.max(this.stats.longestStreak ?? 0, this.run.streak);
                this.stats.mostHexagonsInMatch = Math.max(this.stats.mostHexagonsInMatch ?? 0, selectedHexagons);
                this.saveProgress();
            }
        } else if (this.lesson) {
            const { step, round, practiced } = this.lesson;
            this.refresh(now);
            if (step !== this.lesson.step) return;
            round.freeze(index, now);
            practiced.add(index);
            const matched = round.matches(now);
            if (matched) this.burstConfetti(this.frozenCells(round, now));
            if ((step === 1 && practiced.size === 3) || matched) this.startLesson(step + 1, now);
        }
        this.refresh(now);
    }

    refresh(now) {
        let round;
        if (this.run) {
            const run = this.run;
            round = run.round;
            if (this.currentScreen === 'play' && !this.view) {
                this.view = new BoardView(this.screen, round, true);
                const entranceDelay = this.view.entranceDuration;
                this.gameReadyAt = now + entranceDelay;
                run.started += entranceDelay;
                run.deadline += entranceDelay;
                round.tiles.forEach(tile => { tile.nextChange += entranceDelay; });
            }
            const gameReady = now >= (this.gameReadyAt || 0);
            if (gameReady) run.tick(now);
            const seconds = gameReady
                ? Math.max(0, Math.ceil((run.deadline - now) / 1000))
                : RULES.round / 1000;
            setText($('#game-time'), seconds);
            $('#game-time').classList.toggle('urgent', seconds <= 5);
            setText($('#game-score'), run.score);
            const combo = $('#game-combo');
            setText(combo, `Streak ${run.streak} \u00b7 ${run.multiplier}\u00d7`);
            for (const btn of $$('.power-up')) {
                const type = btn.dataset.type;
                setText(btn.querySelector('.power-count'), this.inventory[type]);
                btn.disabled = !gameReady || !run.running || !this.inventory[type] ||
                    (type === 'thaw' && !run.round.tiles.some(tile => tile.frozenUntil));
            }
            if (!run.running) {
                clearInterval(this.clock);
                this.screen.querySelector('.game-board').hidden = true;
                this.screen.querySelector('.pattern-indicator').hidden = true;
                $('#game-result').hidden = false;
                setText($('#final-score'), `Final score: ${run.score}`);
                $('#play-again').focus();
                return;
            }
            round = run.round;
        } else if (this.lesson) {
            const { step } = this.lesson;
            const thawed = this.lesson.round.tick(now, step >= 4);
            if (step === 2 && thawed) this.startLesson(3, now);
            round = this.lesson.round;
        } else {
            return;
        }
        if (this.view?.round !== round) {
            const enteringPlayScreen = this.currentScreen === 'play' && !this.view;
            this.view = new BoardView(this.screen, round, enteringPlayScreen);
        }
        else this.view.update();
    }
}

document.addEventListener('DOMContentLoaded', () => { window.hexaApp = new HexaApp(); });
