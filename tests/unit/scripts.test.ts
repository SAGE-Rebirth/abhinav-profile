import { describe, expect, it } from 'vitest';
import { countByDay } from '../../scripts/github.ts';
import { suggest } from '../../scripts/suggest.ts';
import { buildNetwork } from '../../src/lib/network.ts';
import { composeBrief, mailto, sendBrief } from '../../src/scripts/brief.ts';

describe('countByDay', () => {
  it('groups by UTC day and sorts', () => {
    expect(countByDay(['2026-03-02T01:00:00Z', '2026-03-02T04:00:00+05:30', '2026-03-02T09:00:00Z'])).toEqual(
      [
        ['2026-03-01', 1],
        ['2026-03-02', 2],
      ],
    );
  });
});

describe('suggest', () => {
  it('guesses fields from topics, strongest first', () => {
    const s = suggest('my-ai_app', ['docker', 'ci-cd', 'aws', 'python']);
    expect(s).toMatchObject({ repo: 'my-ai_app', title: 'My AI App', domains: ['devops', 'cloud'] });
  });
  it('still gives a field when there are no topics', () => {
    expect(suggest('x', []).domains).toEqual(['devops']);
  });
});

describe('brief', () => {
  it('leaves out unanswered questions', () => {
    const text = composeBrief({
      kind: 'Sponsorship',
      name: ' Asha ',
      reply: 'a@b.c',
      answers: [
        ['Which?', 'OpenML'],
        ['Next?', '  '],
      ],
    });
    expect(text).toBe('Sponsorship\n\nFrom: Asha\nReply to: a@b.c\n\nWhich?\nOpenML');
  });
  it('keeps typed text from adding email headers', () => {
    expect(mailto('me@x.y', 'Hi', 'a&cc=evil@x.y\nb')).toBe(
      'mailto:me@x.y?subject=Hi&body=a%26cc%3Devil%40x.y%0Ab',
    );
  });
});

describe('neural network', () => {
  it('leads from every cell to the centre, from both sides', () => {
    const { cells, links } = buildNetwork(6, 5);
    expect(cells.filter((c) => c.kind === 'leaf' && c.x < 0)).toHaveLength(6);
    expect(cells.filter((c) => c.kind === 'leaf' && c.x > 0)).toHaveLength(5);
    cells.forEach((_, i) => {
      let at = i;
      for (let step = 0; step < 4 && at !== 0; step++) at = links.find((l) => l.from === at)?.to ?? -1;
      expect(at).toBe(0);
    });
  });
  it('fits the space the shader reserves for cells', () => {
    expect(buildNetwork(6, 6).cells.length).toBeLessThanOrEqual(48);
  });
});

describe('sendBrief', () => {
  const out = { subject: 'Sponsorship', name: ' Asha ', reply: 'asha@example.com ', message: 'Hello' };
  const answer =
    (body: unknown, ok = true) =>
    async () =>
      ({ ok, json: async () => body }) as Response;

  it('posts the message to FormSubmit, with the visitor as Reply-To', async () => {
    let url = '';
    let sent: Record<string, string> = {};
    const post = (async (u: string, init: RequestInit) => {
      url = u;
      sent = JSON.parse(String(init.body));
      return answer({ success: 'true' })();
    }) as typeof fetch;
    expect(await sendBrief('a1b2c3', out, post)).toBe(true);
    expect(url).toBe('https://formsubmit.co/ajax/a1b2c3');
    expect(sent).toMatchObject({
      _subject: 'Portfolio: Sponsorship',
      name: 'Asha',
      message: 'Hello',
      _replyto: 'asha@example.com',
    });
  });
  it('leaves out Reply-To when the visitor gave a profile link', async () => {
    let sent: Record<string, string> = {};
    const post = (async (_: string, init: RequestInit) => {
      sent = JSON.parse(String(init.body));
      return answer({ success: 'true' })();
    }) as typeof fetch;
    await sendBrief('a1b2c3', { ...out, reply: 'https://linkedin.com/in/asha' }, post);
    expect(sent._replyto).toBeUndefined();
  });
  it('reports failure when FormSubmit refuses, errors or is unreachable', async () => {
    expect(await sendBrief('a1b2c3', out, answer({ success: 'false' }) as typeof fetch)).toBe(false);
    expect(await sendBrief('a1b2c3', out, answer({}, false) as typeof fetch)).toBe(false);
    expect(
      await sendBrief('a1b2c3', out, (async () => {
        throw new Error('offline');
      }) as typeof fetch),
    ).toBe(false);
  });
  it('never builds a URL from a malformed code', async () => {
    const post = (async () => {
      throw new Error('must not be called');
    }) as typeof fetch;
    expect(await sendBrief('../x?y', out, post)).toBe(false);
  });
});
