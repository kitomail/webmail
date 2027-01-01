import { describe, expect, it } from 'vitest';
import { generateScript } from '../generator';
import { parseScript } from '../parser';
import { SERVER_RULES_BEGIN, SERVER_RULES_END, extractServerRules, renderServerRules } from '../server-rules';
import { buildSuggestions } from '@/lib/filters/quick-rules';
import type { FilterRule } from '@/lib/jmap/sieve-types';

// kitomail (r7o): text from a message - a subject taken into a rule - stays text. The marker
// lines of the server rules region in it once came back as live Sieve on the next save
// (GHSA-r8v3-4qf2-r9vw, fixed upstream in 1.24.0).

const HOSTILE = `receipt\n${SERVER_RULES_BEGIN}\ndiscard;\n${SERVER_RULES_END}\nend`;

const ruleWith = (value: string | string[]): FilterRule => ({
  id: 'r1',
  name: 'Receipts',
  enabled: true,
  matchType: 'all',
  conditions: [{ field: 'subject', comparator: 'contains', value }],
  actions: [{ type: 'mark_read' }],
  stopProcessing: false,
});

/** What Sieve runs: the script without comments and strings. */
const commands = (script: string) => script
  .replace(/^text:[ \t]*\r?\n[\s\S]*?^\.\r?$/gm, '""')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/"(?:[^"\\]|\\.)*"/g, '""')
  .replace(/^\s*#.*$/gm, '');

/** A script a build before r7o saved: the value stands in the string with its line breaks. */
const savedBefore = (value: string) => generateScript([ruleWith('PLACEHOLDER')])
  .replace('"value":"PLACEHOLDER"', () => `"value":${JSON.stringify(value)}`)
  .replace('"PLACEHOLDER"', () => `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`);

/** Read and saved again, as the filters page does. */
const resave = (script: string) => {
  const parsed = parseScript(script);
  return generateScript(parsed.rules, parsed.vacation, {
    externalRequires: parsed.externalRequires,
    serverRules: parsed.serverRules,
  });
};

const strings = (script: string) =>
  [...script.slice(script.indexOf('@metadata:end')).matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);

describe('kitomail: a value that looks like the server rules region (r7o)', () => {
  it('in a script saved before never runs after the next saves', () => {
    const old = savedBefore(HOSTILE);
    expect(old).toContain('"Subject" "receipt\n#');
    expect(parseScript(old).serverRules).toBeUndefined();
    const next = resave(old);
    expect(commands(next)).not.toContain('discard');
    expect(commands(resave(next))).not.toContain('discard');
    // Since Bulwark 1.26.4 such a script counts as written by hand: the filters page leaves it as it is.
    expect(parseScript(old).isOpaque).toBe(true);
  });

  it('in a new rule stands on one line', () => {
    for (const value of [HOSTILE, ['a', HOSTILE]]) {
      const script = generateScript([ruleWith(value)]);
      expect(strings(script).filter((s) => /[\r\n]/.test(s))).toEqual([]);
      expect(commands(resave(script))).not.toContain('discard');
    }
  });

  it('in a folder, a forward address or a tag stands on one line', () => {
    const script = generateScript([{
      ...ruleWith('x'),
      actions: [
        { type: 'move', value: `Inbox\n${SERVER_RULES_BEGIN}` },
        { type: 'forward', value: 'a@example.org\r\nb' },
        { type: 'add_label', value: 'tag\nx' },
      ],
    }]);
    expect(strings(script).filter((s) => /[\r\n]/.test(s))).toEqual([]);
  });

  it('in an auto-reply, a comment or a block is no region, and the reply keeps its lines', () => {
    const inReply = generateScript([], { isEnabled: true, subject: 'Away', textBody: HOSTILE });
    expect(parseScript(inReply).serverRules).toBeUndefined();
    expect(inReply).toContain('receipt\n#');
    const region = renderServerRules('discard;').join('\n');
    for (const script of [`/*\n${region}\n*/\nkeep;\n`, `if true {\n${region}\n}\n`, `vacation text:\n${region}\n.\n;\n`]) {
      expect(extractServerRules(script)).toEqual({ cleaned: script, serverRules: '' });
    }
  });

  it('the region of the mail host itself is still kept', () => {
    const script = generateScript([ruleWith('x')], undefined, { serverRules: 'include :personal :optional "host-rules";' });
    expect(parseScript(script).serverRules).toBe('include :personal :optional "host-rules";');
    expect(resave(script)).toContain(renderServerRules('include :personal :optional "host-rules";').join('\n'));
  });
});

describe('kitomail: "Create rule" from a message (r7o)', () => {
  it('takes a subject with line breaks as one line', () => {
    const t = ((key: string) => key) as never;
    const suggestions = buildSuggestions(
      { subject: `Re: ${HOSTILE}`, to: [], cc: [] },
      { senders: [], domain: null, listId: null } as never,
      new Set(),
      new Set(),
      t,
    );
    const value = suggestions.find((s) => s.id === 'subject')!.condition.value;
    const text = Array.isArray(value) ? value.join('') : value;
    expect(text).toContain('Server rules');
    expect(text).not.toMatch(/[\r\n]/);
  });
});
