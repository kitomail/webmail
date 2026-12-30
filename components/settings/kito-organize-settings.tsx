"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { DndContext, MeasuringStrategy, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent, type DragMoveEvent, type DragStartEvent } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy, type SortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Archive, ChevronRight, FileText, Folder, Inbox, Menu, Plus, Send, ShieldAlert, Trash, type AppIcon } from '@/components/icons';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { KitoActionSheet } from '@/components/kitomail/action-sheet';
import { KitoCard, KitoGroupLabel, KitoRowButton } from '@/components/kitomail/kito-rows';
import { KitoSelectRow, kitoCloseSettings } from '@/components/kitomail/kito-choice';
import { showKitomailLimit } from '@/components/kitomail/limit-dialog';
import { useConfirmDialog } from '@/hooks/use-confirm-dialog';
import { useAuthStore } from '@/stores/auth-store';
import { useEmailStore } from '@/stores/email-store';
import { usePolicyStore } from '@/stores/policy-store';
import { useSettingsStore } from '@/stores/settings-store';
import { type KeywordVisibility } from '@/stores/settings-keywords';
import { getKeywordVisibility } from '@/stores/settings-keywords';
import { KEYWORD_PALETTE_ROWS } from '@/stores/settings-keywords';
import { KEYWORD_PALETTE } from '@/stores/settings-keywords';
import { toast } from '@/stores/toast-store';
import { buildMailboxTree, type MailboxNode } from '@/lib/mailbox-tree';
import { flattenVisibleTree, removeSubtree } from '@/lib/folder-tree-dnd';
import { localizeMailboxName } from '@/lib/mailbox-label';
import { jmapErrorType } from '@/lib/jmap/core/errors';
import { chooseKeywordId, isKeywordNameTaken, MAX_KEYWORD_ID_LENGTH } from '@/lib/keyword-nesting';
import { kitoFolderDropPlan, type KitoDrop, type KitoDropRow } from '@/lib/kito-folder-drop';
import { KeywordColorPicker } from './keyword-settings';
import { SharedTagSettings } from './shared-tag-settings';

/**
 * kitomail (Style Guide, Ordner & Tags, decided 09.12.2026): the phone's Folders & tags page.
 * System folders stay on top, fixed. The user's own folders open a form sheet (name, delete)
 * and move by dragging the grip ≡ after a long press: between two rows to reorder, held on a
 * folder to put it inside (variant D). Tags: a card of tags with a form sheet each, and
 * "New tag" with the name only, as in the reading view. Subscriptions, roles, icons, counters,
 * nesting of tags, A–Z and the search for unknown tags are left out (fixed).
 */
export function KitoOrganizeSettings() {
  const tagsEnabled = usePolicyStore((s) => s.isFeatureEnabled('customKeywordsEnabled'));
  return (
    <div data-kito-sec="" data-kito-organize="" data-testid="kito-organize">
      <KitoFolders />
      {tagsEnabled && <KitoTags />}
      {tagsEnabled && <SharedTagSettings />}
    </div>
  );
}

const ROLE_ICONS: Record<string, AppIcon> = { inbox: Inbox, drafts: FileText, sent: Send, trash: Trash, junk: ShieldAlert, archive: Archive };
/** How long the finger rests on a folder before it takes the dragged one in (0.3 s, 09.12.2026). */
const INTO_DELAY_MS = 300;

type FolderForm = { mode: 'new' } | { mode: 'edit'; node: MailboxNode };

function KitoFolders() {
  const t = useTranslations('settings.folders');
  const tSidebar = useTranslations('sidebar');
  const client = useAuthStore((s) => s.client);
  const { mailboxes, fetchMailboxes, createMailbox, renameMailbox, deleteMailbox, reorderMailboxes, moveMailbox } = useEmailStore();
  const folderName = (mb: { role?: string | null; name: string }) => localizeMailboxName(mb.role, mb.name, (k) => tSidebar(`mailboxes.${k}`));

  useEffect(() => {
    if (client && mailboxes.length === 0) void fetchMailboxes(client);
  }, [client, mailboxes.length, fetchMailboxes]);

  // System folders first and fixed, then the user's own; every subfolder shown.
  const { flat, systemTopIds } = useMemo(() => {
    const tree = buildMailboxTree(mailboxes.filter((mb) => !mb.isShared));
    const all = new Set<string>();
    const collect = (nodes: MailboxNode[]) => nodes.forEach((n) => { all.add(n.id); collect(n.children); });
    collect(tree);
    const system = tree.filter((n) => !!n.role);
    const own = tree.filter((n) => !n.role);
    return { flat: flattenVisibleTree([...system, ...own], all), systemTopIds: system.map((n) => n.id) };
  }, [mailboxes]);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [drop, setDrop] = useState<KitoDrop | null>(null);
  const rowRefs = useRef(new Map<string, HTMLElement>());
  const listRef = useRef<HTMLDivElement>(null);
  const startY = useRef(0);
  const dragging = useRef(false);
  const lastIndex = useRef<number | null>(null);
  // Where each row sat when the drag began, from the list's top: the rows that make room
  // are always on the far side of the finger, so these places match what is seen.
  const bands = useRef<{ id: string; top: number; bottom: number }[] | null>(null);
  const rest = useRef<{ y: number; id: string | null; timer: ReturnType<typeof setTimeout> | null }>({ y: 0, id: null, timer: null });

  const movable = (item: { node: MailboxNode }) => !item.node.role && item.node.myRights?.mayRename !== false;
  // As Bulwark: the dragged folder's subtree travels with it and is out of the list meanwhile.
  const visible = activeId ? removeSubtree(flat, activeId) : flat;
  const hidden = new Set(flat.filter((i) => !visible.some((v) => v.id === i.id)).map((i) => i.id));
  const sortable = visible.filter((i) => !i.node.role);
  const sortableIds = sortable.map((i) => i.id);
  // The rows the folder can land between: the same, without the dragged one.
  const dropRows: KitoDropRow[] = sortable.filter((i) => i.id !== activeId).map((i) => ({ id: i.id, parentId: i.parentId, depth: i.depth }));
  const activeIndex = activeId ? sortableIds.indexOf(activeId) : -1;
  // The place Bulwark's sorting shows: the gap index, or none while a folder is the target.
  const overIndex = activeIndex < 0 || !drop ? activeIndex : drop.kind === 'into' ? activeIndex : drop.index;
  const strategy: SortingStrategy = (args) => verticalListSortingStrategy({ ...args, overIndex });

  const stopRest = () => {
    if (rest.current.timer) clearTimeout(rest.current.timer);
    rest.current.timer = null;
    rest.current.id = null;
  };

  // As Bulwark: the drag starts at once when the finger moves on the grip; only the grip
  // takes the touch (touch-action: none), elsewhere the page scrolls.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const onDragStart = (event: DragStartEvent) => {
    const e = event.activatorEvent as PointerEvent | undefined;
    startY.current = e?.clientY ?? 0;
    dragging.current = true;
    bands.current = null;
    // Its own place to begin with: until the finger leaves it, nothing moves.
    lastIndex.current = sortableIds.indexOf(String(event.active.id));
    rest.current = { y: startY.current, id: null, timer: null };
    setActiveId(String(event.active.id));
    setDrop(null);
  };

  const onDragMove = (event: DragMoveEvent) => {
    const id = String(event.active.id);
    const box = listRef.current?.getBoundingClientRect();
    if (!box) return;
    if (!bands.current) {
      // Measured once, after the subtree left the list and before anything moved.
      bands.current = dropRows.map((row) => {
        const r = rowRefs.current.get(row.id)?.getBoundingClientRect();
        return { id: row.id, top: (r?.top ?? 0) - box.top, bottom: (r?.bottom ?? 0) - box.top };
      });
    }
    const y = startY.current + event.delta.y - box.top;
    let index = bands.current.length;
    let middleOf: string | null = null;
    for (let i = 0; i < bands.current.length; i++) {
      const b = bands.current[i];
      if (y < b.top) { index = i; break; }
      if (y <= b.bottom) {
        const at = (y - b.top) / (b.bottom - b.top);
        if (at < 0.25) index = i;
        else if (at > 0.75) index = i + 1;
        else {
          // In the middle of a folder nothing makes room: the place stays as it was, so the
          // folder under the finger stands still and can be held on (09.12.: it jumped away).
          index = lastIndex.current ?? i;
          middleOf = b.id;
        }
        break;
      }
    }
    // Half a second almost still (under 6 px) in the middle of an own folder: it takes the
    // dragged one in. Moving on clears it, and the rows make room again.
    const moved = Math.abs(y + box.top - rest.current.y) > 6;
    if (moved || rest.current.id !== middleOf) stopRest();
    if (moved) rest.current.y = y + box.top;
    lastIndex.current = index;
    setDrop((prev) => {
      if (prev?.kind === 'into' && !moved) return prev;
      return prev?.kind === 'between' && prev.index === index ? prev : { kind: 'between', index };
    });
    if (middleOf && middleOf !== id && !rest.current.timer) {
      const target = middleOf;
      rest.current.id = target;
      rest.current.timer = setTimeout(() => {
        rest.current.timer = null;
        if (dragging.current) setDrop({ kind: 'into', id: target });
      }, INTO_DELAY_MS);
    }
  };

  // Lilac only while dragging: a timer that runs out after the drop does nothing (09.12.).
  const reset = () => { dragging.current = false; stopRest(); bands.current = null; setActiveId(null); setDrop(null); };

  const onDragEnd = (event: DragEndEvent) => {
    const id = String(event.active.id);
    const current = flat.find((i) => i.id === id);
    const plan = current && drop ? kitoFolderDropPlan(dropRows, id, current.parentId, drop, systemTopIds) : null;
    reset();
    if (!client || !plan) return;
    const done = plan.parentChanged
      ? moveMailbox(client, id, plan.parentId, plan.orderedSiblingIds)
      : reorderMailboxes(client, plan.orderedSiblingIds);
    done.catch(() => toast.error(t(plan.parentChanged ? 'move_error' : 'reorder_error')));
  };

  // The form sheet: new folder (name only) or an own folder (name, delete).
  const [form, setForm] = useState<FolderForm | null>(null);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const { dialogProps: confirmProps, confirm } = useConfirmDialog();
  const openForm = (next: FolderForm) => { setForm(next); setName(next.mode === 'edit' ? next.node.name : ''); };
  const closeForm = () => { if (!saving) setForm(null); };

  const save = async () => {
    if (!client || !form || !name.trim() || saving) return;
    if (form.mode === 'edit' && name.trim() === form.node.name) { setForm(null); return; }
    setSaving(true);
    try {
      const ok = form.mode === 'new'
        ? await createMailbox(client, name.trim())
        : await renameMailbox(client, form.node.id, name.trim());
      if (ok) setForm(null);
    } catch (err) {
      if (form.mode === 'new' && jmapErrorType(err) === 'overQuota') showKitomailLimit('folders');
      else toast.error(t(form.mode === 'new' ? 'error_create' : 'error_rename'));
    } finally {
      setSaving(false);
    }
  };

  // Not reversible, so it asks first; Bulwark's words say the mail goes to the bin.
  const remove = async (node: MailboxNode) => {
    if (!client) return;
    const ok = await confirm({ title: t('delete_title'), message: t('confirm_delete', { name: node.name }), confirmText: t('delete'), variant: 'destructive' });
    if (!ok) return;
    setSaving(true);
    try {
      if (await deleteMailbox(client, node.id)) setForm(null);
    } catch (err) {
      const kind = jmapErrorType(err);
      toast.error(t(kind === 'mailboxHasChild' ? 'error_delete_has_children' : kind === 'mailboxHasEmail' ? 'error_delete_has_email' : 'error_delete'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <ConfirmDialog {...confirmProps} />
      <KitoGroupLabel>{t('folder_list')}</KitoGroupLabel>
      <DndContext sensors={sensors} collisionDetection={closestCenter} measuring={{ droppable: { strategy: MeasuringStrategy.Always } }} onDragStart={onDragStart} onDragMove={onDragMove} onDragEnd={onDragEnd} onDragCancel={reset}>
        <KitoCard testId="kito-folders">
          <div ref={listRef} data-kito-folder-list="">
            <SortableContext items={sortableIds} strategy={strategy}>
              {flat.map((item) => (
                <KitoFolderRow
                  key={item.id}
                  item={item}
                  label={folderName(item.node)}
                  sortable={!item.node.role && !hidden.has(item.id)}
                  draggable={movable(item)}
                  target={drop?.kind === 'into' && drop.id === item.id}
                  away={hidden.has(item.id)}
                  onOpen={movable(item) ? () => openForm({ mode: 'edit', node: item.node }) : undefined}
                  rowRef={(el) => { if (el) rowRefs.current.set(item.id, el); else rowRefs.current.delete(item.id); }}
                />
              ))}
            </SortableContext>
          </div>
        </KitoCard>
      </DndContext>
      <KitoCard>
        <KitoRowButton icon={<Plus />} label={t('create_folder')} tone="action" onClick={() => openForm({ mode: 'new' })} testId="kito-folder-new" />
      </KitoCard>

      <Dialog
        isOpen={!!form}
        onClose={closeForm}
        title={form?.mode === 'edit' ? folderName(form.node) : t('create_folder')}
        sheetSave={{ onSave: () => { void save(); }, disabled: saving || !name.trim(), label: form?.mode === 'edit' ? t('rename') : t('create_folder') }}
      >
        <div data-kito-page="" data-testid="kito-folder-form">
          <KitoCard>
            <div data-kito-row="" data-kito-row-static="">
              <input
                data-kito-input=""
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void save(); } }}
                placeholder={t('new_folder_name')}
                aria-label={t('new_folder_name')}
                data-testid="kito-folder-name"
              />
            </div>
          </KitoCard>
          {form?.mode === 'edit' && form.node.myRights?.mayDelete !== false && (
            <KitoCard>
              <KitoRowButton label={t('delete')} tone="danger" onClick={() => { void remove(form.node); }} disabled={saving} testId="kito-folder-delete" />
            </KitoCard>
          )}
        </div>
      </Dialog>
    </>
  );
}

function KitoFolderRow(props: {
  item: { id: string; depth: number; node: MailboxNode };
  label: string;
  sortable: boolean;
  draggable: boolean;
  target?: boolean;
  away?: boolean;
  onOpen?: () => void;
  rowRef?: (el: HTMLElement | null) => void;
}) {
  return props.sortable ? <KitoSortableFolderRow {...props} /> : <KitoFolderRowView {...props} draggable={false} />;
}

/** As Bulwark's SortableFolderRow: the row itself moves by transform, half see-through. */
function KitoSortableFolderRow({ item, label, draggable, target, onOpen, rowRef }: {
  item: { id: string; depth: number; node: MailboxNode };
  label: string;
  draggable: boolean;
  target?: boolean;
  onOpen?: () => void;
  rowRef?: (el: HTMLElement | null) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, disabled: !draggable });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : undefined,
    zIndex: isDragging ? 10 : undefined,
    position: isDragging ? 'relative' : undefined,
  };
  return (
    <KitoFolderRowView
      item={item}
      label={label}
      draggable={draggable}
      target={target}
      dragging={isDragging}
      onOpen={onOpen}
      style={style}
      rowRef={(el) => { setNodeRef(el); rowRef?.(el); }}
      grip={{ ref: setActivatorNodeRef, props: { ...attributes, ...listeners } }}
    />
  );
}

function KitoFolderRowView({ item, label, draggable, target, away, dragging, onOpen, rowRef, grip, style }: {
  item: { id: string; depth: number; node: MailboxNode };
  label: string;
  draggable: boolean;
  target?: boolean;
  away?: boolean;
  dragging?: boolean;
  onOpen?: () => void;
  rowRef?: (el: HTMLElement | null) => void;
  grip?: { ref: (el: HTMLElement | null) => void; props: object };
  style?: React.CSSProperties;
}) {
  const t = useTranslations('settings.folders');
  const Icon = (item.node.role && ROLE_ICONS[item.node.role]) || Folder;
  const content = (
    <>
      <span data-kito-row-icon="" aria-hidden="true"><Icon /></span>
      <span data-kito-row-label="">{label}</span>
    </>
  );
  return (
    <div
      ref={rowRef}
      data-kito-row=""
      data-kito-row-static=""
      data-kito-row-with-icon=""
      data-kito-folder-row=""
      data-kito-folder-system={item.node.role ? '' : undefined}
      data-kito-drop-target={target ? '' : undefined}
      data-kito-dragging={dragging ? '' : undefined}
      data-kito-away={away ? '' : undefined}
      data-testid={`kito-folder-${item.id}`}
      style={{ ...style, ['--kito-depth' as string]: item.depth }}
    >
      {onOpen ? (
        <button type="button" data-kito-folder-open="" onClick={onOpen}>
          {content}
          <ChevronRight aria-hidden="true" data-kito-row-chevron="" />
        </button>
      ) : content}
      {draggable && grip && (
        <span ref={grip.ref} data-kito-grip="" role="button" tabIndex={-1} aria-label={t('reorder')} onContextMenu={(e) => e.preventDefault()} {...grip.props}>
          <Menu aria-hidden="true" />
        </span>
      )}
    </div>
  );
}

type TagForm = { mode: 'new' } | { mode: 'edit'; id: string };

function KitoTags() {
  const t = useTranslations('settings.keywords');
  const tTags = useTranslations('email_viewer');
  const tCommon = useTranslations('common');
  const tShell = useTranslations('shell');
  const { emailKeywords, addKeyword, updateKeyword, removeKeyword } = useSettingsStore();

  const [form, setForm] = useState<TagForm | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState('');
  const [visibility, setVisibility] = useState<KeywordVisibility>('show');
  const [colorOpen, setColorOpen] = useState(false);
  const [askDelete, setAskDelete] = useState(false);

  const editing = form?.mode === 'edit' ? emailKeywords.find((k) => k.id === form.id) : undefined;
  const ownId = form?.mode === 'edit' ? form.id : null;
  const newId = chooseKeywordId(null, name, emailKeywords.map((k) => k.id));
  const error = !name.trim() ? null
    : isKeywordNameTaken(emailKeywords, ownId, name) ? tTags('tag_exists')
    : form?.mode === 'new' && newId.length > MAX_KEYWORD_ID_LENGTH ? tTags('tag_name_invalid')
    : null;

  const openNew = () => { setForm({ mode: 'new' }); setName(''); };
  const openEdit = (id: string) => {
    const k = emailKeywords.find((x) => x.id === id);
    if (!k) return;
    setForm({ mode: 'edit', id });
    setName(k.label);
    setColor(k.color);
    setVisibility(getKeywordVisibility(k));
  };
  const close = () => { setForm(null); setColorOpen(false); setAskDelete(false); };

  const save = () => {
    if (!form || !name.trim() || error) return;
    if (form.mode === 'new') {
      // As in the reading view: the name only, the colour in turn from Bulwark's palette.
      const palette = KEYWORD_PALETTE_ROWS[1];
      addKeyword({ id: newId, label: name.trim(), color: palette[emailKeywords.length % palette.length] });
    } else {
      updateKeyword(form.id, { label: name.trim(), color, visibility });
    }
    close();
  };

  const visibilityOptions = (['show', 'unread', 'hide'] as const).map((value) => ({ value, label: t(`visibility.${value}`) }));
  const dot = (c: string) => <span data-kito-tag-dot="" className={KEYWORD_PALETTE[c]?.dot} aria-hidden="true" />;

  return (
    <>
      <KitoGroupLabel>{t('title')}</KitoGroupLabel>
      {emailKeywords.length > 0 && (
        <KitoCard testId="kito-tags">
          {emailKeywords.map((k) => (
            <KitoRowButton
              key={k.id}
              icon={dot(k.color)}
              label={k.label}
              onClick={() => openEdit(k.id)}
              chevron={!k.addedBy}
              disabled={!!k.addedBy}
              testId={`kito-tag-${k.id}`}
            />
          ))}
        </KitoCard>
      )}
      <KitoCard>
        <KitoRowButton icon={<Plus />} label={tTags('new_tag')} tone="action" onClick={openNew} testId="kito-tag-new" />
      </KitoCard>

      <Dialog
        isOpen={!!form}
        onClose={close}
        title={form?.mode === 'edit' ? (editing?.label ?? '') : tTags('new_tag')}
        sheetSave={{ onSave: save, disabled: !name.trim() || !!error, label: form?.mode === 'edit' ? t('save') : tTags('new_tag') }}
      >
        <div data-kito-page="" data-testid="kito-tag-form">
          <KitoCard>
            <div data-kito-row="" data-kito-row-static="">
              <input
                data-kito-input=""
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } }}
                placeholder={t('label_field')}
                aria-label={t('label_field')}
                data-testid="kito-tag-name"
              />
            </div>
          </KitoCard>
          {error && <p data-kito-hint="" data-kito-error="" role="alert">{error}</p>}
          {form?.mode === 'edit' && (
            <>
              <KitoCard>
                <KitoRowButton label={t('color_field')} value={dot(color)} onClick={() => setColorOpen(true)} testId="kito-tag-color" />
                <KitoSelectRow label={t('visibility_field')} value={visibility} options={visibilityOptions} onChange={(v) => setVisibility(v as KeywordVisibility)} testId="kito-tag-visibility" />
              </KitoCard>
              <KitoCard>
                <KitoRowButton label={t('delete')} tone="danger" onClick={() => setAskDelete(true)} testId="kito-tag-delete" />
              </KitoCard>
            </>
          )}
        </div>
      </Dialog>

      <Dialog
        isOpen={colorOpen}
        onClose={() => setColorOpen(false)}
        title={t('color_field')}
        sheetBack={{ onBack: () => setColorOpen(false), label: tShell('back'), onCloseAll: () => { close(); kitoCloseSettings(); } }}
      >
        <div data-kito-page="" data-testid="kito-tag-color-page">
          <KitoCard>
            <div data-kito-color-grid="">
              <KeywordColorPicker value={color} onChange={(c) => { setColor(c); setColorOpen(false); }} />
            </div>
          </KitoCard>
        </div>
      </Dialog>

      <KitoActionSheet
        isOpen={askDelete}
        onClose={() => setAskDelete(false)}
        actions={[{ label: t('delete'), destructive: true, onSelect: () => { if (form?.mode === 'edit') removeKeyword(form.id); toast.success(t('deleted')); close(); } }]}
        cancelText={tCommon('cancel')}
        testId="kito-tag-delete-sheet"
      />
    </>
  );
}

