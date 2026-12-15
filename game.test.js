const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { HexRound, HexRun, RULES, STARTING_INVENTORY } = require('./game');

const newRun = () => new HexRun(0, { ...STARTING_INVENTORY }, () => 0);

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
    assert.equal(run.score, 20);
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
    assert.equal(run.score, 15);
    assert.equal(miniCells[3].dataset.color, undefined);
    assert.equal(miniCells[0].dataset.color, 'orange');
    assert.equal(miniCells[4].dataset.color, 'green');
    assert.equal(indicator.getAttribute('aria-label'), 'Target: tile 1, orange (+); tile 5, green (=)');
    assert.deepEqual(Array.from(app.lastBurst), [cells[3]]);
    assert.deepEqual(Array.from(view.cells), cells);
});

test('combos cap at x5; every fifth clear awards inventory and score 55 expands the board', () => {
    const run = newRun();
    run.round.tiles.forEach(tile => { tile.nextChange = 100000; });
    for (let i = 1; i <= 6; i++) {
        for (const t of run.round.targets) run.tap(t.index, i * 100);
        assert.equal(run.multiplier, Math.min(i, 5));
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

test('speed cutoff uses elapsed round time, not remaining time', () => {
    for (const [elapsed, multiplier] of [[10000, 2], [10001, 1]]) {
        const run = newRun();
        run.tap(0, 0);
        run.inventory.time++;
        run.use('time', 100);
        run.tick(elapsed);
        run.round.targets[0].color = run.round.tiles[0].color;
        assert.equal(run.tap(0, elapsed), true);
        assert.equal(run.multiplier, multiplier);
    }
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

    app.refresh(app.gameReadyAt - 1);
    assert.equal(run.round.tiles[0].color, 0);
    assert.equal(gameTime.textContent, 20);

    app.refresh(firstChangeAt + 1295);
    assert.equal(run.round.tiles[0].color, 1);
});
