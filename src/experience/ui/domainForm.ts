import { DOMAIN_CHECK } from '../../content/copy.ts';
import { checkDomain } from '../domain/check.ts';
import { cleanDomain, type Verdict } from '../domain/rules.ts';
import { el, fill } from './dom.ts';

/** The postman's question, on his notebook page. onAnswer paints his face. */
export const domainForm = (onAnswer: (v: Verdict) => void): HTMLElement => {
  const input = el('input', {
    id: 'domain',
    name: 'domain',
    type: 'text',
    inputmode: 'url',
    autocomplete: 'off',
    autocapitalize: 'none',
    spellcheck: 'false',
    maxlength: '260',
    placeholder: DOMAIN_CHECK.placeholder,
    'aria-describedby': 'domain-small',
  });
  const button = el('button', { type: 'submit' }, DOMAIN_CHECK.button);
  const answer = el('p.answer', { role: 'status', 'aria-live': 'polite' });
  const form = el(
    'form.check',
    { novalidate: true },
    el('h3', {}, DOMAIN_CHECK.heading),
    el('label', { for: 'domain' }, DOMAIN_CHECK.label),
    el('div.field', {}, input, button),
    answer,
    el('p.small', { id: 'domain-small' }, DOMAIN_CHECK.small),
  );
  let turn = 0;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const mine = ++turn;
    const domain = cleanDomain(input.value);
    input.toggleAttribute('aria-invalid', !domain);
    if (!domain) {
      answer.textContent = DOMAIN_CHECK.invalid;
      input.focus();
      return;
    }
    answer.textContent = DOMAIN_CHECK.busy;
    const { result, spf } = await checkDomain(domain);
    // A newer question makes this answer old.
    if (mine !== turn) return;
    const side = spf && result !== 'missing' && result !== 'failed' ? ` ${DOMAIN_CHECK.spf[spf]}` : '';
    answer.textContent = fill(DOMAIN_CHECK[result], { domain }) + side;
    onAnswer(result);
  });
  return form;
};
