"use client";

import { useTranslations } from 'next-intl';
import { useSettingsStore } from '@/stores/settings-store';
import { SettingsSection, SettingItem, ToggleSwitch } from './settings-section';
import { LanguageSettings } from './language-settings';
import { ProtocolHandlerSettings } from './protocol-handler-settings';
import { useTour } from '@/components/tour/tour-provider';
import { Button } from '@/components/ui/button';
import { PlayCircle } from '@/components/icons';
import { IS_LITE } from '@/lib/lite';
import { useKitoPhone } from '@/hooks/use-kito-phone';
import { useConfig } from '@/hooks/use-config';
import { KitoCard, KitoHint } from '@/components/kitomail/kito-rows';
import { KitoSwitchRow } from '@/components/kitomail/kito-choice';

/**
 * The General page: language and time, which links the browser hands to
 * Bulwark (the former Default apps tab; its handler routes do not exist in
 * the static Lite build, and the desktop app has its own "Default mail app"
 * row on the Desktop app page instead), and the getting-started tour.
 * Settings reorg 2026-11-05: the app lock went to Privacy & security, the
 * desktop app's rows to Desktop app, its updates to About & updates and the
 * developer tools to Troubleshooting.
 */
export function GeneralSettings({ supportsCalendar }: { supportsCalendar: boolean }) {
  const tTour = useTranslations('tour');
  const tSync = useTranslations('settings.advanced.settings_sync');
  const { showOnboardingOnNewDevices, settingsSyncDisabled, updateSetting } = useSettingsStore();
  const { settingsSyncEnabled } = useConfig();
  const { startTour, resetTourCompletion } = useTour();
  const phone = useKitoPhone();

  if (phone) {
    // kitomail (decided 08.12.2026): on the phone only language, region and time. Safari
    // can't hand mailto/webcal links to a website, and the tour isn't designed for it.
    return (
      <div data-kito-sec="" data-testid="kito-general">
        <LanguageSettings phone />
        {/* kitomail (decided 28.12.2026): Backup & import isn't on the phone, so settings sync
            could not be switched off there. Bulwark's words, in a card of its own. */}
        {settingsSyncEnabled && (
          <>
            <KitoCard>
              <KitoSwitchRow label={tSync('label')} checked={!settingsSyncDisabled}
                onChange={(checked) => updateSetting('settingsSyncDisabled', !checked)} testId="kito-general-sync" />
            </KitoCard>
            <KitoHint>{tSync('description')}</KitoHint>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <LanguageSettings />

      {!IS_LITE && <ProtocolHandlerSettings supportsCalendar={supportsCalendar} />}

      <SettingsSection id="tour" title={tTour('settings_section')}>
        <SettingItem label={tTour('restart_title')} description={tTour('restart_desc')}>
          <Button
            variant="outline"
            size="sm"
            onClick={() => { resetTourCompletion(); startTour(); }}
            className="text-xs h-7"
          >
            <PlayCircle className="w-3.5 h-3.5 me-1" />
            {tTour('restart_button')}
          </Button>
        </SettingItem>

        <SettingItem label={tTour('show_on_new_devices_title')} description={tTour('show_on_new_devices_desc')} advanced>
          <ToggleSwitch
            checked={showOnboardingOnNewDevices}
            onChange={(checked) => updateSetting('showOnboardingOnNewDevices', checked)}
          />
        </SettingItem>
      </SettingsSection>
    </div>
  );
}
