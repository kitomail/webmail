"use client";

import { useRef } from 'react';
import { useTranslations } from 'next-intl';
import { useThemeStore } from '@/stores/theme-store';
import { useSettingsStore, type Density } from '@/stores/settings-store';
import { SettingsSection, SettingItem, RadioGroup, ToggleSwitch } from './settings-section';
import { Button } from '@/components/ui/button';
import { ChevronRight } from '@/components/icons';
import { ThemesSettings } from './themes-settings';
import { LayoutSection, SidebarSection, ExperimentalSection } from './layout-settings';
import { PrintingSection } from './printing-settings';
import { cn } from '@/lib/utils';
import { usePolicyStore } from '@/stores/policy-store';
import { useConfig } from '@/hooks/use-config';
import { productName } from '@/lib/product-name';
import { useKitoPhone } from '@/hooks/use-kito-phone';
import { KitoCard, KitoHint, KitoRowButton } from '@/components/kitomail/kito-rows';
import { KitoSelectRow, KitoSwitchRow } from '@/components/kitomail/kito-choice';
import { KITOMAIL_FEATURES } from '@/lib/kitomail-features';
import { useKitoDesign, KITO_DESIGN_MIZU } from '@/hooks/use-kito-design';
import { useMizuNavPinned, setMizuNavPinned } from '@/hooks/use-mizu-nav-pinned';
import { useMizuHeadPinned, setMizuHeadPinned } from '@/hooks/use-mizu-head-pinned';
import { useMizuKlarTitleTaps } from '@/hooks/use-mizu-klar';
import { KitoMizu2Welcome } from '@/components/kitomail/mizu2-welcome';

const DENSITY_PREVIEW: Record<Density, { py: string; gap: string; showAvatar: boolean; showPreview: boolean }> = {
  'extra-compact': { py: 'py-0.5', gap: 'gap-1.5', showAvatar: false, showPreview: false },
  compact:         { py: 'py-1',   gap: 'gap-2',   showAvatar: true,  showPreview: false },
  regular:         { py: 'py-2.5', gap: 'gap-3',   showAvatar: true,  showPreview: true },
  'regular-no-avatars': { py: 'py-2.5', gap: 'gap-3', showAvatar: false, showPreview: true },
  comfortable:     { py: 'py-4',   gap: 'gap-4',   showAvatar: true,  showPreview: true },
};

function DensityPreview({ density }: { density: Density }) {
  const cfg = DENSITY_PREVIEW[density];
  // The list leaves the preview line out when Show preview is off, so the
  // sample does too.
  const showPreview = useSettingsStore((state) => state.showPreview) && cfg.showPreview;
  const rows = [
    { unread: true,  sender: 'Alice Johnson',  subject: 'Project update - Q1 roadmap', preview: 'Here are the latest numbers from…' },
    { unread: false, sender: 'Bob Smith',       subject: 'Re: Meeting notes',           preview: 'Thanks, will review and get back...' },
    { unread: true,  sender: 'Carol Lee',       subject: 'Invoice #4092',               preview: 'Please find attached the invoice…' },
  ];

  return (
    <div className="mt-3 rounded-lg border border-border overflow-hidden bg-background text-xs select-none">
      {rows.map((row, i) => (
        <div
          key={i}
          className={cn(
            "flex items-center px-3 border-b border-border last:border-b-0",
            cfg.py,
            cfg.gap
          )}
        >
          {cfg.showAvatar && (
            <div className={cn(
              "flex-shrink-0 rounded-full bg-muted",
              density === 'comfortable' ? "w-8 h-8" : "w-6 h-6"
            )} />
          )}
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className={cn("truncate", row.unread ? "font-semibold text-foreground" : "text-muted-foreground")}>
                {row.sender}
              </span>
              <span className="text-[0.625rem] text-muted-foreground flex-shrink-0 tabular-nums">12:00</span>
            </div>
            <div className={cn("truncate", row.unread ? "font-medium text-foreground" : "text-foreground")}>
              {row.subject}
            </div>
            {showPreview && (
              <div className="truncate text-muted-foreground">{row.preview}</div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * The Appearance page: theme, text and motion, layout, sidebar, how several
 * accounts show together, and the experimental Pro interface. The former
 * Layout and Themes tabs live here as sections, and Printing (the print
 * style add-ons can offer).
 */
export function AppearanceSettings() {
  const t = useTranslations('settings.appearance');
  const tWords = useTranslations('ux_p3_words');
  const appName = productName(useConfig().appName);
  const { theme, setTheme } = useThemeStore();
  const { density, updateSetting, emailAlwaysLightMode } = useSettingsStore();
  const tMail = useTranslations('settings.email_behavior');
  // kitomail (09.12.2026): „Always show emails in light mode“ moves here from Reading,
  // right under Light or dark, so the two light/dark choices sit together.
  const lightMail = KITOMAIL_FEATURES.fewSettings;
  const { isSettingLocked, isSettingHidden, getColorModePolicy, isFeatureEnabled } = usePolicyStore();
  const phone = useKitoPhone();
  // kitomail (Mizu, r7c): the bars at the bottom can stay in place while scrolling; this device only.
  const mizu = useKitoDesign() === KITO_DESIGN_MIZU;
  const mizuNavPinned = useMizuNavPinned();
  // kitomail (Mizu, r6m, 20.12.2026): the search bar at the top can stay in place; this device only.
  const mizuHeadPinned = useMizuHeadPinned();
  // kitomail (r5v, Mizu 2.0, 17.12.2026): five quick taps on the sheet's title "Appearance" switch the insider extra.
  const kitoRootRef = useRef<HTMLDivElement>(null);
  useMizuKlarTitleTaps(phone && mizu, kitoRootRef);
  const openAccessibility = () => window.dispatchEvent(new CustomEvent('settings-tab-change', { detail: { tab: 'accessibility', section: 'text' } }));

  if (phone) {
    // kitomail (Style Guide, Appearance, phone; decided 08.12.2026): light or dark, and the
    // way to text size. Density, toolbar, sidebar, printing and experiments stay as they
    // are: the phone's list, mail view and sidebar are fixed by the Style Guide.
    const locked = getColorModePolicy().locked;
    const themeOptions = (['light', 'dark', 'system'] as const).map((value) => ({ value, label: t(`theme.${value}`) }));
    return (
      <div ref={kitoRootRef} data-kito-sec="" data-testid="kito-appearance">
        <KitoCard>
          {locked
            ? <KitoRowButton label={t('theme.label')} value={themeOptions.find((o) => o.value === theme)?.label} chevron={false} onClick={() => {}} />
            : <KitoSelectRow label={t('theme.label')} value={theme} options={themeOptions} onChange={(value) => setTheme(value as 'light' | 'dark' | 'system')} testId="kito-appearance-theme" />}
          {lightMail && (
            <KitoSwitchRow label={tMail('always_light_mode.label')} checked={emailAlwaysLightMode}
              onChange={(checked) => updateSetting('emailAlwaysLightMode', checked)} testId="kito-appearance-light-mail" />
          )}
          <KitoRowButton label={t('accessibility_link.label')} onClick={openAccessibility} testId="kito-appearance-accessibility" />
        </KitoCard>
        <KitoHint>{t('accessibility_link.description')}</KitoHint>
        {mizu && <KitoMizu2Welcome />}
        {mizu && (
          <>
            <KitoCard>
              <KitoSwitchRow label={t('kito_mz_nav_pinned.label')} checked={mizuNavPinned}
                onChange={setMizuNavPinned} testId="kito-appearance-mz-nav-pinned" />
            </KitoCard>
            <KitoHint>{t('kito_mz_nav_pinned.description')}</KitoHint>
            <KitoCard>
              <KitoSwitchRow label={t('kito_mz_head_pinned.label')} checked={mizuHeadPinned}
                onChange={setMizuHeadPinned} testId="kito-appearance-mz-head-pinned" />
            </KitoCard>
            <KitoHint>{t('kito_mz_head_pinned.description')}</KitoHint>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* The product's name, not "your webmail" (desktop-p3-16). */}
      <SettingsSection id="theme" title={t('title')} description={tWords('appearance_description', { appName })}>
        <SettingItem label={t('theme.label')} description={t('theme.description')} locked={getColorModePolicy().locked}>
          <RadioGroup
            value={theme}
            onChange={(value) => setTheme(value as 'light' | 'dark' | 'system')}
            options={[
              { value: 'light', label: t('theme.light') },
              { value: 'dark', label: t('theme.dark') },
              { value: 'system', label: t('theme.system') },
            ]}
          />
        </SettingItem>
        {lightMail && (
          <SettingItem label={tMail('always_light_mode.label')} description={tMail('always_light_mode.description')}>
            <ToggleSwitch checked={emailAlwaysLightMode} onChange={(checked) => updateSetting('emailAlwaysLightMode', checked)} />
          </SettingItem>
        )}
        {isFeatureEnabled('themesEnabled') && <ThemesSettings embedded />}
      </SettingsSection>

      <SettingsSection id="text" title={t('sections.text')}>
        {!isSettingHidden('density') && (
        <SettingItem label={t('list_density.label')} description={t('list_density.description')} locked={isSettingLocked('density')}>
          <RadioGroup
            value={density}
            onChange={(value) =>
              updateSetting('density', value as Density)
            }
            options={[
              { value: 'extra-compact', label: t('list_density.extra_compact') },
              { value: 'compact', label: t('list_density.compact') },
              { value: 'regular', label: t('list_density.regular') },
              { value: 'regular-no-avatars', label: t('list_density.regular_no_avatars') },
              { value: 'comfortable', label: t('list_density.comfortable') },
            ]}
          />
          <DensityPreview density={density} />
        </SettingItem>
        )}

        {/* Text size and motion moved to Settings > Accessibility. */}
        <SettingItem label={t('accessibility_link.label')} description={t('accessibility_link.description')}>
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.dispatchEvent(new CustomEvent('settings-tab-change', { detail: { tab: 'accessibility', section: 'text' } }))}
          >
            {t('accessibility_link.button')}
            <ChevronRight className="w-4 h-4 ms-1" />
          </Button>
        </SettingItem>
      </SettingsSection>

      <LayoutSection />
      <SidebarSection />

      <PrintingSection />

      <ExperimentalSection />
    </div>
  );
}
