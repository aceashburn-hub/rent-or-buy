# Rent or buy calculator

The page for www.vivekbaraya.com/rent-or-buy/. **It is not live yet.** Follow "Launch" to publish it.

It runs as its own Cloudflare Worker beside the main site, so nothing in the main site's code changes. Needs Node 22 or newer.

| Folder | What it holds |
| --- | --- |
| `site/` | The page. `model.js` is the math, `app.js` the screen, `explain.js` the facts and rules for Claude, `zips/` the figures for 30,260 zip codes |
| `worker/` | The server part: checks a request, applies the limits and asks Claude. It stores only a daily count |
| `preview/` | A replacement for `site/ask.js`, used only in the private preview on claude.ai |
| `data/` | Scripts that build the zip code figures |
| `test/` | All tests |

## Work on it
1. `npm install`
2. `npm run dev` opens it at http://localhost:8787/rent-or-buy/
3. `npm test` runs every test. It needs Python 3 and Chrome.
4. `npm run preview` builds the private preview into `dist-preview/`.

## Launch
1. **Wording:** have a lawyer review the disclaimer in `site/about.html` and the notices in `site/index.html`.
2. **Claude key:** in the Claude Console, make a key in its own workspace with a monthly spending limit. Never put it in a file or a chat.
3. **Bot check:** in Cloudflare, go to Turnstile and add a widget for `www.vivekbaraya.com` in Managed mode. Put its site key, which is public, in `site/config.js`.
4. `npx wrangler login`, then `npm run deploy`. The `routes` block in `wrangler.jsonc` is still commented out, so this has no public address.
5. `npx wrangler secret put ANTHROPIC_API_KEY`, then `npx wrangler secret put TURNSTILE_SECRET`.
6. Uncomment `routes` in `wrangler.jsonc` and run `npm run deploy`. **This makes the page public.**
7. Open the page, press "Explain my result" and check the answer. Then add the app to the main site with its `npm run add-app`.

If this repository is ever connected to Cloudflare for automatic deploys, every push to `main` goes live once `routes` is uncommented.

To launch without Claude, skip steps 2, 3 and 5. The page then shows its own summary.
To turn Claude off later, run `npx wrangler secret delete ANTHROPIC_API_KEY`.

## Limits on Claude
- 4 tries a minute for each visitor, and 50 explanations a day for everyone (`DAILY_MAX` in `wrangler.jsonc`).
- The server works the result out again from the numbers, so a visitor cannot send Claude their own text.
- An answer that recommends a choice, or uses a number that is not in the result, is thrown away. The page shows its own summary instead.

## Keep it current
- **Each January:** the federal tax figures in `site/model.js` (`SALT`, the standard deduction and the first year, 2027).
- **When mortgage rates move:** `rate` in `INPUTS` in `site/model.js`.
- **Once a year:** the zip code figures. The source files are downloaded by hand from the Census Bureau, HUD and FHFA.
  1. `data/zip.py` and `data/size.py` read the downloads and make `zip.json`. The folder paths are at the top of each script.
  2. `python3 data/site.py zip.json site/zips`
  3. `python3 data/near.py <Census gazetteer file> site/zips`
  4. `python3 data/past.py <FHFA hpi_at_zip3.xlsx> site/zips`

Each zip row holds: zip, metro, price, rent, 1 if HUD rent, tax rate, insurance, data note, home size, 1 if metro size, rental size, four nearest zips, price growth a year over 10 years and over 20 years.
