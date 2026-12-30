"use client";

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useSettingsStore } from '@/stores/settings-store';
import { undoSendOptions } from '@/stores/settings-state';
import type { SendDelaySeconds } from '@/stores/settings-state';
import { useAuthStore } from '@/stores/auth-store';
import { usePolicyStore } from '@/stores/policy-store';
import { useKitoPhone } from '@/hooks/use-kito-phone';
import { Dialog } from '@/components/ui/dialog';
import { KitoCard, KitoGroupLabel, KitoHint, KitoRowButton } from '@/components/kitomail/kito-rows';
import { KitoSelectRow, kitoCloseSettings } from '@/components/kitomail/kito-choice';
import { SettingsSection, SettingItem, Select } from './settings-section';
import { SignaturesSection, KitoSignaturesPage } from './signatures-section';
import { TemplateSettings } from './template-settings';

/**
 * kitomail (09.12.2026; Style Guide, Signatur): Composing shows only what a
 * customer decides - the signature and Undo send. Everything else (plain text,
 * mentions, proofreading, replying, signature placement, warnings) has a fixed value
 * in policy.json. Phone and desktop show the same choice:
 * on the phone a row „Signatur ›“ opens its sub-page, on the desktop the editor is on
 * the page. Templates stay as before, switched by the policy.
 */
export function KitoComposingSettings() {
  const t = useTranslations('settings.email_behavior');
  const tPage = useTranslations('settings.composing_page');
  const tWords = useTranslations('compose_words');
  const tSig = useTranslations('uxs_vacation');
  const tShell = useTranslations('shell');
  const phone = useKitoPhone();
  const templatesEnabled = usePolicyStore((s) => s.isFeatureEnabled('templatesEnabled'));
  const sendDelaySeconds = useSettingsStore((s) => s.sendDelaySeconds);
  const updateSetting = useSettingsStore((s) => s.updateSetting);
  const delayedSendSupported = useAuthStore((s) => s.client?.hasDelayedSend() ?? false);
  const [signatureOpen, setSignatureOpen] = useState(false);

  const undoOptions = undoSendOptions(sendDelaySeconds).map((seconds) => ({
    value: String(seconds),
    label: seconds === 0 ? t('send_delay.off') : t('send_delay.seconds', { seconds }),
  }));
  const setUndo = (value: string) => updateSetting('sendDelaySeconds', Number(value) as SendDelaySeconds);
  const unsupported = sendDelaySeconds > 0 && !delayedSendSupported;

  if (phone) {
    return (
      <div data-kito-sec="" data-testid="kito-composing">
        <KitoCard>
          <KitoRowButton label={tSig('signature_label')} onClick={() => setSignatureOpen(true)} testId="kito-composing-signature" />
        </KitoCard>
        <KitoGroupLabel>{tPage('sections.sending')}</KitoGroupLabel>
        <KitoCard>
          <KitoSelectRow label={tWords('undo_send.label')} value={String(sendDelaySeconds)} options={undoOptions} onChange={setUndo} testId="kito-composing-undo-send" />
        </KitoCard>
        <KitoHint>{tWords('undo_send.description')}</KitoHint>
        {unsupported && <KitoHint>{t('send_delay.unsupported')}</KitoHint>}
        {templatesEnabled && <TemplateSettings />}
        <Dialog
          isOpen={signatureOpen}
          onClose={() => setSignatureOpen(false)}
          title={tSig('signature_label')}
          sheetBack={{ onBack: () => setSignatureOpen(false), label: tShell('back'), onCloseAll: () => { setSignatureOpen(false); kitoCloseSettings(); } }}
        >
          <div data-kito-page="" data-testid="kito-signature-page">
            <KitoSignaturesPage />
          </div>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="space-y-8" data-testid="kito-composing">
      <SignaturesSection kito="desktop" />
      <SettingsSection id="sending" title={tPage('sections.sending')}>
        <SettingItem label={tWords('undo_send.label')} description={tWords('undo_send.description')}>
          <div className="flex flex-col items-end gap-1">
            <Select value={String(sendDelaySeconds)} onChange={setUndo} options={undoOptions} />
            {unsupported && (
              <p className="max-w-64 text-end text-xs text-amber-600 dark:text-amber-400">{t('send_delay.unsupported')}</p>
            )}
          </div>
        </SettingItem>
      </SettingsSection>
      {templatesEnabled && <TemplateSettings />}
    </div>
  );
}
