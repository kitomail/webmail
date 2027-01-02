import { describe, expect, it } from 'vitest';
import { readerMenuSections, rowMenuSections, type MessageActionEntry, type MessageActionKey } from '../message-actions';

// kitomail (r9k): the ⋮ of an open message shows the daily few, everything else is under "More actions".

const Icon = () => null;
const item = (key: MessageActionKey): MessageActionEntry => ({ kind: 'item', key, icon: Icon, label: key, run: () => {} });
const line: MessageActionEntry = { kind: 'separator' };
const keys = (entries: MessageActionEntry[]) => entries.map((entry) => (entry.kind === 'separator' ? '-' : entry.key));

const open: MessageActionEntry[] = [
  item('reply'), item('reply_all'), item('forward'), item('forward_as_attachment'), item('edit_as_new'), line,
  { kind: 'submenu', key: 'rules', icon: Icon, label: 'rules' }, line,
  item('pin'), item('find_from_sender'), line,
  item('create_event'), item('save_as_template'), item('copy_message_link'), item('copy_conversation_link'), line,
  item('extra:reader_view'), item('extra:plain_text'), line,
  item('open_tab'), item('export'), item('print'), item('view_source'),
];

describe('kitomail: the short menu of an open message', () => {
  it('shows answering, then an event, the pin and printing', () => {
    expect(keys(readerMenuSections(open).top)).toEqual(['reply', 'reply_all', 'forward', '-', 'create_event', 'pin', 'print']);
  });

  it('loses nothing: every other action is under More actions', () => {
    const { top, more } = readerMenuSections(open);
    const shown = [...keys(top), ...keys(more)].filter((key) => key !== '-').sort();
    expect(shown).toEqual(keys(open).filter((key) => key !== '-').sort());
    expect(keys(more)).toContain('open_tab');
  });

  it('puts the toolbar buttons that found no room in front', () => {
    const { top } = readerMenuSections([...open, item('archive'), { kind: 'submenu', key: 'move', icon: Icon, label: 'move' }, item('read')]);
    expect(keys(top)).toEqual(['archive', 'read', 'move', '-', 'reply', 'reply_all', 'forward', '-', 'create_event', 'pin', 'print']);
  });

  it('starts with what a draft, a scheduled message or the trash offers', () => {
    expect(keys(readerMenuSections([item('edit_draft'), line, ...open]).top)[0]).toBe('edit_draft');
    expect(keys(readerMenuSections([item('reply'), item('restore')]).top)).toEqual(['restore', '-', 'reply']);
    expect(keys(readerMenuSections([item('reschedule'), item('cancel_and_edit'), item('cancel_send')]).top)).toEqual(['reschedule', 'cancel_and_edit', 'cancel_send']);
  });

  it("leaves a row's menu as it was", () => {
    const { top, more } = rowMenuSections(open);
    expect(keys(top)).toEqual(['reply', 'reply_all', 'forward', '-', 'open_tab']);
    expect(keys(more)).toContain('print');
  });
});
