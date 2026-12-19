"use client";

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronRight, Plus, Upload, Globe } from '@/components/icons';
import { Dialog } from '@/components/ui/dialog';
import { KitoCard, KitoGroupLabel, KitoHint, KitoRowButton } from '@/components/kitomail/kito-rows';
import { kitoCloseSettings } from '@/components/kitomail/kito-choice';
import { KitoActionSheet } from '@/components/kitomail/action-sheet';
import { AlertListEditor } from '@/components/calendar/alert-list-editor';
import { alertsToRows, rowsToAlerts, type AlertRow } from '@/lib/calendar-alerts';
import { MailAppsSetup } from './mail-apps-setup';
import { CalendarColorPicker } from './calendar-management-settings';
import { KitoNewCalendarSheet } from '@/components/calendar/kito-new-calendar-sheet';
import type { Calendar } from '@/lib/jmap/types';

/** kitomail: the colour new calendars get (Style Guide, Kalender-Standardfarbe). */
export const KITO_NEW_CALENDAR_COLOR = '#9B59EE';

type DefaultAlertsUpdate = Pick<Calendar, 'defaultAlertsWithTime' | 'defaultAlertsWithoutTime'>;

export interface KitoCalendarSubscription {
  id: string;
  name: string;
  color: string;
}

/**
 * kitomail (Style Guide, Kalender, 10.12.2026): the calendars on the phone. One card with
 * the calendars (colour square, name, „Standard“ under the default one, ›), a card with
 * New calendar, Import and Subscribe, and „In anderen Apps nutzen ›“, which opens the same
 * page as Password & sign-in › Zugangsdaten. A calendar opens as a form sheet: name, colour,
 * default reminders, Clear all events and Delete. No sharing (KITOMAIL_FEATURES.sharing).
 */
export function KitoCalendarManagement({
  calendars, colorOf, nameOf, subscriptions, mayCreate, canImport, canSubscribe, isLoading,
  onRename, onColor, onDefaultAlerts, onCreate, onDelete, onClear, onImport, onSubscribe,
  onRefreshSubscription, onEditSubscription, onUnsubscribe,
}: {
  calendars: Calendar[];
  colorOf: (cal: Calendar) => string;
  nameOf: (cal: Calendar) => string;
  subscriptions: KitoCalendarSubscription[];
  mayCreate: boolean;
  canImport: boolean;
  canSubscribe: boolean;
  isLoading: boolean;
  onRename: (cal: Calendar, name: string) => Promise<boolean>;
  onColor: (cal: Calendar, color: string) => void;
  onDefaultAlerts: (cal: Calendar, updates: DefaultAlertsUpdate) => Promise<boolean>;
  onCreate: (name: string, color: string) => Promise<boolean>;
  onDelete: (cal: Calendar) => void;
  onClear: (cal: Calendar) => void;
  onImport: () => void;
  onSubscribe: () => void;
  onRefreshSubscription: (id: string) => void;
  onEditSubscription: (id: string) => void;
  onUnsubscribe: (id: string) => void;
}) {
  const t = useTranslations('calendar.management');
  const tUx = useTranslations('ux_pim_calendar');
  const tWording = useTranslations('uxs_wording');
  const tImport = useTranslations('calendar.import');
  const tSub = useTranslations('calendar.subscription');
  const tSecurity = useTranslations('settings.security');
  const tCommon = useTranslations('common');
  const tShell = useTranslations('shell');

  // null: closed; else the calendar's id (New calendar has its own sheet).
  const [form, setForm] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [name, setName] = useState('');
  const [page, setPage] = useState<'color' | 'alerts' | null>(null);
  const [ask, setAsk] = useState<'delete' | 'clear' | null>(null);
  const [appsOpen, setAppsOpen] = useState(false);
  const [subMenu, setSubMenu] = useState<string | null>(null);
  const [timed, setTimed] = useState<ReturnType<typeof alertsToRows> | null>(null);
  const [allDay, setAllDay] = useState<ReturnType<typeof alertsToRows> | null>(null);
  const [timedRows, setTimedRows] = useState<AlertRow[]>([]);
  const [allDayRows, setAllDayRows] = useState<AlertRow[]>([]);

  const editing = form ? calendars.find((c) => c.id === form) : undefined;
  const close = () => { setForm(null); setPage(null); setAsk(null); };
  const closeAll = () => { close(); kitoCloseSettings(); };

  const openCalendar = (cal: Calendar) => { setForm(cal.id); setName(nameOf(cal)); };
  // New calendar: its own sheet with name and colour (11.12.2026), shared with My calendars.
  const openNew = () => setNewOpen(true);
  const openAlerts = () => {
    if (!editing) return;
    const a = alertsToRows(editing.defaultAlertsWithTime);
    const b = alertsToRows(editing.defaultAlertsWithoutTime);
    setTimed(a); setAllDay(b); setTimedRows(a.rows); setAllDayRows(b.rows);
    setPage('alerts');
  };

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed || isLoading) return;
    if (editing) {
      if (trimmed === nameOf(editing) || await onRename(editing, trimmed)) close();
    }
  };

  const saveAlerts = async () => {
    if (!editing || !timed || !allDay) return;
    // As Bulwark's form: ids unique across both lists and all calendars (Stalwart 1.0, #1435).
    const taken = [
      ...calendars.filter((c) => c.id !== editing.id).flatMap((c) => [
        ...Object.keys(c.defaultAlertsWithTime ?? {}),
        ...Object.keys(c.defaultAlertsWithoutTime ?? {}),
      ]),
      ...Object.keys(timed.preserved), ...Object.keys(allDay.preserved),
    ];
    const ok = await onDefaultAlerts(editing, {
      defaultAlertsWithTime: rowsToAlerts(timedRows, timed.preserved, { prefix: `${editing.id}-timed-`, taken }),
      defaultAlertsWithoutTime: rowsToAlerts(allDayRows, allDay.preserved, { prefix: `${editing.id}-allday-`, taken }),
    });
    if (ok) setPage(null);
  };

  const square = (color: string) => <span data-kito-cal-swatch="" style={{ backgroundColor: color }} aria-hidden="true" />;
  // „Löschen…“ and „Alle Termine löschen…“ without the dots: here they open a confirmation sheet.
  const plain = (label: string) => label.replace(/…$/, '');
  const shownSub = subscriptions.find((s) => s.id === subMenu);

  return (
    <div data-kito-sec="" data-kito-cal="" data-testid="kito-calendar-management">
      <KitoGroupLabel>{t('title')}</KitoGroupLabel>
      {calendars.length > 0 && (
        <KitoCard testId="kito-calendars">
          {calendars.map((cal) => (
            <button
              key={cal.id}
              type="button"
              data-kito-row=""
              data-kito-row-with-icon=""
              data-kito-row-two={cal.isDefault ? '' : undefined}
              data-testid={`kito-calendar-${cal.id}`}
              onClick={() => openCalendar(cal)}
            >
              <span data-kito-row-icon="">{square(colorOf(cal))}</span>
              <span data-kito-row-label="">
                <span>{nameOf(cal)}</span>
                {cal.isDefault && <span data-kito-row-sub="">{t('default')}</span>}
              </span>
              <ChevronRight aria-hidden="true" data-kito-row-chevron="" />
            </button>
          ))}
        </KitoCard>
      )}
      {(mayCreate || canImport || canSubscribe) && (
        <KitoCard>
          {mayCreate && <KitoRowButton icon={<Plus />} label={t('add_calendar')} tone="action" onClick={openNew} testId="kito-calendar-new" />}
          {canImport && <KitoRowButton icon={<Upload />} label={tImport('title')} tone="action" onClick={onImport} testId="kito-calendar-import" />}
          {canSubscribe && <KitoRowButton icon={<Globe />} label={tSub('title')} tone="action" onClick={onSubscribe} testId="kito-calendar-subscribe" />}
        </KitoCard>
      )}

      {subscriptions.length > 0 && (
        <>
          <KitoGroupLabel>{tSub('section_title')}</KitoGroupLabel>
          <KitoCard testId="kito-calendar-subscriptions">
            {subscriptions.map((sub) => (
              <KitoRowButton key={sub.id} icon={square(sub.color)} label={sub.name} onClick={() => setSubMenu(sub.id)} testId={`kito-subscription-${sub.id}`} />
            ))}
          </KitoCard>
        </>
      )}

      <KitoGroupLabel>{tUx('caldav_title')}</KitoGroupLabel>
      <KitoCard>
        <KitoRowButton label={tWording('use_in_other_apps')} onClick={() => setAppsOpen(true)} testId="kito-calendar-other-apps" />
      </KitoCard>
      <KitoHint>{tUx('caldav_hint')}</KitoHint>

      <KitoNewCalendarSheet isOpen={newOpen} onClose={() => setNewOpen(false)} onCreate={onCreate} busy={isLoading} />

      {/* A calendar: a form sheet, ✕ cancels, the check mark saves. */}
      <Dialog
        isOpen={!!form}
        onClose={close}
        title={editing ? nameOf(editing) : ''}
        sheetSave={{ onSave: () => { void save(); }, disabled: !name.trim() || isLoading, label: t('save') }}
      >
        <div data-kito-page="" data-testid="kito-calendar-form">
          <KitoCard>
            <div data-kito-row="" data-kito-row-static="">
              <input
                data-kito-input=""
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void save(); } }}
                placeholder={t('name_placeholder')}
                aria-label={t('name')}
                data-testid="kito-calendar-name"
              />
            </div>
          </KitoCard>
          {editing && (
            <>
              <KitoCard>
                <KitoRowButton label={t('color')} value={square(colorOf(editing))} onClick={() => setPage('color')} testId="kito-calendar-color" />
                {!editing.isShared && (
                  <KitoRowButton label={plain(tUx('default_alerts_open'))} onClick={openAlerts} testId="kito-calendar-alerts" />
                )}
              </KitoCard>
              <KitoCard>
                <KitoRowButton label={plain(tUx('clear_all_events'))} tone="danger" onClick={() => setAsk('clear')} testId="kito-calendar-clear" />
                {!editing.isDefault && (
                  <KitoRowButton label={plain(tUx('delete_calendar'))} tone="danger" onClick={() => setAsk('delete')} testId="kito-calendar-delete" />
                )}
              </KitoCard>
            </>
          )}
        </div>
      </Dialog>

      <Dialog
        isOpen={page === 'color' && !!editing}
        onClose={() => setPage(null)}
        title={t('color')}
        sheetBack={{ onBack: () => setPage(null), label: tShell('back'), onCloseAll: closeAll }}
      >
        <div data-kito-page="" data-testid="kito-calendar-color-page">
          <KitoCard>
            <div data-kito-cal-colors="">
              {editing && (
                <CalendarColorPicker
                  value={colorOf(editing)}
                  onChange={(color) => { onColor(editing, color); setPage(null); }}
                  allowCustom
                />
              )}
            </div>
          </KitoCard>
        </div>
      </Dialog>

      <Dialog
        isOpen={page === 'alerts' && !!editing}
        onClose={() => setPage(null)}
        title={plain(tUx('default_alerts_open'))}
        sheetSave={{ onSave: () => { void saveAlerts(); }, disabled: isLoading, label: t('save') }}
      >
        <div data-kito-page="" data-testid="kito-calendar-alerts-page">
          <KitoGroupLabel>{t('default_alerts_timed')}</KitoGroupLabel>
          <KitoCard>
            <div data-kito-alerts-editor="">
              <AlertListEditor rows={timedRows} onChange={setTimedRows} keptCount={Object.keys(timed?.preserved ?? {}).length} disabled={isLoading} />
            </div>
          </KitoCard>
          <KitoGroupLabel>{t('default_alerts_all_day')}</KitoGroupLabel>
          <KitoCard>
            <div data-kito-alerts-editor="">
              <AlertListEditor rows={allDayRows} onChange={setAllDayRows} keptCount={Object.keys(allDay?.preserved ?? {}).length} disabled={isLoading} />
            </div>
          </KitoCard>
          <KitoHint>{t('default_alerts_hint')}</KitoHint>
        </div>
      </Dialog>

      {/* The same page as Password & sign-in › Zugangsdaten (10.12.2026, variant A). */}
      <Dialog
        isOpen={appsOpen}
        onClose={() => setAppsOpen(false)}
        title={tSecurity('email_client.kito_title')}
        sheetBack={{ onBack: () => setAppsOpen(false), label: tShell('back'), onCloseAll: () => { setAppsOpen(false); kitoCloseSettings(); } }}
      >
        <div data-kito-page="" data-testid="kito-calendar-apps-page">
          {appsOpen && <MailAppsSetup />}
        </div>
      </Dialog>

      <KitoActionSheet
        isOpen={ask === 'delete' && !!editing}
        onClose={() => setAsk(null)}
        message={editing ? t('confirm_delete', { name: nameOf(editing) }) : undefined}
        actions={[{ label: t('delete'), destructive: true, onSelect: () => { if (editing) onDelete(editing); close(); } }]}
        cancelText={tCommon('cancel')}
        testId="kito-calendar-delete-sheet"
      />
      <KitoActionSheet
        isOpen={ask === 'clear' && !!editing}
        onClose={() => setAsk(null)}
        message={editing ? t('confirm_clear', { name: nameOf(editing) }) : undefined}
        actions={[{ label: t('clear_events'), destructive: true, onSelect: () => { if (editing) onClear(editing); setAsk(null); } }]}
        cancelText={tCommon('cancel')}
        testId="kito-calendar-clear-sheet"
      />
      <KitoActionSheet
        isOpen={!!shownSub}
        onClose={() => setSubMenu(null)}
        title={shownSub?.name}
        actions={shownSub ? [
          { label: tSub('refresh'), onSelect: () => { onRefreshSubscription(shownSub.id); setSubMenu(null); } },
          { label: tSub('edit'), onSelect: () => { onEditSubscription(shownSub.id); setSubMenu(null); } },
          { label: tSub('unsubscribe'), destructive: true, onSelect: () => { onUnsubscribe(shownSub.id); setSubMenu(null); } },
        ] : []}
        cancelText={tCommon('cancel')}
        testId="kito-subscription-sheet"
      />
    </div>
  );
}
