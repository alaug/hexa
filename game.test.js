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
    round.tick(4000);
    assert.equal(tile.color, 3);
    assert.equal(tile.nextChange, 5400);
    randomValue = 0.999999;
    round.tick(5399);
    assert.equal(tile.color, 3);
    round.tick(5400);
    assert.equal(tile.color, 2);
    assert.equal(tile.nextChange, 7200);
});

test('a freeze locks color, can be renewed, then automatically thaws and resumes cycling', () => {
    const round = new HexRound(7, 1, 0, () => 0);
    const tile = round.tiles[0];
    round.freeze(0, 0);
    round.tick(3000);
    assert.equal(tile.color, 0);
    assert.notEqual(round.tiles[1].color, 0);
    round.freeze(0, 3000);
    assert.equal(round.tick(6499), false);
    assert.equal(round.tick(6500), true);
    assert.equal(tile.frozenUntil, 0);
    round.tick(8300);
    assert.equal(tile.color, 1);
});

test('a clear needs all required positions frozen in the correct colors at once', () => {
    const run = newRun();
    assert.equal(run.tap(0, 100), true);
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
    assert.equal(run.tap(1, 1500), false);
    assert.equal(run.clears, 3);
});

test('combos cap at x5; every fifth clear awards inventory and score 55 expands the board', () => {
    const run = newRun();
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
