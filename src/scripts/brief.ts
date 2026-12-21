export interface Brief {
  kind: string;
  name: string;
  reply: string;
  answers: [question: string, answer: string][];
}

const tidy = (s: string) => s.replace(/\r\n?/g, '\n').trim();

/** Turns the form into a plain-text message. Nothing is sent from the site itself. */
export function composeBrief({ kind, name, reply, answers }: Brief): string {
  const lines = [`${kind}`, '', `From: ${tidy(name)}`, `Reply to: ${tidy(reply)}`];
  for (const [q, a] of answers) if (tidy(a)) lines.push('', q, tidy(a));
  return lines.join('\n');
}

export function mailto(email: string, subject: string, body: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function mountBrief(form: HTMLFormElement) {
  const groups = [...form.querySelectorAll<HTMLFieldSetElement>('fieldset[data-kind]')];
  const status = form.querySelector<HTMLElement>('[role="status"]');
  const output = form.querySelector<HTMLTextAreaElement>('#brief-text');
  const result = form.querySelector<HTMLElement>('.result');
  const mail = form.querySelector<HTMLAnchorElement>('[data-mail]');
  if (!status || !output || !result) return;

  const kind = () => form.querySelector<HTMLInputElement>('input[name="kind"]:checked');
  const show = () => {
    for (const g of groups) {
      const on = g.dataset.kind === kind()?.value;
      g.hidden = !on;
      g.disabled = !on; // disabled fields are skipped by validation
    }
    result.hidden = true;
    status.textContent = '';
  };
  // A link such as work-with-me/#sponsor opens on that choice.
  const fromHash = form.querySelector<HTMLInputElement>(
    `input[name="kind"][value="${CSS.escape(location.hash.slice(1))}"]`,
  );
  if (fromHash) fromHash.checked = true;
  for (const r of form.querySelectorAll('input[name="kind"]')) r.addEventListener('change', show);
  show();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(output.value);
      status.textContent = 'Copied. Paste it into a message to me on LinkedIn.';
    } catch {
      output.focus();
      output.select();
      status.textContent = 'Your browser blocked copying. The text is selected, so copy it by hand.';
    }
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const group = groups.find((g) => !g.hidden);
    const title = kind()?.dataset.title ?? 'Message';
    output.value = composeBrief({
      kind: title,
      name: String(data.get('name') ?? ''),
      reply: String(data.get('reply') ?? ''),
      answers: [...(group?.querySelectorAll('textarea, input') ?? [])].map((f) => [
        form.querySelector(`label[for="${f.id}"]`)?.textContent?.trim() ?? '',
        (f as HTMLInputElement).value,
      ]),
    });
    if (mail?.dataset.mail) mail.href = mailto(mail.dataset.mail, title, output.value);
    result.hidden = false;
    // Opened right away, while the click still counts, or the browser blocks the new tab.
    if (form.dataset.linkedin) window.open(form.dataset.linkedin, '_blank', 'noopener');
    void copy();
    result.scrollIntoView({ block: 'nearest' });
  });
  form.querySelector('[data-copy]')?.addEventListener('click', () => void copy());
}
