const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

function workerHarness(scope = 'https://example.com/hexa/') {
    const handlers = {};
    const entries = new Map();
    const deleted = [];
    const fetched = [];
    let assets;
    let cacheName;
    const cache = {
        async addAll(requests) {
            assets = requests.map(request => request.url);
            for (const request of requests) {
                assert.equal(request.cache, 'reload');
                entries.set(request.url, { url: request.url });
            }
        },
        async match(url) { return entries.get(url); }
    };
    vm.runInNewContext(fs.readFileSync(require.resolve('./sw.js'), 'utf8'), {
        URL, Request,
        self: { registration: { scope }, addEventListener: (name, handler) => { handlers[name] = handler; } },
        caches: {
            async open(name) { cacheName = name; return cache; },
            async keys() {
                return [`hexa-${scope}-old`, cacheName, 'other-app', 'hexa-https://example.com/other/-old'];
            },
            async delete(name) { deleted.push(name); }
        },
        async fetch(request) { fetched.push(request.url); return { network: true }; }
    });
    const lifecycle = name => {
        let work;
        handlers[name]({ waitUntil(promise) { work = promise; } });
        return work;
    };
    const request = (url, mode = 'cors', method = 'GET') => {
        let response;
        handlers.fetch({ request: { url, mode, method }, respondWith(promise) { response = promise; } });
        return response;
    };
    return { lifecycle, request, deleted, fetched, entries, get assets() { return assets; } };
}

test('precached shell includes every local HTML dependency and manifest icon under a subpath', async () => {
    const worker = workerHarness();
    await worker.lifecycle('install');
    const html = fs.readFileSync(require.resolve('./index.html'), 'utf8');
    const manifest = JSON.parse(fs.readFileSync(require.resolve('./site.webmanifest'), 'utf8'));
    const dependencies = [
        ...[...html.matchAll(/(?:src|href)="([^"]+)"/g)]
            .map(match => match[1]).filter(path => !path.startsWith('#') && !/^https?:/.test(path)),
        ...manifest.icons.map(icon => icon.src)
    ];
    for (const path of dependencies) {
        assert.ok(worker.assets.includes(new URL(path, 'https://example.com/hexa/').href), path);
        assert.ok(fs.existsSync(join(__dirname, path.split('?')[0])));
    }
    assert.equal(manifest.display, 'standalone');
    assert.equal(new URL(manifest.start_url, 'https://example.com/hexa/site.webmanifest').href,
        'https://example.com/hexa/');
});

test('offline navigations and versioned assets use the same cached shell', async () => {
    const worker = workerHarness();
    await worker.lifecycle('install');
    const index = 'https://example.com/hexa/index.html';
    assert.equal((await worker.request('https://example.com/hexa/?launch=1', 'navigate')).url, index);
    assert.equal((await worker.request(index, 'navigate')).url, index);
    for (const url of worker.assets) assert.equal((await worker.request(url)).url, url);
    assert.deepEqual(worker.fetched, []);
    worker.entries.delete(index);
    assert.equal((await worker.request(index, 'navigate')).network, true);
});

test('worker leaves external, unversioned, and non-GET requests to the browser', async () => {
    const worker = workerHarness();
    await worker.lifecycle('install');
    assert.equal(worker.request('https://example.com/other/', 'navigate'), undefined);
    assert.equal(worker.request('https://external.example/game', 'navigate'), undefined);
    assert.equal(worker.request('https://example.com/hexa/app.js?v=old'), undefined);
    assert.equal(worker.request(worker.assets[0], 'cors', 'POST'), undefined);
});

test('activation only removes older caches belonging to this app scope', async () => {
    const worker = workerHarness();
    await worker.lifecycle('install');
    await worker.lifecycle('activate');
    assert.deepEqual(worker.deleted, ['hexa-https://example.com/hexa/-old']);
});

test('registration waits for load, supports subpaths, and reports failures', async () => {
    const source = fs.readFileSync(require.resolve('./pwa.js'), 'utf8');
    const handlers = {};
    const warnings = [];
    const calls = [];
    const navigator = {
        serviceWorker: {
            register(url, options) {
                calls.push({ url, updateViaCache: options.updateViaCache });
                return Promise.reject(new Error('registration failed'));
            }
        }
    };
    vm.runInNewContext(source, {
        window: { isSecureContext: true, addEventListener: (name, handler) => { handlers[name] = handler; } },
        navigator, console: { warn: (...args) => warnings.push(args) }
    });
    assert.equal(calls.length, 0);
    handlers.load();
    await Promise.resolve();
    assert.deepEqual(calls, [{ url: './sw.js', updateViaCache: 'none' }]);
    assert.equal(warnings.length, 1);
    for (const [secure, nav] of [[false, navigator], [true, {}]]) {
        vm.runInNewContext(source, {
            window: { isSecureContext: secure, addEventListener() { assert.fail('must not register'); } },
            navigator: nav
        });
    }
});
