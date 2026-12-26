const HEX_COLORS = ['orange', 'green', 'blue', 'purple', 'pink'];
const RULES = Object.freeze({
    round: 20000, freeze: 3500, cycle: 1900,
    basePoints: 5, streakStep: 3, maxCombo: 3, expandAt: 55, bonusTime: 10000, maxExpandedTargets: 5
});
const STARTING_INVENTORY = Object.freeze({ time: 5, skip: 5, thaw: 5 });

class HexRound {
    constructor(count, targetCount, now, random = Math.random) {
        this.random = random;
        this.rows = count === 19 ? [3, 4, 5, 4, 3] : [2, 3, 2];
        this.tiles = Array.from({ length: count }, () => ({
            color: Math.floor(random() * HEX_COLORS.length),
            nextChange: now + RULES.cycle * (0.25 + random()),
            frozenUntil: 0
        }));
        this.targets = [];
        this.setTargets(targetCount);
    }

    setTargets(count) {
        const available = this.tiles.map((_, i) => i);
        this.targets = Array.from({ length: count }, () => ({
            index: available.splice(Math.floor(this.random() * available.length), 1)[0],
            color: Math.floor(this.random() * HEX_COLORS.length)
        }));
    }

    thaw(tile, now) {
        tile.frozenUntil = 0;
        tile.nextChange = now + RULES.cycle;
    }

    advanceSchedule(tile, now) {
        const steps = 1 + Math.floor((now - tile.nextChange) / RULES.cycle);
        tile.nextChange += steps * RULES.cycle;
    }

    thawAfterMatch(now) {
        for (const tile of this.tiles) {
            if (!tile.frozenUntil) continue;
            tile.frozenUntil = 0;
            if (now >= tile.nextChange) this.advanceSchedule(tile, now);
        }
    }

    tick(now, cycleColors = true) {
        let thawed = false;
        for (const tile of this.tiles) {
            if (tile.frozenUntil && now >= tile.frozenUntil) {
                this.thaw(tile, tile.frozenUntil);
                thawed = true;
            }
            if (cycleColors && !tile.frozenUntil && now >= tile.nextChange) {
                tile.color = (tile.color + 1 + Math.floor(this.random() * (HEX_COLORS.length - 1))) % HEX_COLORS.length;
                this.advanceSchedule(tile, now);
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
        this.round = new HexRound(expanded ? 19 : 7, this.targetCount(expanded), now, this.random);
        this.started = now;
        this.deadline = now + RULES.round;
        this.accurate = true;
    }

    targetCount(expanded) {
        if (expanded) return 2 + Math.floor(this.random() * (RULES.maxExpandedTargets - 1));
        return this.clears >= 2 ? 2 : 1;
    }

    advanceRound(now) {
        const expanded = this.score >= RULES.expandAt;
        const needsNewBoard = (expanded && this.round.tiles.length !== 19) ||
            (!expanded && this.round.tiles.length !== 7);
        if (needsNewBoard) {
            this.startRound(now);
            return;
        }
        this.round.thawAfterMatch(now);
        this.round.setTargets(this.targetCount(expanded));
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
        if (this.accurate) {
            this.streak++;
            this.multiplier = Math.min(1 + Math.floor(this.streak / RULES.streakStep), RULES.maxCombo);
        } else {
            this.resetCombo();
        }
        this.score += RULES.basePoints * this.multiplier;
        this.clears++;
        if (this.clears % 5 === 0) {
            for (const type of Object.keys(STARTING_INVENTORY)) this.inventory[type]++;
        }
        this.advanceRound(now);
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
