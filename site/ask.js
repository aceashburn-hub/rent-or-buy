// Gets the explanation from the server in worker/. The bot check loads only when a visitor presses the button.
import { TURNSTILE_SITE_KEY } from './config.js';

let script;
const load = () => script ||= new Promise((done, fail) => {
  const e = Object.assign(document.createElement('script'), { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit' });
  e.onload = done;
  e.onerror = () => { script = null; e.remove(); fail(new Error('bot check')); };
  document.head.append(e);
});

async function token(signal) {
  await load();
  signal.throwIfAborted();
  const box = document.getElementById('botcheck'), place = document.createElement('div');
  box.replaceChildren(place);
  let id, timer;
  try {
    return await new Promise((done, fail) => {
      timer = setTimeout(() => fail(new Error('bot check')), 120000); // long enough to answer a visible check
      signal.addEventListener('abort', () => fail(signal.reason), { once: true });
      // Nothing shows unless Cloudflare wants the visitor to click.
      id = window.turnstile.render(place, { sitekey: TURNSTILE_SITE_KEY, appearance: 'interaction-only', callback: done, 'error-callback': () => { fail(new Error('bot check')); return true; } });
    });
  } finally { clearTimeout(timer); if (id) window.turnstile.remove(id); place.remove(); }
}

export async function ask(input, signal) {
  if (!TURNSTILE_SITE_KEY) throw Object.assign(new Error(), { reason: 'off' });
  const body = JSON.stringify({ ...input, token: await token(signal) });
  const res = await fetch('api/explain', { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body });
  const out = await res.json();
  if (!res.ok) throw Object.assign(new Error(), { reason: out.reason });
  return out.text;
}

export const boot = (start) => start();
