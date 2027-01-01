"use client";

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useCalendarStore } from '@/stores/calendar-store';
import type { CalendarViewMode } from '@/stores/calendar/types';
import { useAuthStore } from '@/stores/auth-store';
import { usePolicyStore } from '@/stores/policy-store';
import { useSettingsStore } from '@/stores/settings-store';
import { toast } from '@/stores/toast-store';
import { useKitoPhone } from '@/hooks/use-kito-phone';
import { KitoCard, KitoGroupLabel, KitoHint } from '@/components/kitomail/kito-rows';
import { KitoSelectRow, KitoSwitchRow } from '@/components/kitomail/kito-choice';
import { KitoDefaultReminder } from '@/components/kitomail/kito-default-reminder';
import { formatDisplayHour } from '@/lib/calendar-display-range';
import { EVENT_LENGTHS, type EventLength } from '@/lib/calendar-event-length';
import { shownErrorText } from '@/lib/error-message';
import { KITOMAIL_FEATURES } from '@/lib/kitomail-features';
import { SettingsSection, SettingItem, Select, ToggleSwitch } from './settings-section';

/**
 * kitomail („gute Standardwerte statt Schalter“, 10.12.2026): of Bulwark's calendar settings only
 * the default view, the event length, the default reminder, week numbers and the visible hours
 * stay; the rest is fixed in policy.json. Phone and desktop show the same choice.
 */
export function KitoCalendarSettings() {
  const t = useTranslations('calendar.settings');
  const tViews = useTranslations('calendar.views');
  const tx = useTranslations('uxs_vacation');
  const phone = useKitoPhone();
  const { viewMode, setViewMode, participantIdentities, fetchParticipantIdentities, setDefaultParticipantIdentity } = useCalendarStore();
  const client = useAuthStore((s) => s.client);
  const { showWeekNumbers, defaultEventLength, calendarDayStartHour, calendarDayEndHour, timeFormat, updateSetting } = useSettingsStore();
  const { isSettingLocked } = usePolicyStore();

  useEffect(() => {
    if (client && participantIdentities.length === 0) void fetchParticipantIdentities(client);
  }, [client, participantIdentities.length, fetchParticipantIdentities]);

  // The end list only offers hours after the start, and moving the start past the end pushes the end along.
  const hourOptions = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => ({ value: String(from + i), label: formatDisplayHour(from + i, timeFormat) }));
  const setStartHour = (hour: number) => {
    updateSetting('calendarDayStartHour', hour);
    if (calendarDayEndHour <= hour) updateSetting('calendarDayEndHour', hour + 1);
  };
  const startOptions = hourOptions(0, 23);
  const endOptions = hourOptions(Math.min(23, calendarDayStartHour) + 1, 24);

  const viewOptions = [
    { value: 'month', label: tViews('month') },
    { value: 'week', label: tViews('week') },
    { value: 'day', label: tViews('day') },
    { value: 'agenda', label: tViews('agenda') },
  ];
  const lengthOptions = EVENT_LENGTHS.map((minutes) => ({
    value: String(minutes),
    label: minutes < 60 ? t('event_length_minutes', { minutes }) : t('event_length_hours', { hours: minutes / 60 }),
  }));

  if (phone) {
    // „Von (optional)“ of the out of office reply without its bracket, as there.
    const plain = (label: string) => label.replace(/\s*\([^)]*\)\s*$/, '');
    return (
      <div data-kito-sec="" data-kito-cal="" data-testid="kito-calendar-settings">
        <KitoCard>
          <KitoSelectRow label={t('default_view')} value={viewMode} options={viewOptions} onChange={(value) => setViewMode(value as CalendarViewMode)} testId="kito-cal-view" />
          <KitoSelectRow label={t('default_event_length')} value={String(defaultEventLength)} options={lengthOptions} onChange={(value) => updateSetting('defaultEventLength', Number(value) as EventLength)} testId="kito-cal-length" />
          <KitoSwitchRow label={t('show_week_numbers')} checked={showWeekNumbers} onChange={(checked) => updateSetting('showWeekNumbers', checked)} testId="kito-cal-week-numbers" />
        </KitoCard>
        {!KITOMAIL_FEATURES.remindersPerCalendar && <KitoDefaultReminder phone />}
        <KitoGroupLabel>{t('visible_hours')}</KitoGroupLabel>
        <KitoCard testId="kito-cal-hours">
          <KitoSelectRow label={plain(tx('from_label'))} value={String(calendarDayStartHour)} options={startOptions} onChange={(value) => setStartHour(parseInt(value, 10))} testId="kito-cal-hours-from" />
          <KitoSelectRow label={plain(tx('until_label'))} value={String(calendarDayEndHour)} options={endOptions} onChange={(value) => updateSetting('calendarDayEndHour', parseInt(value, 10))} testId="kito-cal-hours-until" />
        </KitoCard>
        <KitoHint>{t('limit_hours_desc')}</KitoHint>
      </div>
    );
  }

  return (
    <SettingsSection id="calendar" title={t('title')}>
      <SettingItem label={t('default_view')}>
        <Select value={viewMode} onChange={(value) => setViewMode(value as CalendarViewMode)} options={viewOptions} />
      </SettingItem>
      <SettingItem label={t('default_event_length')} description={t('default_event_length_desc')} locked={isSettingLocked('defaultEventLength')}>
        <Select value={String(defaultEventLength)} onChange={(value) => updateSetting('defaultEventLength', Number(value) as EventLength)} options={lengthOptions} />
      </SettingItem>
      {!KITOMAIL_FEATURES.remindersPerCalendar && <KitoDefaultReminder phone={false} />}
      {client && participantIdentities.length > 1 && (
        <SettingItem label={t('organizer_identity')} description={t('organizer_identity_desc')}>
          <Select
            value={participantIdentities.find((i) => i.isDefault)?.id ?? participantIdentities[0]?.id ?? ''}
            onChange={(value) => {
              setDefaultParticipantIdentity(client, value).catch((err) => {
                toast.error(shownErrorText(err, t('organizer_identity_failed')));
              });
            }}
            options={participantIdentities.map((i) => {
              const address = i.calendarAddress.replace(/^mailto:/i, '');
              return { value: i.id, label: i.name && i.name !== address ? `${i.name} <${address}>` : address };
            })}
          />
        </SettingItem>
      )}
      <SettingItem label={t('show_week_numbers')} description={t('show_week_numbers_desc')} locked={isSettingLocked('showWeekNumbers')}>
        <ToggleSwitch checked={showWeekNumbers} onChange={(checked) => updateSetting('showWeekNumbers', checked)} />
      </SettingItem>
      <SettingItem label={t('visible_hours')}>
        <div className="flex items-center gap-2">
          <Select value={String(calendarDayStartHour)} onChange={(value) => setStartHour(parseInt(value, 10))} options={startOptions} ariaLabel={t('visible_hours_start')} />
          <span className="text-muted-foreground">–</span>
          <Select value={String(calendarDayEndHour)} onChange={(value) => updateSetting('calendarDayEndHour', parseInt(value, 10))} options={endOptions} ariaLabel={t('visible_hours_end')} />
        </div>
      </SettingItem>
    </SettingsSection>
  );
}
