export interface Brief {
  kind: string;
  name: string;
  reply: string;
  answers: [question: string, answer: string][];
}

const tidy = (s: string) => s.replace(/\r\n?/g, '\n').trim();

/** Turns the form into a plain-text message. */
export function composeBrief({ kind, name, reply, answers }: Brief): string {
  const lines = [`${kind}`, '', `From: ${tidy(name)}`, `Reply to: ${tidy(reply)}`];
  for (const [q, a] of answers) if (tidy(a)) lines.push('', q, tidy(a));
  return lines.join('\n');
}

export function mailto(email: string, subject: string, body: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** FormSubmit forwards a message to the owner's inbox. `id` is the random code it issues, or an email address. */
export const FORM_RELAY = 'https://formsubmit.co/ajax/';

export interface Outgoing {
  subject: string;
  name: string;
  reply: string;
  message: string;
}

/** Sends the message through FormSubmit. True only when it confirms delivery. */
export async function sendBrief(id: string, out: Outgoing, post: typeof fetch = fetch): Promise<boolean> {
  if (!/^[\w.+-]+(@[\w-]+(\.[\w-]+)+)?$/.test(id)) return false;
  const body: Record<string, string> = {
    _subject: `Portfolio: ${out.subject}`,
    _template: 'box',
    _captcha: 'false',
    name: tidy(out.name),
    message: out.message,
  };
  // An email address becomes Reply-To, so answering the email reaches the visitor.
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(tidy(out.reply))) body._replyto = tidy(out.reply);
  try {
    const res = await post(FORM_RELAY + encodeURIComponent(id), {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) return false;
    const answer = (await res.json()) as { success?: string | boolean };
    return String(answer.success) === 'true';
  } catch {
    return false;
  }
}

export function mountBrief(form: HTMLFormElement) {
  const groups = [...form.querySelectorAll<HTMLFieldSetElement>('fieldset[data-kind]')];
  const status = form.querySelector<HTMLElement>('[role="status"]');
  const output = form.querySelector<HTMLTextAreaElement>('#brief-text');
  const result = form.querySelector<HTMLElement>('.result');
  const mail = form.querySelector<HTMLAnchorElement>('[data-mail]');
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  const relay = form.dataset.send;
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
      status.textContent = 'Copied. Paste it into your message to me.';
    } catch {
      output.focus();
      output.select();
      status.textContent = 'Your browser blocked copying. The text is selected, so copy it by hand.';
    }
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (submit?.disabled) return;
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
    if (relay) {
      // Filled in only by bots, which are told it worked.
      if (data.get('website')) {
        status.textContent = 'Sent.';
        return;
      }
      if (submit) submit.disabled = true;
      status.textContent = 'Sending…';
      const reply = String(data.get('reply') ?? '');
      const sent = await sendBrief(relay, {
        subject: title,
        name: String(data.get('name') ?? ''),
        reply,
        message: output.value,
      });
      if (submit) submit.disabled = false;
      if (sent) {
        result.hidden = true;
        form.reset();
        show();
        status.textContent = `Sent. I'll reply to ${tidy(reply)}.`;
        return;
      }
      status.textContent = "It couldn't be sent. Your message is below: copy it and send it on LinkedIn.";
      result.hidden = false;
      result.scrollIntoView({ block: 'nearest' });
      return;
    }
    result.hidden = false;
    void copy();
    result.scrollIntoView({ block: 'nearest' });
  });
  form.querySelector('[data-copy]')?.addEventListener('click', () => void copy());
}
