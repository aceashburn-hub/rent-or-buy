// Checks the public page after a deploy: node test/live.mjs
const O = 'https://www.vivekbaraya.com', get = (p, o) => fetch(O + p, { redirect: 'manual', ...o });
const say = (ok, n, x = '') => { console.log(ok ? 'ok' : 'FAIL', n, x); if (!ok) process.exitCode = 1; };
const [page, bare, about, zip, api, home, site] = await Promise.all([get('/rent-or-buy/'), get('/rent-or-buy'), get('/rent-or-buy/about'), get('/rent-or-buy/zips/2.json'), get('/rent-or-buy/api/explain', { method: 'POST', headers: { origin: O }, body: '{}' }), get('/'), get('/rent-or-buyers')]);
const html = await page.text();
say(page.status === 200 && html.includes('<h1>Rent or buy?</h1>'), 'page', page.status);
say(/frame-ancestors 'none'/.test(page.headers.get('content-security-policy') || ''), 'security headers');
say(bare.status === 307 || bare.status === 308, 'address without the last slash', bare.status + ' ' + bare.headers.get('location'));
say(about.status === 200, 'about page', about.status);
say(zip.status === 200 && (await zip.json()).some((r) => r[0] === '20147'), 'zip figures', zip.status);
say(api.status === 503 || api.status === 400, 'server part answers', api.status);
say(home.status === 200 && !(await home.text()).includes('Rent or buy?</h1>'), 'main site unchanged', home.status);
say(site.status === 404, 'other addresses stay with the main site', site.status);
