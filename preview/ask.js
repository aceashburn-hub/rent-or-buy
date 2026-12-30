// Private preview on claude.ai only: replaces site/ask.js there. Claude answers through the viewer's own account.
import { facts, prompt, SYSTEM } from './explain.js';
const bar = document.createElement('p');
bar.className = 'preview'; bar.textContent = 'Private preview. Not public yet. The wording is a draft until a lawyer has reviewed it.';
document.body.prepend(bar);
export const on = true;
export async function ask(input, signal) {
  const sample = window.claude && await window.claude.use('sample');
  if (!sample) throw new Error('unavailable');
  const out = await sample(SYSTEM + '\n\n' + prompt(facts(input.q, input.own, input.years)), { signal, cache: false, modelTier: 'complex' });
  if (out.truncated) throw new Error('truncated');
  return out.text.trim();
}
// Keeps what the viewer typed when the preview is updated.
export function boot(start, state) {
  window.claude?.hot?.snapshot?.(state);
  if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start();
}
