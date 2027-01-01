"use client";

import { useState, useRef, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useSettingsStore } from '@/stores/settings-store';
import { downloadBlob } from '@/lib/download-blob';
import { useConfig } from '@/hooks/use-config';
import { SettingsSection, SettingItem, ToggleSwitch } from './settings-section';
import { Button } from '@/components/ui/button';
import { usePolicyStore } from '@/stores/policy-store';
import { useUpdateStore } from '@/stores/update-store';
import { ExternalLink } from '@/components/icons';
import { cn } from '@/lib/cn';
import { getPathPrefix, withBasePath } from '@/lib/browser-navigation';
import { clearCachedData } from '@/lib/clear-cached-data';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useAskInPlace } from '@/components/ui/ask-in-place';
import { ASKING_ROW } from '@/components/ui/use-ask-for-account';
import { toast } from '@/stores/toast-store';
import { DebugSettings } from './debug-settings';
import { MailBackupSettings } from '@/components/mail-transfer/mail-backup-settings';
import { productName } from '@/lib/product-name';
import { isDesktopApp } from '@/lib/desktop/bridge';
import { IS_LITE } from '@/lib/lite';
import { useSettingsMetadataSyncStore } from '@/stores/settings-metadata-sync';
import { DesktopUpdateSettings } from './desktop-update-settings';
import { KITOMAIL_FEATURES } from '@/lib/kitomail-features';
import { useKitoPhone } from '@/hooks/use-kito-phone';
import { KitoCard, KitoHint, KitoRowButton } from '@/components/kitomail/kito-rows';
import { KitoActionSheet } from '@/components/kitomail/action-sheet';

const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || "0.0.0";
const GIT_COMMIT = process.env.NEXT_PUBLIC_GIT_COMMIT || "unknown";
const UPSTREAM_SOURCE_URL = "https://github.com/bulwarkmail/webmail";

function VersionUpdateTag() {
  const t = useTranslations('admin.version');
  const status = useUpdateStore((s) => s.status);
  const startPolling = useUpdateStore((s) => s.startPolling);

  useEffect(() => {
    startPolling();
  }, [startPolling]);

  if (!status?.updateAvailable) return null;
  if (status.severity === 'unknown' || status.severity === 'none') return null;

  const important = status.severity === 'security' || status.severity === 'deprecated';
  const label =
    status.severity === 'security' ? t('severity_security')
    : status.severity === 'deprecated' ? t('severity_deprecated')
    : status.latest ? `${t('severity_normal')}: ${status.latest}`
    : t('severity_normal');

  return (
    <span
      className={cn(
        "ms-2 inline-flex items-center rounded-full px-1.5 py-0.5 text-3xs font-medium align-middle",
        important
          ? "bg-red-500/15 text-red-700 dark:text-red-300"
          : "bg-amber-500/15 text-amber-700 dark:text-amber-300",
      )}
    >
      {label}
    </span>
  );
}

/**
 * The About card, on Settings > About and at the foot of the admin's list: logo, version with the
 * update tag, and the source link. A modified build must offer its own
 * source (AGPL-3.0 §13), so a configured URL replaces the upstream link.
 */
/**
 * `showVersion` off leaves the version line empty: the admin console draws
 * this before it knows whether anyone is signed in.
 */
export function AboutFooter({ showVersion = true }: { showVersion?: boolean }) {
  const t = useTranslations('settings.advanced');
  const { sourceCodeUrl, appName, appLogoLightUrl, appLogoDarkUrl } = useConfig();
  // A branded deployment (APP_NAME / APP_LOGO_*) shows its own name and logo
  // here; without them the card keeps the Bulwark mark and title. (#1160)
  const branded = appName && appName !== 'Webmail';
  const logoLight = withBasePath(appLogoLightUrl || appLogoDarkUrl) || `${getPathPrefix()}/branding/Bulwark_Logo_Color.svg`;
  const logoDark = withBasePath(appLogoDarkUrl || appLogoLightUrl) || `${getPathPrefix()}/branding/Bulwark_Logo_White.svg`;

  return (
    <div data-testid="settings-about" className="px-3 py-2">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <img
            src={logoLight}
            alt={branded ? appName : 'Bulwark'}
            className="w-7 h-7 shrink-0 object-contain dark:hidden"
          />
          <img
            src={logoDark}
            alt={branded ? appName : 'Bulwark'}
            className="w-7 h-7 shrink-0 object-contain hidden dark:block"
          />
          <div className="min-w-0">
            <p className="text-xs font-medium text-foreground truncate">{branded ? appName : t('about.title')}</p>
            <p className="text-2xs text-muted-foreground truncate">
              {showVersion ? (
                <>
                  {/* kitomail (10.12.2026): without a commit id the build shows the version alone, not „(unknown)“. */}
                  v{APP_VERSION}{GIT_COMMIT !== 'unknown' && <> <span className="text-muted-foreground">({GIT_COMMIT})</span></>}
                  <VersionUpdateTag />
                </>
              ) : "\u200b"}
            </p>
          </div>
        </div>
        <a
          href={sourceCodeUrl || UPSTREAM_SOURCE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 inline-flex items-center gap-1 text-2xs text-muted-foreground hover:text-foreground transition-colors"
        >
          {sourceCodeUrl ? t('about.source_code') : 'GitHub'} <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </div>
  );
}

/**
 * Settings > About, the last entry of the page list: the About card with the
 * version and the source link. It was in the sidebar's footer, where it took
 * room from the page list on short screens. In the desktop app it is "About &
 * updates": the app's version, update check and channel follow the card
 * (on General until the settings reorg of 2026-11-05).
 */
export function AboutSettings() {
  const t = useTranslations('uxs_structure.about');
  const appName = productName(useConfig().appName);
  // kitomail (10.12.2026, B1): the page title already says About - no second heading.
  // On the phone the card is white with the Style Guide's corners; the claim is in kitomail.css.
  const few = KITOMAIL_FEATURES.fewSettings;
  const kitoPhone = useKitoPhone() && few;
  if (kitoPhone) {
    return (
      <div data-kito-sec="" data-kito-about="" data-testid="kito-about">
        <KitoCard><AboutFooter /></KitoCard>
      </div>
    );
  }
  if (few) {
    return (
      <div className="space-y-8">
        <div className="-mx-3"><AboutFooter /></div>
        {!IS_LITE && <DesktopUpdateSettings />}
      </div>
    );
  }
  return (
    <div className="space-y-8">
      <SettingsSection id="about" title={t('title', { appName })}>
        <div className="-mx-3">
          <AboutFooter />
        </div>
      </SettingsSection>
      {!IS_LITE && <DesktopUpdateSettings />}
    </div>
  );
}

/**
 * The Backup & import page: keep settings (sync, export, import), bring mail
 * in and save it as files. Offline has a page of its own; fixing a stale
 * view, starting over and debug logging are on Troubleshooting (settings
 * reorg 2026-11-05).
 */
export function AboutDataSettings() {
  const t = useTranslations('settings.advanced');
  const tSettings = useTranslations('settings');
  const { settingsSyncDisabled, updateSetting, exportSettings, importSettings } =
    useSettingsStore();
  const { settingsSyncEnabled } = useConfig();
  const tWords = useTranslations('ux_p3_words');
  // The app has no "other browsers" (settings-p2-4), and its Backup says only what it
  // does: a settings file to export and import (settings-p3-9).
  const [inApp, setInApp] = useState(false);
  useEffect(() => setInApp(isDesktopApp()), []);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { isFeatureEnabled, isSettingLocked, isSettingHidden } = usePolicyStore();
  const handleExport = () => {
    const settingsJson = exportSettings();
    downloadBlob(new Blob([settingsJson], { type: 'application/json' }), `webmail-settings-${new Date().toISOString().split('T')[0]}.json`);
  };

  const handleImport = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const json = event.target?.result as string;
      const success = importSettings(json);
      if (success) {
        toast.success(tSettings('import_success'));
      } else {
        toast.error(tSettings('import_error'));
      }
    };
    reader.readAsText(file);
    // The same file can be picked again after fixing it.
    e.target.value = '';
  };

  // kitomail (10.12.2026): with sync off and the settings export switched off, the section had
  // only its heading - then it is left out.
  const backupEmpty = !settingsSyncEnabled && !isFeatureEnabled('settingsExportEnabled');

  return (
    <div className="space-y-8">
      {!backupEmpty && (
      <SettingsSection id="backup" title={t('sections.backup')} description={inApp ? tWords('backup_app') : t('sections.backup_description')}>
        {settingsSyncEnabled && !isSettingHidden('settingsSyncDisabled') && (
          <SettingItem label={t('settings_sync.label')} description={inApp ? tWords('sync_app') : t('settings_sync.description')} term="sync" locked={isSettingLocked('settingsSyncDisabled')}>
            <ToggleSwitch checked={!settingsSyncDisabled} onChange={(checked) => updateSetting('settingsSyncDisabled', !checked)} />
          </SettingItem>
        )}

        {isFeatureEnabled('settingsExportEnabled') && (
        <SettingItem label={t('export_settings.label')} description={t('export_settings.description')}>
          <Button variant="outline" size="sm" onClick={handleExport}>
            {t('export_settings.button')}
          </Button>
        </SettingItem>
        )}

        {isFeatureEnabled('settingsExportEnabled') && (
        <SettingItem label={t('import_settings.label')} description={t('import_settings.description')}>
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />
            <Button variant="outline" size="sm" onClick={handleImport}>
              {t('import_settings.button')}
            </Button>
          </>
        </SettingItem>
        )}
      </SettingsSection>
      )}

      <MailBackupSettings />
    </div>
  );
}

/**
 * Settings > Troubleshooting, listed only with "Show advanced settings" on
 * (settings reorg 2026-11-05): fix a stale view or start over, and debugging
 * (detailed logging, the desktop app's developer tools). Every section is
 * advanced, so a search result or link shows its row alone with the switch
 * off. These were on Backup & reset and General.
 */
export function TroubleshootingSettings() {
  const t = useTranslations('settings.advanced');
  const { settingsSyncDisabled, resetToDefaults } = useSettingsStore();
  const { settingsSyncEnabled } = useConfig();
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showRefreshConfirm, setShowRefreshConfirm] = useState(false);
  const ask = useAskInPlace();
  const tP2 = useTranslations('uxp2_settings');
  const tCommon = useTranslations('common');
  const kitoPhone = useKitoPhone() && KITOMAIL_FEATURES.fewSettings;
  // A reset keeps the sync choice, so the other devices change only when sync is on (settings-p2-18).
  // Lite syncs through the account's metadata alone, where the server keeps it (#1967).
  const metadataStatus = useSettingsMetadataSyncStore((s) => s.status);
  const syncOn = IS_LITE
    ? metadataStatus !== 'off' && metadataStatus !== 'unsupported'
    : settingsSyncEnabled && !settingsSyncDisabled;

  const handleReset = () => {
    resetToDefaults();
    toast.success(t('reset_settings.done'));
  };
  const resetMessage = `${tP2('reset.message')} ${syncOn ? tP2('reset.sync_on') : tP2('reset.sync_off')}`;

  // kitomail (Style Guide, Fehlerbehebung, 10.12.2026): on the phone two actions in cards,
  // Bulwark's explanations as hints, the questions as action sheets; no heading, no badge.
  if (kitoPhone) {
    return (
      <div data-kito-sec="" data-testid="kito-troubleshooting">
        <KitoCard>
          <KitoRowButton label={t('refresh_cache.label')} tone="action" onClick={() => setShowRefreshConfirm(true)} searchLabel={t('refresh_cache.label')} testId="kito-refresh-cache" />
        </KitoCard>
        <KitoHint>{t('refresh_cache.description')}</KitoHint>
        <KitoCard>
          <KitoRowButton label={t('reset_settings.label')} tone="danger" onClick={() => setShowResetConfirm(true)} searchLabel={t('reset_settings.label')} testId="kito-reset-settings" />
        </KitoCard>
        <KitoHint>{t('reset_settings.description')}</KitoHint>
        <KitoActionSheet
          isOpen={showRefreshConfirm}
          onClose={() => setShowRefreshConfirm(false)}
          title={t('refresh_cache.confirm_title')}
          message={t('refresh_cache.description')}
          actions={[{ label: t('refresh_cache.button'), onSelect: () => clearCachedData() /* reloads the page */ }]}
          cancelText={tCommon('cancel')}
          testId="kito-refresh-sheet"
        />
        <KitoActionSheet
          isOpen={showResetConfirm}
          onClose={() => setShowResetConfirm(false)}
          title={t('reset_settings.confirm_title')}
          message={resetMessage}
          actions={[{ label: t('reset_settings.button'), destructive: true, onSelect: () => { setShowResetConfirm(false); handleReset(); } }]}
          cancelText={tCommon('cancel')}
          testId="kito-reset-sheet"
        />
        <DebugSettings />
      </div>
    );
  }

  const handleRefresh = async () => {
    const ok = await ask.confirm({
      at: 'refresh',
      title: t('refresh_cache.confirm_title'),
      message: t('refresh_cache.description'),
      confirmText: t('refresh_cache.button'),
    });
    if (ok) void clearCachedData(); // reloads the page
  };

  return (
    <div className="space-y-8">
      <SettingsSection id="fix" advanced title={t('sections.fix')} description={t('sections.fix_description')}>
        <div className={ASKING_ROW}>{ask.place('refresh', (
          <SettingItem label={t('refresh_cache.label')} description={t('refresh_cache.description')} term="cache">
            <Button variant="outline" size="sm" onClick={() => void handleRefresh()}>
              {t('refresh_cache.button')}
            </Button>
          </SettingItem>
        ))}</div>

        <SettingItem label={t('reset_settings.label')} description={t('reset_settings.description')}>
          <Button variant="outline" size="sm" onClick={() => setShowResetConfirm(true)}>
            {t('reset_settings.button')}
          </Button>
        </SettingItem>
      </SettingsSection>

      {ask.fallback}
      <ConfirmDialog
        isOpen={showResetConfirm}
        onClose={() => setShowResetConfirm(false)}
        onConfirm={handleReset}
        title={t('reset_settings.confirm_title')}
        message={resetMessage}
        confirmText={t('reset_settings.button')}
        variant="destructive"
      />

      <DebugSettings />
    </div>
  );
}
