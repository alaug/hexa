const HEX_COLORS = ['orange', 'green', 'blue', 'purple', 'pink'];
const RULES = Object.freeze({
    round: 20000, freeze: 3500, cycle: 1800, fast: 10000,
    basePoints: 5, maxCombo: 5, expandAt: 55, bonusTime: 10000
});
const STARTING_INVENTORY = Object.freeze({ time: 0, skip: 3, thaw: 14 });

class HexRound {
    constructor(count, targetCount, now, random = Math.random) {
        this.random = random;
        this.rows = count === 19 ? [3, 4, 5, 4, 3] : [2, 3, 2];
        this.tiles = Array.from({ length: count }, () => ({
            color: Math.floor(random() * HEX_COLORS.length),
            nextChange: now + RULES.cycle * (0.25 + random()),
            frozenUntil: 0
        }));
        const available = this.tiles.map((_, i) => i);
        this.targets = Array.from({ length: targetCount }, () => ({
            index: available.splice(Math.floor(random() * available.length), 1)[0],
            color: Math.floor(random() * HEX_COLORS.length)
        }));
    }

    thaw(tile, now) {
        tile.frozenUntil = 0;
        tile.nextChange = now + RULES.cycle;
    }

    tick(now, cycleColors = true) {
        let thawed = false;
        for (const tile of this.tiles) {
            if (tile.frozenUntil && now >= tile.frozenUntil) {
                this.thaw(tile, tile.frozenUntil);
                thawed = true;
            }
            if (cycleColors && !tile.frozenUntil && now >= tile.nextChange) {
                const steps = 1 + Math.floor((now - tile.nextChange) / RULES.cycle);
                tile.color = (tile.color + 1 + Math.floor(this.random() * (HEX_COLORS.length - 1))) % HEX_COLORS.length;
                tile.nextChange += steps * RULES.cycle;
            }
        }
        return thawed;
    }

    freeze(index, now) {
        this.tiles[index].frozenUntil = now + RULES.freeze;
    }

    matches(now) {
        return this.targets.length > 0 && this.targets.every(({ index, color }) => {
            const tile = this.tiles[index];
            return tile.color === color && tile.frozenUntil > now;
        });
    }
}

class HexRun {
    constructor(now, inventory, random = Math.random) {
        this.inventory = inventory;
        this.random = random;
        this.score = this.clears = this.streak = 0;
        this.multiplier = 1;
        this.running = true;
        this.startRound(now);
    }

    startRound(now) {
        const expanded = this.score >= RULES.expandAt;
        this.round = new HexRound(expanded ? 19 : 7, expanded || this.clears >= 2 ? 2 : 1, now, this.random);
        this.started = now;
        this.deadline = now + RULES.round;
        this.accurate = true;
    }

    resetCombo() {
        this.streak = 0;
        this.multiplier = 1;
    }

    tick(now) {
        if (now >= this.deadline) {
            this.running = false;
            this.resetCombo();
        }
        if (this.running) this.round.tick(now);
        return this.running;
    }

    tap(index, now) {
        if (!this.tick(now)) return false;
        this.round.freeze(index, now);
        if (!this.round.targets.some(t => t.index === index && t.color === this.round.tiles[index].color)) {
            this.accurate = false;
            this.resetCombo();
        }
        if (!this.round.matches(now)) return false;
        if (this.accurate && now - this.started <= RULES.fast) {
            this.multiplier = Math.min(++this.streak, RULES.maxCombo);
        } else {
            this.resetCombo();
        }
        this.score += RULES.basePoints * this.multiplier;
        this.clears++;
        if (this.clears % 5 === 0) {
            for (const type of Object.keys(STARTING_INVENTORY)) this.inventory[type]++;
        }
        this.startRound(now);
        return true;
    }

    use(type, now) {
        if (!this.tick(now) || !(this.inventory[type] > 0)) return false;
        if (type === 'thaw') {
            const frozen = this.round.tiles.filter(tile => tile.frozenUntil);
            if (!frozen.length) return false;
            frozen.forEach(tile => this.round.thaw(tile, now));
        } else if (type === 'skip') {
            this.resetCombo();
            this.startRound(now);
        } else if (type === 'time') {
            this.deadline += RULES.bonusTime;
        } else {
            throw new Error(`Unknown booster: ${type}`);
        }
        this.inventory[type]--;
        return true;
    }
}

if (typeof module !== 'undefined') module.exports = { HexRound, HexRun, RULES, STARTING_INVENTORY };
