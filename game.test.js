const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { HexRound, HexRun, RULES, STARTING_INVENTORY } = require('./game');

const newRun = () => new HexRun(0, { ...STARTING_INVENTORY }, () => 0);

function statsHarness(savedStats, date = new Date(2026, 11, 19, 12).getTime(), search = '', storedValues = {}) {
    const stored = new Map();
    if (savedStats) stored.set('hexaStats', JSON.stringify(savedStats));
    for (const [key, value] of Object.entries(storedValues)) stored.set(key, JSON.stringify(value));
    const elements = new Map();
    const screens = new Map();
    const intervals = new Map();
    let intervalId = 0;
    let now = date;
    let performanceTime = 0;
    const cardNames = ['gamesPlayed', 'highScore', 'roundsCleared', 'highestMultiplier', 'longestStreak', 'powerUpsUsed',
        'gamesWithoutExtras', 'daysSinceLastGame', 'mostHexagonsInMatch'];
    const makeElement = () => {
        const classes = new Set();
        let text = '';
        return {
            get textContent() { return text; }, set textContent(value) { text = String(value); },
            dataset: {}, children: [],
            classList: {
                contains(name) { return classes.has(name); },
                toggle(name, force) { if (force) classes.add(name); else classes.delete(name); },
                add(name) { classes.add(name); }, remove(name) { classes.delete(name); }
            },
            style: { setProperty() {} },
            setAttribute() {}, append() {}, remove() {}, focus() {},
            querySelector(selector) {
                return this.children.find(child => child.selector === selector);
            }
        };
    };
    const element = key => {
        if (!elements.has(key)) elements.set(key, makeElement());
        return elements.get(key);
    };
    element('#symbols-setting').hidden = true;
    element('#reset-stats').hidden = true;
    const screen = name => {
        if (!screens.has(name)) {
            const item = makeElement();
            item.id = `${name}-screen`;
            item.children.push({ ...makeElement(), selector: '.game-board' },
                { ...makeElement(), selector: '.pattern-indicator' });
            screens.set(name, item);
        }
        return screens.get(name);
    };
    const cards = cardNames.map(name => {
        const card = makeElement();
        card.dataset.stat = name;
        const value = makeElement();
        value.selector = '.stat-value';
        card.children.push(value);
        return card;
    });
    const boosters = ['time', 'skip', 'thaw'].map(type => {
        const button = makeElement();
        button.dataset.type = type;
        return button;
    });
    const document = {
        addEventListener() {}, documentElement: makeElement(), body: makeElement(),
        createElement: makeElement,
        getElementById: id => screen(id.replace('-screen', '')),
        querySelector: selector => {
            if (selector === '#home-screen') return screen('home');
            return element(selector);
        },
        querySelectorAll: selector => ({
            '.stat-card': cards, '.power-up': boosters,
            '.screen': [...screens.values()]
        })[selector] || []
    };
    for (const name of ['home', 'play', 'stats', 'tutorial', 'more']) screen(name);
    const FakeDate = class extends Date { static now() { return now; } };
    const { HexaApp } = vm.runInNewContext(
        fs.readFileSync(require.resolve('./app'), 'utf8') + '\n({ HexaApp });',
        {
            Date: FakeDate, HexRun, HexRound, RULES, STARTING_INVENTORY, HEX_COLORS: ['orange', 'green', 'blue', 'purple', 'pink'],
            URLSearchParams, document, window: { addEventListener() {} }, location: { hash: '#stats', search },
            history: { replaceState() {}, pushState() {} },
            performance: { now: () => performanceTime },
            localStorage: {
                getItem: key => stored.get(key) ?? null,
                setItem: (key, value) => stored.set(key, value)
            },
            setInterval: callback => { intervals.set(++intervalId, callback); return intervalId; },
            clearInterval: id => intervals.delete(id),
            requestAnimationFrame() {}, cancelAnimationFrame() {}, confirm: () => true
        }
    );
    const app = new HexaApp();
    app.refresh = () => {};
    return {
        app, boosters, stored, intervals, get date() { return now; }, set date(value) { now = value; },
        set time(value) { performanceTime = value; },
        values: () => Object.fromEntries(cards.map(card => [card.dataset.stat, card.children[0].textContent])),
        reset: () => element('#reset-stats').onclick(),
        symbolsSetting: element('#symbols-setting'), symbols: element('#symbols'), resetButton: element('#reset-stats'),
        body: document.body
    };
}

test('More settings controls are hidden by default and independently enabled via query string', () => {
    const html = fs.readFileSync(require.resolve('./index.html'), 'utf8');
    assert.match(html, /<label id="symbols-setting" hidden><input id="symbols" type="checkbox"> Show color symbols<\/label>/);
    assert.match(html, /<button id="reset-stats" hidden>Reset stats<\/button>/);
    for (const [query, symbols, reset] of [
        ['', false, false],
        ['?unrelated=true', false, false],
        ['?symbols=false&resetStats=0', false, false],
        ['?symbols=true', true, false],
        ['?resetStats=true', false, true],
        ['?symbols=1&resetStats=1', true, true],
        ['?symbols&resetStats', true, true],
        ['?showColorSymbols=true&reset-stats=true', true, true],
        ['?showSymbols=true&reset=true', true, true],
        ['?showResetStats=true', false, true],
        ['?show-reset-stats=true', false, true],
        ['?show-color-symbols=true&show-symbols=false', true, false]
    ]) {
        const h = statsHarness(null, undefined, query);
        assert.equal(h.symbolsSetting.hidden, !symbols, query);
        assert.equal(h.resetButton.hidden, !reset, query);
    }
});

test('saved symbols still apply when hidden and enabled controls preserve settings and boosters', () => {
    const saved = { gamesPlayed: 3, highScore: 25 };
    const savedValues = {
        hexaSettings: { symbols: true },
        hexaInventory: { time: 2, skip: 3, thaw: 4 }
    };
    const hidden = statsHarness(saved, undefined, '', savedValues);
    assert.equal(hidden.symbols.checked, true);
    assert.equal(hidden.body.classList.contains('symbols'), true);
    hidden.symbols.onchange({ target: { checked: false } });
    assert.equal(hidden.app.settings.symbols, true);
    hidden.reset();
    assert.equal(hidden.app.stats.gamesPlayed, 3);
    assert.equal(hidden.stored.get('hexaStats'), JSON.stringify(saved));
    const savedSymbols = statsHarness(saved, undefined, '?symbols=true', savedValues);
    assert.equal(savedSymbols.symbols.checked, true);
    savedSymbols.symbols.onchange({ target: { checked: false } });
    assert.equal(savedSymbols.body.classList.contains('symbols'), false);
    assert.deepEqual(JSON.parse(savedSymbols.stored.get('hexaSettings')), { symbols: false });
    savedSymbols.symbols.onchange({ target: { checked: true } });
    assert.equal(savedSymbols.body.classList.contains('symbols'), true);
    assert.equal(savedSymbols.symbols.checked, true);
    assert.deepEqual(JSON.parse(savedSymbols.stored.get('hexaSettings')), { symbols: true });
    savedSymbols.reset();
    assert.equal(savedSymbols.app.stats.gamesPlayed, 3);
    const restored = statsHarness(saved, undefined, '?resetStats=true', savedValues);
    restored.reset();
    assert.equal(restored.app.stats.gamesPlayed, 0);
    assert.equal(JSON.parse(restored.stored.get('hexaSettings')).symbols, true);
    assert.deepEqual(JSON.parse(restored.stored.get('hexaInventory')), { time: 2, skip: 3, thaw: 4 });
});

test('starting and replaying a game resets and persists every booster to five', () => {
    const stored = new Map();
    const screen = { id: 'play-screen', querySelector: () => ({ hidden: true }) };
    const HexaApp = vm.runInNewContext(
        fs.readFileSync(require.resolve('./app'), 'utf8') + '\nHexaApp;',
        {
            HexRun, STARTING_INVENTORY,
            document: {
                addEventListener() {},
                getElementById: () => screen,
                querySelector: () => ({ hidden: false }),
                querySelectorAll: () => []
            },
            performance: { now: () => 0 },
            localStorage: { setItem: (key, value) => stored.set(key, JSON.parse(value)) },
            clearInterval() {},
            setInterval() {}
        }
    );
    const app = Object.create(HexaApp.prototype);
    app.stats = { gamesPlayed: 0 };
    app.stopHomeClusterAnimation = app.refresh = () => {};
    for (const inventory of [{ time: 0, skip: 2, thaw: 14 }, { time: 9, skip: 0, thaw: 1 }]) {
        app.inventory = inventory;
        app.navigateTo('play', false);
        assert.deepEqual({ ...app.inventory }, { time: 5, skip: 5, thaw: 5 });
        assert.equal(app.run.inventory, app.inventory);
        assert.deepEqual(stored.get('hexaInventory'), { time: 5, skip: 5, thaw: 5 });
        assert.equal(app.run.use('time', 0), true);
        assert.equal(app.run.use('skip', 0), true);
        assert.deepEqual({ ...app.inventory }, { time: 4, skip: 4, thaw: 5 });
    }
    assert.equal(app.stats.gamesPlayed, 2);
});

test('stats start empty, track starts and only the first booster in each run, and reset', () => {
    const h = statsHarness(null, undefined, '?resetStats=true');
    assert.deepEqual(h.values(), {
        gamesPlayed: '0', highScore: '0', roundsCleared: '0', highestMultiplier: 'x1', longestStreak: '0', powerUpsUsed: '0',
        gamesWithoutExtras: '0', daysSinceLastGame: '\u2014', mostHexagonsInMatch: '0'
    });

    h.app.navigateTo('play', false);
    assert.equal(h.app.stats.gamesWithoutExtras, 1);
    assert.equal(h.app.stats.mostHexagonsInMatch, 0);
    assert.equal(h.app.stats.lastGameAt, h.date);
    h.boosters[2].onclick();
    assert.equal(h.app.stats.gamesWithoutExtras, 1);
    h.app.run.round.freeze(0, 0);
    h.boosters[2].onclick();
    h.boosters[0].onclick();
    h.boosters[1].onclick();
    assert.equal(h.app.stats.powerUpsUsed, 3);
    assert.equal(h.app.stats.gamesWithoutExtras, 0);
    assert.equal(JSON.parse(h.stored.get('hexaStats')).gamesWithoutExtras, 0);

    h.app.navigateTo('play', false);
    h.app.navigateTo('home', false);
    h.app.navigateTo('play', false);
    assert.equal(h.app.stats.gamesPlayed, 3);
    assert.equal(h.app.stats.gamesWithoutExtras, 2);
    assert.equal(h.app.stats.mostHexagonsInMatch, 0);
    h.app.navigateTo('stats', false);
    assert.equal(h.values().daysSinceLastGame, '0');
    assert.equal(h.values().gamesWithoutExtras, '2');

    h.reset();
    assert.deepEqual(JSON.parse(h.stored.get('hexaStats')), {
        gamesPlayed: 0, highScore: 0, roundsCleared: 0, highestMultiplier: 1, longestStreak: 0, powerUpsUsed: 0,
        gamesWithoutExtras: 0, lastGameAt: null, mostHexagonsInMatch: 0, mostHexagonsInMatchVersion: 1
    });
    h.app.navigateTo('stats', false);
    assert.equal(h.values().daysSinceLastGame, '\u2014');
    assert.equal(h.values().mostHexagonsInMatch, '0');
});

test('days since last game counts local calendar days and updates while stats is open', () => {
    const first = new Date(2026, 11, 18, 23, 59).getTime();
    const h = statsHarness(null, first);
    h.app.navigateTo('play', false);
    h.date = new Date(2026, 11, 19, 0, 1).getTime();
    h.app.navigateTo('stats', false);
    assert.equal(h.values().daysSinceLastGame, '1');
    h.date = new Date(2026, 11, 22, 1).getTime();
    for (const callback of h.intervals.values()) callback();
    assert.equal(h.values().daysSinceLastGame, '4');
    h.date = first - 86400000;
    h.app.navigateTo('stats', false);
    assert.equal(h.values().daysSinceLastGame, '0');
    h.app.navigateTo('tutorial', false);
    assert.equal(h.app.stats.gamesPlayed, 1);
    assert.equal(h.app.stats.gamesWithoutExtras, 1);
    assert.equal(h.app.stats.lastGameAt, first);
});

test('longest streak persists uncapped clean clears across mistakes, skips, timeouts, new games and tutorial', () => {
    const h = statsHarness();
    h.app.navigateTo('play', false);
    const prepare = () => {
        h.app.run.round.tiles.forEach(tile => { tile.nextChange = 100000; tile.color = 0; });
        h.app.run.round.targets = [{ index: 0, color: 0 }];
    };
    for (let streak = 1; streak <= 8; streak++) {
        prepare();
        h.app.tap(0);
        assert.equal(h.app.stats.longestStreak, streak);
        assert.equal(JSON.parse(h.stored.get('hexaStats')).longestStreak, streak);
    }
    assert.equal(h.app.run.multiplier, 3);
    prepare();
    h.app.tap(1);
    h.app.tap(0);
    assert.equal(h.app.run.streak, 0);
    assert.equal(h.app.stats.longestStreak, 8);
    prepare();
    h.app.tap(0);
    h.boosters[1].onclick();
    assert.equal(h.app.stats.longestStreak, 8);
    h.app.run.tick(h.app.run.deadline);
    assert.equal(h.app.stats.longestStreak, 8);
    const reloaded = statsHarness(JSON.parse(h.stored.get('hexaStats')), undefined, '?resetStats=true');
    assert.equal(reloaded.values().longestStreak, '8');
    reloaded.app.navigateTo('play', false);
    assert.equal(reloaded.app.run.streak, 0);
    assert.equal(reloaded.app.stats.longestStreak, 8);
    reloaded.app.navigateTo('tutorial', false);
    reloaded.app.lesson.step = 3;
    reloaded.app.lesson.round.tiles.forEach(tile => { tile.color = 0; });
    reloaded.app.lesson.round.targets = [{ index: 0, color: 0 }];
    reloaded.app.tap(0);
    assert.equal(reloaded.app.stats.longestStreak, 8);
    reloaded.reset();
    reloaded.app.navigateTo('stats', false);
    assert.equal(reloaded.values().longestStreak, '0');
    assert.equal(JSON.parse(reloaded.stored.get('hexaStats')).longestStreak, 0);
});

test('legacy stats infer known booster-free games without inventing dates or selection records', () => {
    const noExtras = statsHarness({ gamesPlayed: 3, highScore: 55, roundsCleared: 8, highestMultiplier: 3, powerUpsUsed: 0 });
    assert.equal(noExtras.app.stats.gamesWithoutExtras, 3);
    assert.equal(noExtras.values().mostHexagonsInMatch, '0');
    assert.equal(noExtras.values().daysSinceLastGame, '\u2014');
    assert.equal(noExtras.values().longestStreak, '0');

    const mixed = statsHarness({ gamesPlayed: 3, highScore: 15, roundsCleared: 3, highestMultiplier: 1, powerUpsUsed: 2 });
    assert.equal(mixed.app.stats.gamesWithoutExtras, 0);
    assert.equal(mixed.values().mostHexagonsInMatch, '0');
    assert.equal(mixed.values().daysSinceLastGame, '\u2014');
    mixed.app.navigateTo('play', false);
    assert.equal(mixed.app.stats.gamesWithoutExtras, 1);
    assert.equal(mixed.values().gamesWithoutExtras, '0');
    mixed.app.navigateTo('stats', false);
    assert.equal(mixed.values().gamesWithoutExtras, '1');
    assert.equal(mixed.values().daysSinceLastGame, '0');
});

test('older board-size records are discarded while new selection records are preserved', () => {
    for (const previous of [7, 19]) {
        const h = statsHarness({ gamesPlayed: 2, roundsCleared: 4, mostHexagonsInMatch: previous });
        assert.equal(h.values().mostHexagonsInMatch, '0');
        assert.equal(JSON.parse(h.stored.get('hexaStats')).mostHexagonsInMatch, 0);
        assert.equal(JSON.parse(h.stored.get('hexaStats')).mostHexagonsInMatchVersion, 1);
    }
    const h = statsHarness({ mostHexagonsInMatch: 4, mostHexagonsInMatchVersion: 1 });
    assert.equal(h.values().mostHexagonsInMatch, '4');
});

test('most hexagons records distinct selected tiles only when a pattern is successfully matched', () => {
    const h = statsHarness();
    h.app.navigateTo('play', false);
    const round = h.app.run.round;
    round.tiles.forEach(tile => { tile.nextChange = 100000; tile.color = 0; });
    round.targets = [{ index: 0, color: 0 }, { index: 1, color: 0 }];
    h.app.tap(2);
    h.app.tap(2);
    h.app.tap(3);
    h.app.tap(0);
    assert.equal(h.app.stats.mostHexagonsInMatch, 0);
    h.app.tap(1);
    assert.equal(h.app.stats.mostHexagonsInMatch, 4);
    assert.equal(JSON.parse(h.stored.get('hexaStats')).mostHexagonsInMatch, 4);
    h.app.run.round.tiles.forEach(tile => { tile.nextChange = 100000; tile.color = 0; });
    h.app.run.round.targets = [{ index: 0, color: 0 }];
    h.app.tap(0);
    assert.equal(h.app.stats.mostHexagonsInMatch, 4);
    h.app.navigateTo('play', false);
    assert.equal(h.app.stats.mostHexagonsInMatch, 4);
    h.app.navigateTo('stats', false);
    assert.equal(h.values().mostHexagonsInMatch, '4');
});

test('thawed selections and unsuccessful matches do not count, and an expanded board is not itself a match', () => {
    const h = statsHarness();
    h.app.navigateTo('play', false);
    h.app.run.score = 50;
    h.app.run.round.tiles.forEach(tile => { tile.nextChange = 100000; tile.color = 0; });
    h.app.run.round.targets = [{ index: 0, color: 0 }];
    h.app.tap(2);
    h.time = RULES.freeze + 1;
    h.app.tap(0);
    assert.equal(h.app.run.score, 55);
    assert.equal(h.app.run.round.tiles.length, 19);
    assert.equal(h.app.stats.mostHexagonsInMatch, 1);
    h.app.run.round.tiles.forEach(tile => { tile.nextChange = 100000; tile.color = 0; });
    h.app.run.round.targets = [{ index: 0, color: 0 }, { index: 1, color: 0 }];
    h.app.tap(2);
    h.app.tap(3);
    h.app.tap(4);
    h.boosters[1].onclick();
    assert.equal(h.app.stats.mostHexagonsInMatch, 1);
    h.app.navigateTo('tutorial', false);
    h.app.lesson.round.tiles.forEach(tile => { tile.color = 0; });
    h.app.lesson.round.targets = [{ index: 0, color: 0 }, { index: 1, color: 0 }];
    h.app.lesson.step = 5;
    h.app.tap(0);
    h.app.tap(1);
    assert.equal(h.app.stats.mostHexagonsInMatch, 1);
});

test('stats markup exposes the new metrics and Games tiles suppress pointer selection', () => {
    const html = fs.readFileSync(require.resolve('./index.html'), 'utf8');
    const css = fs.readFileSync(require.resolve('./styles.css'), 'utf8');
    for (const [key, label] of Object.entries({
        gamesWithoutExtras: 'Games Without Extras', daysSinceLastGame: 'Days Since Last Game',
        mostHexagonsInMatch: 'Most Hexagons in a Match', longestStreak: 'Longest Streak'
    })) {
        assert.match(html, new RegExp(`data-stat="${key}"[^>]*>\\s*<div class="stat-value">[^<]+</div>\\s*<div class="stat-label">${label}</div>`));
    }
    assert.match(css, /\.game-tile\s*\{[^}]*-webkit-tap-highlight-color:\s*transparent;[^}]*user-select:\s*none;/);
    assert.match(css, /\.game-tile:focus:not\(:focus-visible\)\s*\{\s*outline:\s*none;/);
    assert.doesNotMatch(css, /\.game-tile:active/);
    assert.match(css, /\.game-tile:focus-visible\s*\{\s*outline:/);
    const assetVersions = [...html.matchAll(/(?:styles\.css|game\.js|app\.js|pwa\.js)\?v=([^"]+)/g)].map(match => match[1]);
    const worker = fs.readFileSync(require.resolve('./sw.js'), 'utf8');
    assert.equal(assetVersions.length, 4);
    assert.equal(new Set(assetVersions).size, 1);
    assert.equal(worker.match(/const VERSION = '([^']+)'/)[1], assetVersions[0]);
});

test('More Games includes accessible external tiles for Squared and Cirque', () => {
    const html = fs.readFileSync(require.resolve('./index.html'), 'utf8');
    const games = html.match(/<div id="games-tab"[\s\S]*?<div class="games-grid">([\s\S]*?)<\/div>\s*<\/div>/)[1];
    const tiles = [...games.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)];
    assert.equal(tiles.length, 2);
    for (const [index, [name, url]] of [
        ['Squared', 'https://squared.alaug.com'],
        ['Cirque', 'https://cirque.alaug.com']
    ].entries()) {
        const [, attributes, content] = tiles[index];
        assert.match(attributes, /class="game-tile"/);
        assert.ok(attributes.includes(`href="${url}"`));
        assert.match(attributes, /target="_blank"/);
        assert.match(attributes, /rel="noopener noreferrer"/);
        assert.match(content, /<span class="game-tile-icon-wrap">/);
        assert.ok(content.includes(`<span class="game-tile-name">${name}</span>`));
    }
    assert.match(tiles[0][2], /<svg class="game-tile-icon"[^>]*aria-hidden="true">/);
    assert.match(tiles[1][2], /<img class="game-tile-icon" src="https:\/\/cirque\.alaug\.com\/apple-touch-icon\.png" alt="" width="72" height="72">/);
});

test('power-ups suppress pointer selection highlights while retaining keyboard focus', () => {
    const css = fs.readFileSync(require.resolve('./styles.css'), 'utf8');
    assert.match(css, /\.power-up\s*\{[^}]*-webkit-tap-highlight-color:\s*transparent;[^}]*user-select:\s*none;/);
    assert.match(css, /\.power-up:focus:not\(:focus-visible\)\s*\{\s*outline:\s*none;/);
    assert.doesNotMatch(css, /\.power-up:(?:hover|active)/);
    assert.match(css, /\.power-up:focus-visible\s*\{\s*outline:\s*2px solid/);
});

test('all screens use a fixed viewport and boards size to their available height', () => {
    const html = fs.readFileSync(require.resolve('./index.html'), 'utf8');
    const css = fs.readFileSync(require.resolve('./styles.css'), 'utf8');
    assert.match(css, /html\s*\{[^}]*overflow:\s*hidden;[^}]*overscroll-behavior:\s*none;/);
    assert.match(css, /body\s*\{[^}]*position:\s*fixed;[^}]*height:\s*100dvh;[^}]*overflow:\s*hidden;[^}]*overscroll-behavior:\s*none;/);
    assert.match(css, /\.screen\s*\{[^}]*height:\s*100%;[^}]*overflow:\s*clip;/);
    assert.match(css, /\.screen-content\s*\{[^}]*flex:\s*1;[^}]*min-height:\s*0;/);
    assert.match(css, /\.game-board-container\s*\{[^}]*min-height:\s*0;[^}]*container-type:\s*size;/);
    assert.match(css, /\.tutorial-board-container\s*\{[^}]*min-height:\s*0;[^}]*container-type:\s*size;/);
    assert.match(css, /\.game-board\.expanded\s*\{[^}]*100cqh/);
    assert.match(html, /<div class="tutorial-board-container">\s*<div class="game-board"><\/div>\s*<\/div>/);
});

test('color changes randomly select any of the other available colors', () => {
    let randomValue = 0;
    const round = new HexRound(7, 1, 0, () => randomValue);
    const tile = round.tiles[0];
    for (let color = 0; color < 5; color++) {
        const selected = new Set();
        for (const value of [0, 0.25, 0.5, 0.75, 0.999999]) {
            randomValue = value;
            tile.color = color;
            tile.nextChange = RULES.cycle;
            round.tick(RULES.cycle);
            assert.notEqual(tile.color, color);
            selected.add(tile.color);
        }
        assert.deepEqual([...selected].sort(), [0, 1, 2, 3, 4].filter(other => other !== color));
    }
});

test('delayed ticks select a random color and preserve the change schedule', () => {
    let randomValue = 0;
    const round = new HexRound(7, 1, 0, () => randomValue);
    const tile = round.tiles[0];
    randomValue = 0.5;
    tile.nextChange = RULES.cycle;
    round.tick(2 * RULES.cycle + 100);
    assert.equal(tile.color, 3);
    assert.equal(tile.nextChange, 3 * RULES.cycle);
    randomValue = 0.999999;
    round.tick(3 * RULES.cycle - 1);
    assert.equal(tile.color, 3);
    round.tick(3 * RULES.cycle);
    assert.equal(tile.color, 2);
    assert.equal(tile.nextChange, 4 * RULES.cycle);
});

test('a freeze locks color, can be renewed, then automatically thaws and resumes cycling', () => {
    const round = new HexRound(7, 1, 0, () => 0);
    const tile = round.tiles[0];
    round.freeze(0, 0);
    round.tick(3000);
    assert.equal(tile.color, 0);
    assert.notEqual(round.tiles[1].color, 0);
    round.freeze(0, 3000);
    const thawAt = 3000 + RULES.freeze;
    assert.equal(round.tick(thawAt - 1), false);
    assert.equal(round.tick(thawAt), true);
    assert.equal(tile.frozenUntil, 0);
    round.tick(thawAt + RULES.cycle - 1);
    assert.equal(tile.color, 0);
    round.tick(thawAt + RULES.cycle);
    assert.equal(tile.color, 1);
});

test('a clear needs all required positions frozen in the correct colors at once', () => {
    const run = newRun();
    run.round.tiles.forEach(tile => { tile.nextChange = 100000; });
    const originalRound = run.round;
    const originalTiles = run.round.tiles;
    assert.equal(run.tap(0, 100), true);
    assert.equal(run.round, originalRound);
    assert.equal(run.round.tiles, originalTiles);
    assert.equal(run.tap(0, 200), true);
    assert.deepEqual(run.round.targets, [{ index: 0, color: 0 }, { index: 1, color: 0 }]);
    assert.equal(run.tap(0, 300), false);
    assert.equal(run.tap(2, 400), false);
    assert.equal(run.multiplier, 1);
    assert.equal(run.tap(1, 500), true);
    assert.equal(run.score, 15);
    assert.equal(run.deadline, 20500);
    run.tick(1500);
    assert.equal(run.tap(0, 1500), false);
    assert.equal(run.tap(1, 1500), true);
    assert.equal(run.clears, 4);
});

test('a clear preserves independent color-change schedules for frozen and unfrozen tiles', () => {
    const run = newRun();
    const round = run.round;
    round.targets = [{ index: 0, color: 0 }, { index: 1, color: 0 }];
    const schedules = [100, 2300, 2500, 2200, 3000, 3200, 3400];
    round.tiles.forEach((tile, index) => { tile.nextChange = schedules[index]; });

    assert.equal(run.tap(0, 50), false);
    round.freeze(3, 50);
    assert.equal(run.tap(1, 2200), true);
    assert.equal(run.round, round);
    assert.ok(round.tiles.every(tile => tile.frozenUntil === 0));
    assert.deepEqual(round.tiles.map(tile => tile.nextChange), [3900, 2300, 2500, 4100, 3000, 3200, 3400]);

    run.tick(2300);
    assert.equal(round.tiles[1].color, 1);
    assert.equal(round.tiles[2].color, 0);
    run.tick(2500);
    assert.equal(round.tiles[2].color, 1);
    assert.equal(round.tiles[0].color, 0);
    run.tick(3900);
    assert.equal(round.tiles[0].color, 1);
    assert.equal(round.tiles[3].color, 0);
    run.tick(4100);
    assert.equal(round.tiles[3].color, 1);
});

test('successive clears update the visible targets without replacing the board', () => {
    class Element {
        constructor() {
            this.children = [];
            this.dataset = {};
            this.attributes = {};
            this.textContent = '';
            this.style = {
                properties: {},
                setProperty(name, value) { this.properties[name] = value; },
                removeProperty(name) { delete this.properties[name]; }
            };
            this.classList = { contains: () => false, toggle() {}, add() {}, remove() {} };
        }
        append(child) { this.children.push(child); }
        replaceChildren() { this.children = []; }
        get firstChild() { return this.children[0]; }
        setAttribute(name, value) { this.attributes[name] = String(value); }
        getAttribute(name) { return this.attributes[name]; }
    }

    let now = 0;
    const board = new Element();
    const indicator = new Element();
    const screen = { querySelector: selector => selector === '.game-board' ? board : indicator };
    const { BoardView, HexaApp } = vm.runInNewContext(
        fs.readFileSync(require.resolve('./app'), 'utf8') + '\n({ BoardView, HexaApp });',
        {
            HEX_COLORS: ['orange', 'green', 'blue', 'purple', 'pink'],
            RULES,
            document: { createElement: () => new Element(), addEventListener() {} },
            performance: { now: () => now }
        }
    );
    const values = [];
    const run = new HexRun(0, { ...STARTING_INVENTORY }, () => values.length ? values.shift() : 0);
    run.round.tiles.forEach(tile => { tile.nextChange = 100000; });
    run.round.tiles[3].color = 2;
    const view = new BoardView(screen, run.round);
    const cells = [...view.cells];
    const miniCells = indicator.children.flatMap(row => row.children);
    const app = Object.create(HexaApp.prototype);
    Object.assign(app, {
        run, view, stats: { roundsCleared: 0, highScore: 0, highestMultiplier: 1 },
        refresh: () => view.update(), saveProgress() {},
        burstConfetti(cells) { this.lastBurst = cells; }
    });

    values.push(0.5, 0.4);
    now = 100;
    app.tap(0);
    assert.equal(run.clears, 1);
    assert.equal(view.cells[0], cells[0]);
    assert.equal(miniCells[0].dataset.color, undefined);
    assert.equal(miniCells[0].firstChild.textContent, '');
    assert.equal(miniCells[0].style.properties['--tile-color'], undefined);
    assert.equal(miniCells[3].dataset.color, 'blue');
    assert.equal(indicator.getAttribute('aria-label'), 'Target: tile 4, blue (~)');
    assert.deepEqual(Array.from(app.lastBurst), [cells[0]]);

    values.push(0, 0, 0.5, 0.2);
    now = 200;
    app.tap(3);
    assert.equal(run.clears, 2);
    assert.equal(run.score, 10);
    assert.equal(miniCells[3].dataset.color, undefined);
    assert.equal(miniCells[0].dataset.color, 'orange');
    assert.equal(miniCells[4].dataset.color, 'green');
    assert.equal(indicator.getAttribute('aria-label'), 'Target: tile 1, orange (+); tile 5, green (=)');
    assert.deepEqual(Array.from(app.lastBurst), [cells[3]]);
    assert.deepEqual(Array.from(view.cells), cells);
});

test('streak thresholds apply to the scoring clear and cap at x3 without capping the streak', () => {
    const run = newRun();
    run.round.tiles.forEach(tile => { tile.nextChange = 100000; });
    const multipliers = [1, 1, 2, 2, 2, 3, 3, 3, 3];
    for (let i = 1; i <= multipliers.length; i++) {
        run.round.tiles.forEach(tile => { tile.nextChange = 100000; });
        for (const t of run.round.targets) run.tap(t.index, i * 100);
        assert.equal(run.streak, i);
        assert.equal(run.multiplier, multipliers[i - 1]);
    }
    assert.equal(run.score, 100);
    assert.deepEqual(run.inventory, { time: 6, skip: 6, thaw: 6 });
    for (const score of [54, 55]) {
        run.score = score;
        run.startRound(700);
        assert.deepEqual(run.round.rows, score < 55 ? [2, 3, 2] : [3, 4, 5, 4, 3]);
        assert.equal(run.round.tiles.length, score < 55 ? 7 : 19);
    }
});

test('the large grid generates two to five distinct targets on starts, skips and subsequent rounds', () => {
    let random = 0;
    const run = new HexRun(0, { ...STARTING_INVENTORY }, () => random);
    for (const [value, count] of [[0, 2], [0.25, 3], [0.5, 4], [0.999999, 5]]) {
        random = value;
        run.score = 55;
        run.startRound(0);
        assert.equal(run.round.tiles.length, 19);
        assert.equal(run.round.targets.length, count);
        assert.equal(new Set(run.round.targets.map(target => target.index)).size, count);
        const board = run.round;
        assert.equal(run.use('skip', 0), true);
        assert.equal(run.round.targets.length, count);
        const skippedBoard = run.round;
        run.advanceRound(0);
        assert.equal(run.round, skippedBoard);
        assert.notEqual(run.round, board);
        assert.equal(run.round.targets.length, count);
        assert.equal(new Set(run.round.targets.map(target => target.index)).size, count);
    }

    run.score = 0;
    run.clears = 0;
    run.startRound(0);
    assert.equal(run.round.targets.length, 1);
    run.clears = 1;
    run.advanceRound(0);
    assert.equal(run.round.targets.length, 1);
    run.clears = 2;
    run.advanceRound(0);
    assert.equal(run.round.targets.length, 2);
});

test('five targets must all be frozen in the right colors to clear and are recorded in stats', () => {
    const h = statsHarness();
    h.app.navigateTo('play', false);
    const run = h.app.run;
    run.random = () => 0.999999;
    run.score = 55;
    run.startRound(0);
    const round = run.round;
    assert.equal(round.targets.length, 5);
    round.tiles.forEach(tile => { tile.nextChange = 100000; });
    for (const target of round.targets) round.tiles[target.index].color = target.color;
    for (const target of round.targets.slice(0, -1)) {
        h.app.tap(target.index);
        assert.equal(run.clears, 0);
        assert.equal(h.app.stats.mostHexagonsInMatch, 0);
    }
    const last = round.targets.at(-1);
    round.tiles[last.index].color = (last.color + 1) % 5;
    h.app.tap(last.index);
    assert.equal(run.clears, 0);
    round.tiles[last.index].color = last.color;
    h.app.tap(last.index);
    assert.equal(run.clears, 1);
    assert.equal(run.round, round);
    assert.equal(h.app.stats.mostHexagonsInMatch, 5);
    assert.equal(JSON.parse(h.stored.get('hexaStats')).mostHexagonsInMatch, 5);
});

test('slow clean clears, natural thawing, time and thaw boosters preserve the streak', () => {
    for (const elapsed of [10000, 10001, 20001]) {
        const run = newRun();
        run.tap(0, 0);
        run.tap(0, 0);
        run.use('time', 100);
        run.tick(elapsed);
        for (const target of run.round.targets) {
            run.round.tiles[target.index].color = target.color;
            run.round.tiles[target.index].nextChange = 100000;
        }
        assert.equal(run.tap(0, elapsed), false);
        run.tick(elapsed + RULES.freeze);
        assert.equal(run.streak, 2);
        assert.equal(run.tap(0, elapsed + RULES.freeze), false);
        assert.equal(run.use('thaw', elapsed + RULES.freeze), true);
        assert.equal(run.streak, 2);
        assert.equal(run.tap(0, elapsed + RULES.freeze), false);
        assert.equal(run.tap(1, elapsed + RULES.freeze), true);
        assert.equal(run.streak, 3);
        assert.equal(run.multiplier, 2);
        assert.equal(run.score, 20);
    }
});

test('wrong position or color resets immediately; the dirty clear cannot restart the streak', () => {
    for (const wrongIndex of [0, 2]) {
        const run = newRun();
        run.round.tiles.forEach(tile => { tile.nextChange = 100000; });
        for (let i = 0; i < 3; i++) {
            for (const target of run.round.targets) run.tap(target.index, 0);
        }
        if (wrongIndex === 0) run.round.tiles[0].color = 1;
        assert.equal(run.tap(wrongIndex, 0), false);
        assert.equal(run.streak, 0);
        assert.equal(run.multiplier, 1);
        run.round.tiles[0].color = 0;
        run.tap(0, 0);
        assert.equal(run.tap(1, 0), true);
        assert.equal(run.streak, 0);
        assert.equal(run.score, 25);
        run.tap(0, 0);
        assert.equal(run.tap(1, 0), true);
        assert.equal(run.streak, 1);
    }
});

test('skip and timeout reset a built streak; a new run starts at zero', () => {
    for (const action of ['skip', 'timeout']) {
        const run = newRun();
        run.round.tiles.forEach(tile => { tile.nextChange = 100000; });
        for (let i = 0; i < 3; i++) {
            for (const target of run.round.targets) run.tap(target.index, 0);
        }
        if (action === 'skip') assert.equal(run.use('skip', 0), true);
        else assert.equal(run.tap(0, run.deadline), false);
        assert.equal(run.streak, 0);
        assert.equal(run.multiplier, 1);
        assert.equal(run.score, 20);
    }
    assert.equal(newRun().streak, 0);
    assert.equal(newRun().multiplier, 1);
});

test('only usable boosters spend stock; skips do not score and expired sessions reject input', () => {
    const run = newRun();
    run.inventory.time = 0;
    assert.equal(run.use('time', 0), false);
    assert.equal(run.use('thaw', 0), false);
    run.tap(1, 50);
    run.tap(2, 51);
    assert.equal(run.use('thaw', 100), true);
    assert.ok(run.round.tiles.every(tile => !tile.frozenUntil));
    assert.equal(run.use('skip', 200), true);
    assert.equal(run.score, 0);
    assert.equal(run.deadline, 20200);
    run.inventory.time++;
    assert.equal(run.use('time', 20199), true);
    assert.equal(run.deadline, 20200 + RULES.bonusTime);
    assert.equal(run.tap(0, run.deadline), false);
    assert.equal(run.running, false);
    assert.equal(run.use('skip', run.deadline), false);
    assert.deepEqual(run.inventory, { time: 0, skip: 4, thaw: 4 });
});

test('gameboard entrance assigns each hexagon its wipe direction and ignores color-change wipes while entering', () => {
    class Element {
        constructor() {
            this.children = [];
            this.dataset = {};
            this.attributes = {};
            this.classes = new Set();
            this.textContent = '';
            this.style = {
                properties: {},
                setProperty(name, value) { this.properties[name] = value; },
                removeProperty(name) { delete this.properties[name]; }
            };
            this.classList = {
                contains: name => this.classes.has(name),
                toggle: (name, force) => force ? this.classes.add(name) : this.classes.delete(name),
                add: name => this.classes.add(name),
                remove: name => this.classes.delete(name)
            };
        }
        append(child) { this.children.push(child); }
        replaceChildren() { this.children = []; }
        get firstChild() { return this.children[0]; }
        setAttribute(name, value) { this.attributes[name] = String(value); }
        getAttribute(name) { return this.attributes[name]; }
    }

    const board = new Element();
    const indicator = new Element();
    const screen = { querySelector: selector => selector === '.game-board' ? board : indicator };
    const { BoardView } = vm.runInNewContext(
        fs.readFileSync(require.resolve('./app'), 'utf8') + '\n({ BoardView });',
        {
            HEX_COLORS: ['orange', 'green', 'blue', 'purple', 'pink'],
            RULES,
            document: { createElement: () => new Element(), addEventListener() {} },
            performance: { now: () => 0 }
        }
    );
    const round = new HexRound(7, 1, 0, () => 0);
    const view = new BoardView(screen, round, true);
    assert.deepEqual(Array.from(view.cells, cell => cell.dataset.wipeOrigin), [
        'bottom-left',  // top-left (0)
        'top-left',     // top-right (1)
        'bottom-right', // leftmost (2)
        'top-left',     // center (3)
        'top-left',     // rightmost (4)
        'right',        // bottom-left (5)
        'top-right'     // bottom-right (6)
    ]);

    round.tiles[5].color = 2;
    view.update();
    assert.equal(view.cells[5].dataset.wipeOrigin, 'right');
    assert.equal(view.cells[5].classList.contains('wiping'), false);
});

test('game starts its color cycles and countdown after the final entrance tile completes', () => {
    class Element {
        constructor() {
            this.children = [];
            this.dataset = {};
            this.attributes = {};
            this.classes = new Set();
            this.textContent = '';
            this.hidden = false;
            this.disabled = false;
            this.style = {
                properties: {},
                setProperty(name, value) { this.properties[name] = value; },
                removeProperty(name) { delete this.properties[name]; }
            };
            this.classList = {
                contains: name => this.classes.has(name),
                toggle: (name, force) => force ? this.classes.add(name) : this.classes.delete(name),
                add: name => this.classes.add(name),
                remove: name => this.classes.delete(name)
            };
        }
        append(child) { this.children.push(child); }
        replaceChildren() { this.children = []; }
        get firstChild() { return this.children[0]; }
        querySelector() { return new Element(); }
        setAttribute(name, value) { this.attributes[name] = String(value); }
        getAttribute(name) { return this.attributes[name]; }
    }

    const board = new Element();
    const indicator = new Element();
    const gameTime = new Element();
    const gameScore = new Element();
    const gameCombo = new Element();
    const screen = { querySelector: selector => selector === '.game-board' ? board : indicator };
    const document = {
        addEventListener() {},
        createElement: () => new Element(),
        querySelector: selector => ({
            '#game-time': gameTime,
            '#game-score': gameScore,
            '#game-combo': gameCombo
        })[selector],
        querySelectorAll: () => []
    };
    const { HexaApp } = vm.runInNewContext(
        fs.readFileSync(require.resolve('./app'), 'utf8') + '\n({ HexaApp });',
        {
            HEX_COLORS: ['orange', 'green', 'blue', 'purple', 'pink'],
            RULES,
            document,
            performance: { now: () => 0 }
        }
    );
    const run = new HexRun(0, { ...STARTING_INVENTORY }, () => 0);
    const firstChangeAt = run.round.tiles[0].nextChange;
    const app = Object.create(HexaApp.prototype);
    Object.assign(app, {
        currentScreen: 'play',
        screen,
        run,
        view: null,
        gameReadyAt: 0,
        inventory: run.inventory
    });

    app.refresh(0);
    assert.equal(app.view.entranceDuration, 1295);
    assert.equal(app.gameReadyAt, 1295);
    assert.equal(run.deadline, RULES.round + 1295);
    assert.equal(run.round.tiles[0].nextChange, firstChangeAt + 1295);
    assert.equal(gameTime.textContent, 20);
    assert.equal(gameCombo.textContent, 'Streak 0 \u00b7 1\u00d7');
    assert.equal(gameCombo.hidden, false);

    app.refresh(app.gameReadyAt - 1);
    assert.equal(run.round.tiles[0].color, 0);
    assert.equal(gameTime.textContent, 20);

    app.refresh(firstChangeAt + 1295);
    assert.equal(run.round.tiles[0].color, 1);
});
