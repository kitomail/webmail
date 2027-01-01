"use client";

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { AlertTriangle, ChevronRight, Filter, Menu, Plus } from '@/components/icons';
import { KitoActionSheet } from '@/components/kitomail/action-sheet';
import { KitoCard, KitoHint, KitoRowButton } from '@/components/kitomail/kito-rows';
import type { FilterAction, FilterCondition, FilterRule } from '@/lib/jmap/sieve-types';
import type { Mailbox } from '@/lib/jmap/types';
import { localizeMailboxName } from '@/lib/mailbox-label';
import { useKeywordFormat } from '@/hooks/use-keyword-format';

export interface KitoFilterListProps {
  rules: FilterRule[];
  mailboxes: Mailbox[];
  /** `off`: several scripts, none of them switched on (`scripts`). */
  state: 'ready' | 'loading' | 'error' | 'unsupported' | 'opaque' | 'off';
  vacationEnabled: boolean;
  forwardsIgnored: boolean;
  onNew: () => void;
  onOpen: (rule: FilterRule) => void;
  onMove: (fromIndex: number, toIndex: number) => void;
  /** What starting over asks; null when it can't be done now (the page has said why). */
  onAskReset: () => Promise<{ message: string; reset: () => void } | null>;
  scripts: { id: string; name: string }[];
  onSwitchOn: (id: string, ask: (message: string) => Promise<boolean>) => void | Promise<void>;
  onVacation: () => void;
}

/**
 * kitomail (10.12.2026; Style Guide „Filter“): the phone's Email filters page. The
 * rules in a card, two lines each (name, a short „if → then“), „Aus“ for a rule that is
 * off, › to its form sheet and the grip ≡ to sort them (Bulwark's technique, as the
 * folders): the first matching rule wins. „+ Regel hinzufügen“ in a lilac card. Without a
 * rule an empty state as „Leerer Ordner“. Rules changed in another app can only be started
 * over (Reset, asked in an action sheet). No raw editor, no expanded view. Several scripts of
 * other apps with none switched on: each is a row that switches it on, and no rule is shown to edit.
 */
export function KitoFilterList({ rules, mailboxes, state, vacationEnabled, forwardsIgnored, onNew, onOpen, onMove, onAskReset, scripts, onSwitchOn, onVacation }: KitoFilterListProps) {
  const t = useTranslations('settings.filters');
  const [reset, setReset] = useState<{ message: string; reset: () => void } | null>(null);
  const [asking, setAsking] = useState<{ message: string; answer: (ok: boolean) => void } | null>(null);
  const answer = (ok: boolean) => { asking?.answer(ok); setAsking(null); };

  if (state !== 'ready' && state !== 'opaque' && state !== 'off') {
    const text = state === 'loading' ? t('loading') : state === 'error' ? t('fetch_error') : t('not_supported');
    return (
      <div data-kito-sec="" data-testid="kito-filters">
        <KitoHint>{text}</KitoHint>
      </div>
    );
  }

  if (state === 'off') {
    return (
      <div data-kito-sec="" data-testid="kito-filters">
        <p data-kito-hint="" data-kito-warn="" data-testid="kito-filters-off">
          <AlertTriangle aria-hidden="true" />
          <span>{t('scripts_off')}</span>
        </p>
        <KitoCard>
          {scripts.map(({ id, name }) => (
            <KitoRowButton
              key={id}
              label={name}
              value={t('switch_on')}
              onClick={() => void onSwitchOn(id, (message) => new Promise((resolve) => setAsking({ message, answer: resolve })))}
            />
          ))}
        </KitoCard>
        <KitoActionSheet
          isOpen={!!asking}
          onClose={() => answer(false)}
          message={asking?.message}
          actions={[{ label: t('switch_on'), destructive: true, onSelect: () => answer(true) }]}
          cancelText={t('cancel')}
          testId="kito-filters-switch-sheet"
        />
      </div>
    );
  }

  if (state === 'opaque') {
    return (
      <div data-kito-sec="" data-testid="kito-filters">
        <p data-kito-hint="" data-kito-warn="" data-testid="kito-filters-opaque">
          <AlertTriangle aria-hidden="true" />
          <span>{t('opaque_warning')}</span>
        </p>
        <KitoCard>
          <KitoRowButton label={t('confirm_reset')} tone="danger" onClick={() => void onAskReset().then(setReset)} testId="kito-filters-reset" />
        </KitoCard>
        <KitoActionSheet
          isOpen={!!reset}
          onClose={() => setReset(null)}
          message={reset?.message}
          actions={[{ label: t('confirm_reset'), destructive: true, onSelect: () => { setReset(null); reset?.reset(); } }]}
          cancelText={t('cancel')}
          testId="kito-filters-reset-sheet"
        />
      </div>
    );
  }

  return (
    <div data-kito-sec="" data-testid="kito-filters">
      {vacationEnabled && (
        <KitoCard>
          <KitoRowButton label={t('vacation_active')} value={t('vacation_configure')} onClick={onVacation} testId="kito-filters-vacation" />
        </KitoCard>
      )}
      {rules.length === 0 ? (
        <div data-kito-empty-state="" data-testid="kito-filters-empty">
          <span data-kito-empty-icon="" aria-hidden="true"><Filter /></span>
          <p data-kito-empty-title="">{t('no_rules')}</p>
          <p data-kito-empty-text="">{t('no_rules_description')}</p>
        </div>
      ) : (
        <KitoRuleCard rules={rules} mailboxes={mailboxes} onOpen={onOpen} onMove={onMove} />
      )}
      {forwardsIgnored && (
        <p data-kito-hint="" data-kito-warn="">
          <AlertTriangle aria-hidden="true" />
          <span>{t('forward_unavailable')}</span>
        </p>
      )}
      <KitoCard>
        <KitoRowButton icon={<Plus />} label={t('add_rule')} tone="action" onClick={onNew} testId="kito-filters-new" />
      </KitoCard>
    </div>
  );
}

function KitoRuleCard({ rules, mailboxes, onOpen, onMove }: {
  rules: FilterRule[];
  mailboxes: Mailbox[];
  onOpen: (rule: FilterRule) => void;
  onMove: (fromIndex: number, toIndex: number) => void;
}) {
  const t = useTranslations('settings.filters');
  const tOff = useTranslations('settings.accessibility');
  const summary = useRuleSummary(mailboxes);
  // As the folders: the drag starts when the finger moves on the grip; elsewhere the page scrolls.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const ids = rules.map((r) => r.id);

  const onDragEnd = (event: DragEndEvent) => {
    if (!event.over || event.active.id === event.over.id) return;
    const from = ids.indexOf(String(event.active.id));
    const to = ids.indexOf(String(event.over.id));
    if (from >= 0 && to >= 0) onMove(from, to);
  };

  return (
    <>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <KitoCard testId="kito-filters-rules">
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            {rules.map((rule) => {
              const readonly = rule.origin === 'external' || rule.origin === 'opaque';
              return (
                <KitoRuleRow
                  key={rule.id}
                  rule={rule}
                  sub={readonly ? (rule.originLabel || t('origin_external')) : summary(rule)}
                  off={!rule.enabled ? tOff('off') : undefined}
                  readonly={readonly}
                  onOpen={readonly ? undefined : () => onOpen(rule)}
                  gripLabel={t('drag_to_reorder')}
                />
              );
            })}
          </SortableContext>
        </KitoCard>
      </DndContext>
    </>
  );
}

function KitoRuleRow({ rule, sub, off, readonly, onOpen, gripLabel }: {
  rule: FilterRule;
  sub: string;
  off?: string;
  readonly: boolean;
  onOpen?: () => void;
  gripLabel: string;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: rule.id, disabled: readonly });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : undefined,
    zIndex: isDragging ? 10 : undefined,
    position: isDragging ? 'relative' : undefined,
  };
  const label = (
    <>
      <span data-kito-row-label="">
        <span>{rule.name}</span>
        <span data-kito-row-sub="">{sub}</span>
      </span>
      {off && <span data-kito-row-value="">{off}</span>}
    </>
  );
  return (
    <div
      ref={setNodeRef}
      data-kito-row=""
      data-kito-row-static=""
      data-kito-row-two=""
      data-kito-rule-row=""
      data-kito-dragging={isDragging ? '' : undefined}
      data-testid={`kito-rule-${rule.id}`}
      style={style}
    >
      {onOpen ? (
        <button type="button" data-kito-folder-open="" onClick={onOpen}>
          {label}
          <ChevronRight aria-hidden="true" data-kito-row-chevron="" />
        </button>
      ) : label}
      {!readonly && (
        <span
          ref={setActivatorNodeRef}
          data-kito-grip=""
          {...attributes}
          {...listeners}
          role="button"
          tabIndex={-1}
          aria-label={gripLabel}
          onContextMenu={(e) => e.preventDefault()}
        >
          <Menu aria-hidden="true" />
        </span>
      )}
    </div>
  );
}

/** „Von hat die Domain news.de → Newsletter“: the first condition, then what happens. */
export function useRuleSummary(mailboxes: Mailbox[]) {
  const t = useTranslations('settings.filters');
  const tSidebar = useTranslations('sidebar');
  const { tagName } = useKeywordFormat();
  const folder = (action: FilterAction): string => {
    const mailbox = action.mailboxId ? mailboxes.find((m) => m.id === action.mailboxId) : undefined;
    if (mailbox) return localizeMailboxName(mailbox.role, mailbox.name, (k) => tSidebar(`mailboxes.${k}`));
    const last = (action.value ?? '').split('/').pop() ?? '';
    return last === 'INBOX' ? tSidebar('mailboxes.inbox') : last;
  };
  const condition = (c: FilterCondition): string => {
    const field = c.field === 'header' ? (c.headerName || t('condition_fields.header')) : t(`condition_fields.${c.field}`);
    if (c.field === 'all') return field;
    const comparator = t(`comparators.${c.comparator}`);
    if (c.field === 'attachment' && c.comparator === 'has_any') return `${field} ${comparator}`;
    const values = (Array.isArray(c.value) ? c.value : [c.value]).join(` ${t('or')} `);
    return `${field} ${comparator} ${values}`;
  };
  const action = (a: FilterAction): string => {
    if (a.type === 'move') return folder(a);
    if (a.type === 'copy') return `+ ${folder(a)}`;
    if (a.type === 'add_label') return a.value ? tagName(a.value) : t('action_types.add_label');
    if (a.type === 'forward') return `${t('action_types.forward')} ${a.value ?? ''}`.trim();
    return t(`action_types.${a.type}`);
  };
  return (rule: FilterRule): string => {
    const first = rule.conditions[0];
    const more = rule.conditions.length > 1 ? ` +${rule.conditions.length - 1}` : '';
    const doing = rule.actions.filter((a) => a.type !== 'stop').map(action).join(', ');
    return [first ? condition(first) + more : '', doing].filter(Boolean).join(' → ');
  };
}
