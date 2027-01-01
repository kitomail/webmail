"use client";

import { useTranslations } from 'next-intl';
import { KitoCard, KitoGroupLabel } from '@/components/kitomail/kito-rows';
import { KitoSelectRow, KitoSwitchRow } from '@/components/kitomail/kito-choice';
import { withoutTrailingNote } from '@/lib/kito-label';
import { ORDER_PRESETS, detectPreset, presetLevels, sanitizeSortLevels, type OrderPreset } from '@/lib/message-list-order';
import { usePolicyStore } from '@/stores/policy-store';
import { useSettingsStore } from '@/stores/settings-store';
import type { SwipeAction } from '@/stores/settings-state';
import { refetchCurrentList } from './message-list-order-settings';

/**
 * kitomail (Style Guide, Nachrichtenliste, phone; decided 09.12.2026): the order as one
 * iOS-menu row with the presets only. No sort levels and no "apply to all folders" on the
 * phone; a custom order made on the computer shows as such and stays until a preset is chosen.
 */
export function KitoMessageListOrderRow() {
  const t = useTranslations('settings.appearance.message_list_order');
  const { messageListOrder, emailKeywords, updateSetting } = useSettingsStore();
  const { isSettingLocked, isSettingHidden } = usePolicyStore();
  if (isSettingHidden('messageListOrder')) return null;

  const preset = detectPreset(messageListOrder);
  const presetTagId = messageListOrder.find((l) => l.criterion === 'tag')?.tagId ?? emailKeywords[0]?.id;
  const options = [
    ...ORDER_PRESETS
      .filter((p) => p !== 'tagged_first' || emailKeywords.length > 0)
      .map((p) => ({ value: p, label: t(`preset.${p}`) })),
    ...(preset === 'custom' ? [{ value: 'custom', label: t('preset.custom') }] : []),
  ];

  return (
    <KitoSelectRow
      label={t('label')}
      value={preset}
      options={options}
      disabled={isSettingLocked('messageListOrder')}
      testId="kito-list-order"
      onChange={(value) => {
        if (value === 'custom') return;
        updateSetting('messageListOrder', sanitizeSortLevels(presetLevels(value as OrderPreset, presetTagId)));
        refetchCurrentList();
      }}
    />
  );
}

/**
 * kitomail (Style Guide, Nachrichtenliste, phone; decided 09.12.2026): three groups with
 * cards, switches and iOS-menu rows, no jump row and no hints. Kept off the phone, their
 * stored values still apply: tinted rows, attachments in the list, the sender pictures
 * link, archive folders, deleting junk for good, loading & search, sort levels.
 * The inbox type is a switch since 28.12.2026 (r8l), above "Group by date": both show in
 * the inbox, so both are set in one place.
 * "Delete permanently" is not offered (no way back); a value set on the computer still shows.
 * The swipe labels drop their "(mobile)" note, which says nothing on a phone.
 */
export function KitoMessageListSettings() {
  const t = useTranslations('settings.email_behavior');
  const tPage = useTranslations('settings.message_list');
  const tList = useTranslations('email_list');
  const tA11y = useTranslations('settings.accessibility');
  const { isSettingLocked, isSettingHidden, isFeatureEnabled } = usePolicyStore();
  const archiveActionEnabled = isFeatureEnabled('archiveActionEnabled');
  // With the Archive action off, a stored 'archive' swipe does nothing (the row
  // has no archive handler), so the select shows it as "none".
  const swipeShown = (action: SwipeAction) => (archiveActionEnabled || action !== 'archive' ? action : 'none');
  const swipeOptions = [
    { value: 'none', label: t('swipe_actions.none') },
    ...(archiveActionEnabled ? [{ value: 'archive', label: t('swipe_actions.archive') }] : []),
    { value: 'delete', label: t('swipe_actions.delete') },
    { value: 'markRead', label: t('swipe_actions.mark_read') },
    { value: 'star', label: t('swipe_actions.star') },
    { value: 'spam', label: t('swipe_actions.spam') },
  ];
  const {
    deleteAction, confirmBulkDelete, confirmDelete, swipeRightAction, swipeLeftAction, showPreview, showVerificationCodes,
    showTagChips, disableThreading, groupListByDate, interfaceLayout, mvInboxType, updateSetting,
  } = useSettingsStore();
  const mountainView = interfaceLayout === 'mountain-view';
  const setInboxType = (type: typeof mvInboxType) => {
    updateSetting('mvInboxType', type);
    refetchCurrentList();
  };
  const deleteOptions = [
    { value: 'trash', label: t('delete_action.trash') },
    { value: 'trash-and-read', label: t('delete_action.trash_and_read') },
    ...(deleteAction === 'permanent' ? [{ value: 'permanent', label: t('delete_action.permanent') }] : []),
  ];
  return (
    <div data-kito-sec="" data-testid="kito-message-list">
      <KitoGroupLabel>{tPage('title')}</KitoGroupLabel>
      <KitoCard>
        <KitoSwitchRow label={t('group_conversations.label')} checked={!disableThreading}
          onChange={(checked) => updateSetting('disableThreading', !checked)} testId="kito-list-threads" />
        {mountainView && (
          <KitoSwitchRow label={t('inbox_type.unread_first')} searchLabel={t('inbox_type.label')} checked={mvInboxType === 'unread-first'}
            onChange={(checked) => setInboxType(checked ? 'unread-first' : 'default')} testId="kito-list-unread-first" />
        )}
        {!isSettingHidden('groupListByDate') && (
          <KitoSwitchRow label={tList('group_by_date')} checked={groupListByDate} disabled={isSettingLocked('groupListByDate')}
            onChange={(checked) => updateSetting('groupListByDate', checked)} testId="kito-list-by-date" />
        )}
        {!isSettingHidden('showPreview') && (
          <KitoSwitchRow label={t('show_preview.label')} checked={showPreview} disabled={isSettingLocked('showPreview')}
            onChange={(checked) => updateSetting('showPreview', checked)} testId="kito-list-preview" />
        )}
        <KitoMessageListOrderRow />
        <KitoSwitchRow label={t('show_verification_codes.label')} checked={showVerificationCodes}
          onChange={(checked) => updateSetting('showVerificationCodes', checked)} testId="kito-list-codes" />
        {!isSettingHidden('showTagChips') && (
          <KitoSwitchRow label={t('show_tag_chips.label')} checked={showTagChips} disabled={isSettingLocked('showTagChips')}
            onChange={(checked) => updateSetting('showTagChips', checked)} testId="kito-list-tags" />
        )}
      </KitoCard>

      <KitoGroupLabel>{tPage('sections.actions')}</KitoGroupLabel>
      <KitoCard>
        <KitoSelectRow label={withoutTrailingNote(t('swipe_right_action.label'))} value={swipeShown(swipeRightAction)} options={swipeOptions}
          onChange={(value) => updateSetting('swipeRightAction', value as SwipeAction)} testId="kito-list-swipe-right" />
        <KitoSelectRow label={withoutTrailingNote(t('swipe_left_action.label'))} value={swipeShown(swipeLeftAction)} options={swipeOptions}
          onChange={(value) => updateSetting('swipeLeftAction', value as SwipeAction)} testId="kito-list-swipe-left" />
      </KitoCard>

      <KitoGroupLabel>{tPage('sections.delete')}</KitoGroupLabel>
      <KitoCard>
        {!isSettingHidden('deleteAction') && (
          <KitoSelectRow label={t('delete_action.label')} value={deleteAction} options={deleteOptions} disabled={isSettingLocked('deleteAction')}
            onChange={(value) => updateSetting('deleteAction', value as 'trash' | 'trash-and-read' | 'permanent')} testId="kito-list-delete-action" />
        )}
        <KitoSwitchRow label={t('confirm_bulk_delete.label')} checked={confirmBulkDelete}
          onChange={(checked) => updateSetting('confirmBulkDelete', checked)} testId="kito-list-confirm-bulk" />
        {!isSettingHidden('confirmDelete') && (
          <KitoSwitchRow label={tA11y('confirm_delete.label')} checked={confirmDelete} disabled={isSettingLocked('confirmDelete')}
            onChange={(checked) => updateSetting('confirmDelete', checked)} testId="kito-list-confirm-delete" />
        )}
      </KitoCard>
    </div>
  );
}
