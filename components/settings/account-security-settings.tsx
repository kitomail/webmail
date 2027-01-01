'use client';

import { useState, useEffect, useRef } from 'react';
import { IS_DESKTOP_BUILD } from '@/lib/desktop/flag';
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard';
import { useFormatter, useTranslations } from 'next-intl';
import QRCode from 'qrcode';
import * as OTPAuth from 'otpauth';
import { Shield, Smartphone, Lock, Trash2, Plus, Eye, EyeOff, Copy, Check, Loader2, ChevronDown, Unlock, KeyRound } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateField } from '@/components/ui/date-field';
import { SettingsSection, SettingItem, ToggleSwitch, AdvancedOnly } from './settings-section';
import { useAccountSecurityStore, type AppPasswordInfo, type ApiKeyInfo, type AppCredentialInput } from '@/stores/account-security-store';
import { useAuthStore } from '@/stores/auth-store';
import { useAccountStore } from '@/stores/account-store';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';
import { sanitizeI18nHtml } from '@/lib/email-sanitization';
import { IS_LITE } from '@/lib/lite';
import { isPasswordSession } from '@/lib/auth/password-session';
import { useConfig } from '@/hooks/use-config';
import { useTooManyAttemptsText } from '@/hooks/use-too-many-attempts-text';
import { TooManyAttemptsError } from '@/stores/auth/login-errors';
import { fromDisplayDate } from '@/lib/timezone';
import { totpIssuer } from '@/lib/totp-issuer';
import { useAskForAccount } from '@/components/ui/use-ask-for-account';
import { TermInfo } from '@/components/ui/term';
import { IconButton } from '@/components/ui/icon-button';
import { MailAppsSetup } from './mail-apps-setup';
import { MaskedAddressesSection } from './masked-addresses-section';
import { LinkDeviceSection } from './link-device-section';
import { SectionLoading, SectionTitle, useLabelIds } from './security-section-parts';
import { useKitoPhone } from '@/hooks/use-kito-phone';
import { KITOMAIL_FEATURES } from '@/lib/kitomail-features';
import { Dialog } from '@/components/ui/dialog';
import { KITO_CLOSE_SETTINGS_SHEET } from '@/lib/kito-settings-sheet';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useConfirmDialog } from '@/hooks/use-confirm-dialog';
import { KitoCard, KitoCopyRow, KitoGroupLabel, KitoHint, KitoRowButton } from '@/components/kitomail/kito-rows';
import { Key, Mask, Monitor } from '@/components/icons';

/** kitomail (phone): the form sheet's check mark submits the form (formId) and the sheet closes on success. */
interface KitoFormSheetProps {
  formId?: string;
  onCanSubmitChange?: (canSubmit: boolean) => void;
  onDone?: () => void;
}

function PasswordChangeSection({ formId, onCanSubmitChange, onDone }: KitoFormSheetProps = {}) {
  const t = useTranslations('settings.security');
  // kitomail: in the phone sheet the fields are rows with their name as placeholder; the
  // heading and the button are the sheet's title and check mark.
  const sheet = !!formId;
  const labelFor = useLabelIds();
  const tLogin = useTranslations('login');
  const { changePassword, isSaving, otpEnabled } = useAccountSecurityStore();
  const [currentPassword, setCurrentPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError(t('password.error_min_length'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t('password.error_mismatch'));
      return;
    }

    const accountId = useAuthStore.getState().activeAccountId;
    try {
      await changePassword(currentPassword, newPassword, otpEnabled ? otpCode : undefined);
      setCurrentPassword('');
      setOtpCode('');
      setNewPassword('');
      setConfirmPassword('');
      // Stalwart revokes the account's tokens with the old password, refresh
      // token included, so a password plus TOTP session ends here (#1432).
      // Not for another account opened meanwhile.
      const auth = useAuthStore.getState();
      if (auth.activeAccountId === accountId && auth.authMode !== 'basic') {
        toast.success(t('password.success'), t('password.sign_in_again'));
        void auth.logout({ endProviderSession: false, keepLocalData: true });
        return;
      }
      toast.success(t('password.success'));
      onDone?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('password.error_generic');
      setError(msg);
      toast.error(t('password.error_title'), msg);
    }
  };

  const canSubmit = !isSaving && !!currentPassword && !!newPassword && !!confirmPassword && !(otpEnabled && !otpCode.trim());
  useEffect(() => { onCanSubmitChange?.(canSubmit); }, [canSubmit, onCanSubmitChange]);
  const labelCls = sheet ? 'sr-only' : 'text-xs text-muted-foreground mb-1 block';
  const ph = (key: string) => (sheet ? t(key) : undefined);

  return (
    <div className="space-y-4" data-kito-form={sheet ? '' : undefined}>
      {!sheet && <SectionTitle icon={Key} title={t('password.title')} className="mb-2" />}
      <form id={formId} onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor={labelFor("current")} className={labelCls}>{t('password.current')}</label>
          <div className="relative">
            <Input
              id={labelFor("current")}
              placeholder={ph('password.current')}
              type={showCurrent ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              autoComplete="current-password"
              className="pe-10"
            />
            <IconButton
              label={showCurrent ? tLogin('hide_password') : tLogin('show_password')}
              aria-pressed={showCurrent}
              onClick={() => setShowCurrent(!showCurrent)}
              className="absolute end-1 top-1/2 -translate-y-1/2 text-muted-foreground"
            >
              {showCurrent ? <EyeOff /> : <Eye />}
            </IconButton>
          </div>
        </div>
        {otpEnabled && (
          <div>
            <label htmlFor={labelFor("verification_code")} className={labelCls}>{t('totp.verification_code')}</label>
            <Input
              id={labelFor("verification_code")}
              placeholder={ph('totp.verification_code')}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
            />
          </div>
        )}
        <div>
          <label htmlFor={labelFor("new")} className={labelCls}>{t('password.new')}</label>
          <div className="relative">
            <Input
              id={labelFor("new")}
              placeholder={ph('password.new')}
              type={showNew ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              minLength={8}
              autoComplete="new-password"
              className="pe-10"
            />
            <IconButton
              label={showNew ? tLogin('hide_password') : tLogin('show_password')}
              aria-pressed={showNew}
              onClick={() => setShowNew(!showNew)}
              className="absolute end-1 top-1/2 -translate-y-1/2 text-muted-foreground"
            >
              {showNew ? <EyeOff /> : <Eye />}
            </IconButton>
          </div>
        </div>
        <div>
          <label htmlFor={labelFor("confirm")} className={labelCls}>{t('password.confirm')}</label>
          <Input
            id={labelFor("confirm")}
            placeholder={ph('password.confirm')}
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            minLength={8}
            autoComplete="new-password"
          />
        </div>
        {error && (
          <p className="text-xs text-destructive">{error}</p>
        )}
        {!sheet && (
        <Button
          type="submit"
          size="sm"
          disabled={isSaving || !currentPassword || !newPassword || !confirmPassword || (otpEnabled && !otpCode.trim())}
        >
          {isSaving ? <Loader2 className="w-4 h-4 me-2 animate-spin" /> : null}
          {t('password.submit')}
        </Button>
        )}
      </form>
    </div>
  );
}

function generateTotp(accountLabel: string, issuer: string): { totp: OTPAuth.TOTP; url: string } {
  const totp = new OTPAuth.TOTP({
    issuer,
    label: accountLabel || 'account',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: new OTPAuth.Secret({ size: 20 }),
  });
  return { totp, url: totp.toString() };
}

/**
 * `turnOffOnly`: a session signed in with a code, whose tokens can't read or
 * change the account's settings. It can still turn two-step sign-in off, since
 * that signs in once with the password and code typed here.
 */
function TotpSection({ turnOffOnly = false }: { turnOffOnly?: boolean }) {
  const t = useTranslations('settings.security');
  const tLogin = useTranslations('login');
  const labelFor = useLabelIds();
  // kitomail: on the phone the switch is a row in a card; setting up and turning off are form sheets.
  const phone = useKitoPhone();
  const tooManyText = useTooManyAttemptsText();
  const { otpEnabled, enableTotp, disableTotp, isSaving, isLoadingAuth } = useAccountSecurityStore();
  const { client } = useAuthStore();
  const { appName } = useConfig();

  const [setupUrl, setSetupUrl] = useState<string | null>(null);
  const [setupTotp, setSetupTotp] = useState<OTPAuth.TOTP | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [setupError, setSetupError] = useState<string | null>(null);
  const [disableOpen, setDisableOpen] = useState(false);
  const [turnedOff, setTurnedOff] = useState(false);

  useEffect(() => {
    if (!setupUrl) { setQrDataUrl(null); return; }
    let cancelled = false;
    QRCode.toDataURL(setupUrl, { width: 220, margin: 1 })
      .then((url) => { if (!cancelled) setQrDataUrl(url); })
      .catch(() => { /* ignore */ });
    return () => { cancelled = true; };
  }, [setupUrl]);

  const startSetup = () => {
    const { totp, url } = generateTotp(client?.getUsername() ?? 'account', totpIssuer(appName));
    setSetupTotp(totp);
    setSetupUrl(url);
    setPassword('');
    setOtpCode('');
    setSetupError(null);
  };

  const cancelSetup = () => {
    setSetupTotp(null);
    setSetupUrl(null);
    setPassword('');
    setOtpCode('');
    setSetupError(null);
  };

  const confirmSetup = async () => {
    if (!setupTotp || !setupUrl) return;
    if (!otpCode.trim()) { setSetupError(t('totp.code_required')); return; }
    if (setupTotp.validate({ token: otpCode.trim(), window: 1 }) === null) {
      setSetupError(t('totp.code_invalid'));
      return;
    }

    const accountId = useAuthStore.getState().activeAccountId;
    try {
      const goesOn = await enableTotp(password, setupUrl, otpCode.trim());
      cancelSetup();
      const auth = useAuthStore.getState();
      if (!goesOn && auth.activeAccountId === accountId) {
        toast.success(t('totp.enabled'), tLogin('session_expired'));
        void auth.logout({ endProviderSession: false, keepLocalData: true });
        return;
      }
      toast.success(t('totp.enabled'));
    } catch (err) {
      setSetupError(err instanceof Error ? err.message : t('totp.enable_error'));
    }
  };

  const disableErrorText = (err: unknown): string => {
    const message = err instanceof Error ? err.message : '';
    if (message === 'invalid_credentials') return tLogin('error.totp_invalid');
    if (message === 'too_many_attempts') return tooManyText(new TooManyAttemptsError((err as { retryAfter?: string | null }).retryAfter ?? null).retryAt);
    // The other codes of the turn-off route say nothing to a user.
    return !message || /^[a-z_]+$/.test(message) || message.startsWith('HTTP ') ? t('totp.disable_error') : message;
  };

  const handleDisable = async () => {
    try {
      await disableTotp(password, otpCode);
      setTurnedOff(true);
      setDisableOpen(false);
      setPassword('');
      setOtpCode('');
      setSetupError(null);
      toast.success(t('totp.disabled'));
    } catch (err) {
      setSetupError(disableErrorText(err));
    }
  };

  const handleToggle = (enable: boolean) => {
    setSetupError(null);
    if (enable) {
      startSetup();
    } else if (setupUrl && !otpEnabled) {
      cancelSetup();
    } else {
      setDisableOpen(true);
      setPassword('');
      setOtpCode('');
    }
  };

  if (turnOffOnly && turnedOff) return null;

  if (isLoadingAuth) {
    return (
      <SettingItem label={t('totp.label')} description={t('totp.description')}>
        <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
      </SettingItem>
    );
  }

  if (phone) {
    const closeDisable = () => { setDisableOpen(false); setPassword(''); setOtpCode(''); setSetupError(null); };
    return (
      <div data-kito-totp="">
        <KitoCard>
          <div data-kito-row="" data-kito-row-static="" data-search-label={t('totp.label')}>
            <span data-kito-row-label="">{t('totp.label')}</span>
            <ToggleSwitch checked={otpEnabled || !!setupUrl} onChange={handleToggle} disabled={isSaving} ariaLabel={t('totp.label')} />
          </div>
        </KitoCard>
        <KitoHint>{t('totp.description')}</KitoHint>

        <Dialog
          isOpen={!!setupUrl}
          onClose={cancelSetup}
          title={t('totp.label')}
          description={t('totp.setup_instructions')}
          sheetSave={{ onSave: () => { void confirmSetup(); }, disabled: isSaving || !password || !otpCode.trim(), label: t('totp.confirm') }}
        >
          <div data-kito-page="">
            <KitoCard>
              {qrDataUrl && (
                <div data-kito-qr="">
                  <img src={qrDataUrl} alt="TOTP QR code" />
                </div>
              )}
              {setupUrl && (
                <a href={setupUrl} data-kito-row="" data-kito-tone="action" data-testid="totp-open-in-app">
                  <span data-kito-row-label="">{t('totp.kito_open_in_app')}</span>
                </a>
              )}
              {setupUrl && <KitoCopyRow value={setupUrl} copyLabel={t('email_client.copy')} mono testId="totp-setup-url" />}
            </KitoCard>
            <KitoCard>
              <div data-kito-row="" data-kito-row-static="">
                <input data-kito-input="" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t('password.current')} aria-label={t('password.current')} autoComplete="current-password" />
              </div>
              <div data-kito-row="" data-kito-row-static="">
                <input data-kito-input="" value={otpCode} onChange={(e) => setOtpCode(e.target.value)} placeholder={t('totp.verification_code')} aria-label={t('totp.verification_code')} inputMode="numeric" autoComplete="one-time-code" maxLength={6} />
              </div>
            </KitoCard>
            {setupError && <p data-kito-error="" role="alert">{setupError}</p>}
          </div>
        </Dialog>

        <Dialog
          isOpen={disableOpen}
          onClose={closeDisable}
          title={t('totp.label')}
          description={t('totp.disable_confirm_prompt')}
          sheetSave={{ onSave: () => { void handleDisable(); }, disabled: isSaving || !password || !otpCode.trim(), label: t('totp.disable'), danger: true }}
        >
          <div data-kito-page="">
            <KitoCard>
              <div data-kito-row="" data-kito-row-static="">
                <input data-kito-input="" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t('password.current')} aria-label={t('password.current')} autoComplete="current-password" />
              </div>
              <div data-kito-row="" data-kito-row-static="">
                <input data-kito-input="" value={otpCode} onChange={(e) => setOtpCode(e.target.value)} placeholder={t('totp.verification_code')} aria-label={t('totp.verification_code')} inputMode="numeric" autoComplete="one-time-code" maxLength={6} />
              </div>
            </KitoCard>
            {setupError && <p data-kito-error="" role="alert">{setupError}</p>}
          </div>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <SettingItem label={t('totp.label')} description={t('totp.description')} term="totp">
        {turnOffOnly ? (
          !disableOpen && <Button size="sm" variant="outline" onClick={() => handleToggle(false)}>{t('totp.disable')}</Button>
        ) : (
          <ToggleSwitch
            checked={otpEnabled || !!setupUrl}
            onChange={handleToggle}
            disabled={isSaving}
          />
        )}
      </SettingItem>

      {setupUrl && (
        <div className="ms-4 p-3 bg-muted rounded-md space-y-3">
          <p className="text-xs text-muted-foreground">{t('totp.setup_instructions')}</p>
          {qrDataUrl && (
            <div className="flex justify-center">
              <img src={qrDataUrl} alt="TOTP QR code" className="rounded bg-white p-2" />
            </div>
          )}
          <div className="flex items-center gap-2">
            <code dir="ltr" className="text-xs bg-background px-2 py-1 rounded border border-border flex-1 truncate">{setupUrl}</code>
          </div>
          <div>
            <label htmlFor={labelFor("current-1")} className="text-xs text-muted-foreground mb-1 block">{t('password.current')}</label>
            <Input id={labelFor("current-1")} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </div>
          <div>
            <label htmlFor={labelFor("verification_code-1")} className="text-xs text-muted-foreground mb-1 block">{t('totp.verification_code')}</label>
            <Input id={labelFor("verification_code-1")} value={otpCode} onChange={(e) => setOtpCode(e.target.value)} inputMode="numeric" maxLength={6} />
          </div>
          {setupError && <p className="text-xs text-destructive">{setupError}</p>}
          <div className="flex gap-2">
            <Button size="sm" onClick={confirmSetup} disabled={isSaving || !password || !otpCode}>
              {isSaving ? <Loader2 className="w-4 h-4 me-1 animate-spin" /> : null}
              {t('totp.confirm')}
            </Button>
            <Button size="sm" variant="ghost" onClick={cancelSetup}>{t('app_passwords.cancel')}</Button>
          </div>
        </div>
      )}

      {disableOpen && (
        <div className="ms-4 p-3 bg-muted rounded-md space-y-2">
          <p className="text-xs text-muted-foreground">{t('totp.disable_confirm_prompt')}</p>
          <Input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t('password.current')}
            aria-label={t('password.current')}
            autoComplete="current-password"
          />
          <Input
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value)}
            placeholder={t('totp.verification_code')}
            aria-label={t('totp.verification_code')}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
          />
          {setupError && <p className="text-xs text-destructive">{setupError}</p>}
          <div className="flex gap-2">
            <Button size="sm" variant="destructive" onClick={handleDisable} disabled={isSaving || !password || !otpCode.trim()}>
              {isSaving ? <Loader2 className="w-4 h-4 me-1 animate-spin" /> : null}
              {t('totp.disable')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => { setDisableOpen(false); setPassword(''); setSetupError(null); }}>
              {t('app_passwords.cancel')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function parseIpList(raw: string): string[] {
  return raw
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function CredentialRow({ entry, onRemove, isSaving, deleteLabel }: { entry: AppPasswordInfo | ApiKeyInfo; onRemove: (id: string) => void; isSaving: boolean; deleteLabel: string }) {
  const tPush = useTranslations('settings.notifications.push');
  const format = useFormatter();
  return (
    <div className="flex items-start justify-between py-2 px-3 bg-muted/50 rounded-md gap-2">
      <div className="flex flex-col min-w-0 flex-1">
        <span className="text-sm text-foreground truncate">{entry.description || entry.id}</span>
        {entry.createdAt && (
          <span className="text-xs text-muted-foreground">
            {format.dateTime(new Date(entry.createdAt), { dateStyle: 'medium' })}
            {entry.expiresAt ? ` · ${tPush('device_expires', { date: format.dateTime(new Date(entry.expiresAt), { dateStyle: 'medium' }) })}` : ''}
          </span>
        )}
        {entry.allowedIps.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1">
            {entry.allowedIps.map((ip) => (
              <span
                key={ip}
                className="text-3xs font-mono bg-background border border-border rounded px-1.5 py-0.5 text-muted-foreground"
              >
                {ip}
              </span>
            ))}
          </div>
        )}
      </div>
      <IconButton
        label={deleteLabel}
        onClick={() => onRemove(entry.id)}
        disabled={isSaving}
        className="text-destructive hover:text-destructive shrink-0"
      >
        <Trash2 />
      </IconButton>
    </div>
  );
}

interface CredentialSectionProps {
  icon: typeof Smartphone;
  i18nNamespace: 'app_passwords' | 'api_keys';
  entries: Array<AppPasswordInfo | ApiKeyInfo>;
  onCreate: (input: AppCredentialInput) => Promise<{ id: string; secret: string }>;
  onRemove: (id: string) => Promise<void>;
}

function CredentialSection({ icon: Icon, i18nNamespace, entries, onCreate, onRemove }: CredentialSectionProps) {
  const t = useTranslations('settings.security');
  const labelFor = useLabelIds();
  const tCommon = useTranslations('common');
  const tWording = useTranslations('uxs_wording');
  const tDialog = useTranslations('confirm_dialog');
  const tk = (key: string) => t(`${i18nNamespace}.${key}`);
  const { isSaving, isLoadingAuth } = useAccountSecurityStore();
  const [showAdd, setShowAdd] = useState(false);
  const [newDescription, setNewDescription] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [allowedIpsRaw, setAllowedIpsRaw] = useState('');
  // Expiry and allowed addresses are rarely needed, so they wait behind "More options".
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const { copied, copy } = useCopyToClipboard();

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDescription.trim()) return;

    try {
      const result = await onCreate({
        description: newDescription.trim(),
        expiresAt: expiresAt ? fromDisplayDate(new Date(`${expiresAt}T23:59:59`)).toISOString() : null,
        allowedIps: parseIpList(allowedIpsRaw),
      });
      setCreatedSecret(result.secret);
      setNewDescription('');
      setExpiresAt('');
      setAllowedIpsRaw('');
      setShowMoreOptions(false);
      setShowAdd(false);
      toast.success(tk('added'));
    } catch (err) {
      toast.error(tk('add_error'), err instanceof Error ? err.message : undefined);
    }
  };

  const ask = useAskForAccount();

  // A credential can't be brought back, so it asks first (R3).
  const handleRemove = async (id: string) => {
    const entry = entries.find((e) => e.id === id);
    const ok = await ask.confirm({
      at: id,
      title: tk('delete_title'),
      message: `${t(`${i18nNamespace}.delete_message`, { name: entry?.description || id })} ${tDialog('cannot_undo')}`,
      confirmText: tCommon('delete'),
      variant: 'destructive',
    });
    if (!ok) return;
    try {
      await onRemove(id);
      toast.success(tk('removed'));
    } catch (err) {
      toast.error(tk('remove_error'), err instanceof Error ? err.message : undefined);
    }
  };

  const handleCopySecret = () => {
    if (createdSecret) void copy(createdSecret);
  };

  if (isLoadingAuth) {
    return <SectionLoading icon={Icon} title={tk('title')} />;
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <SectionTitle icon={Icon} title={tk('title')}>
          {i18nNamespace === 'app_passwords' && <TermInfo id="app_password" />}
        </SectionTitle>
        <Button variant="outline" size="sm" onClick={() => setShowAdd(!showAdd)}>
          <Plus className="w-3 h-3 me-1" />
          {tk('new')}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{tk('description')}</p>

      {createdSecret && (
        <div className="p-3 bg-muted rounded-md space-y-2">
          <p className="text-xs text-muted-foreground">{tk('copy_now_warning')}</p>
          <div className="flex items-center gap-2">
            <code className="text-xs bg-background px-2 py-1 rounded border border-border flex-1 font-mono break-all">
              {createdSecret}
            </code>
            <Button variant="outline" size="sm" onClick={handleCopySecret}>
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            </Button>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setCreatedSecret(null)}>
            {t('app_passwords.done')}
          </Button>
        </div>
      )}

      {showAdd && (
        <form onSubmit={handleAdd} className="p-3 bg-muted rounded-md space-y-2">
          <div>
            <label htmlFor={labelFor("field6")} className="text-xs text-muted-foreground mb-1 block">{tk('name_label')}</label>
            <Input
              id={labelFor("field6")}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder={tk('name_placeholder')}
              required
            />
          </div>
          <button
            type="button"
            aria-expanded={showMoreOptions}
            onClick={() => setShowMoreOptions((open) => !open)}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ChevronDown className={cn('size-3.5 transition-transform', showMoreOptions && 'rotate-180')} aria-hidden="true" />
            {tWording('more_options')}
          </button>
          {showMoreOptions && (<>
          <div>
            <label htmlFor={labelFor("expires_label")} className="text-xs text-muted-foreground mb-1 block">{t('app_passwords.expires_label')}</label>
            <DateField id={labelFor("expires_label")} value={expiresAt} onChange={setExpiresAt} />
          </div>
          <div>
            <label htmlFor={labelFor("allowed_ips_label")} className="text-xs text-muted-foreground mb-1 block">{t('app_passwords.allowed_ips_label')}</label>
            <textarea
              id={labelFor("allowed_ips_label")}
              value={allowedIpsRaw}
              onChange={(e) => setAllowedIpsRaw(e.target.value)}
              placeholder={t('app_passwords.allowed_ips_placeholder')}
              rows={2}
              className="w-full text-xs font-mono px-3 py-2 rounded-md border border-border bg-background focus:outline-hidden"
            />
            <p className="text-3xs text-muted-foreground mt-1">{t('app_passwords.allowed_ips_hint')}</p>
          </div>
          </>)}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={isSaving || !newDescription.trim()}>
              {isSaving ? <Loader2 className="w-4 h-4 me-1 animate-spin" /> : null}
              {t('app_passwords.create')}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setShowAdd(false)}>
              {t('app_passwords.cancel')}
            </Button>
          </div>
        </form>
      )}

      {entries.length > 0 ? (
        <div className="space-y-1">
          {entries.map((entry) => (
            <div key={entry.id}>
              {ask.place(entry.id, <CredentialRow entry={entry} onRemove={handleRemove} isSaving={isSaving} deleteLabel={tCommon('delete')} />)}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground italic">{tk('none')}</p>
      )}
      {ask.fallback}
    </div>
  );
}

function AppPasswordsSection() {
  const { appPasswords, createAppPassword, removeAppPassword } = useAccountSecurityStore();
  return (
    <CredentialSection
      icon={Smartphone}
      i18nNamespace="app_passwords"
      entries={appPasswords}
      onCreate={createAppPassword}
      onRemove={removeAppPassword}
    />
  );
}

function ApiKeysSection() {
  const { apiKeys, createApiKey, removeApiKey } = useAccountSecurityStore();
  return (
    <CredentialSection
      icon={KeyRound}
      i18nNamespace="api_keys"
      entries={apiKeys}
      onCreate={createApiKey}
      onRemove={removeApiKey}
    />
  );
}

function PublicKeysSection() {
  const format = useFormatter();
  const t = useTranslations('settings.security');
  const labelFor = useLabelIds();
  const tCommon = useTranslations('common');
  const tk = (key: string) => t(`public_keys.${key}`);
  const {
    publicKeys,
    createPublicKey,
    removePublicKey,
    encryptionConfig,
    updateEncryptionAtRest,
    isSaving,
    isLoadingAuth,
  } = useAccountSecurityStore();

  const [showAdd, setShowAdd] = useState(false);
  const [description, setDescription] = useState('');
  const [publicKey, setPublicKey] = useState('');

  // Encryption config dialog state
  const [selectedKeyForEncryption, setSelectedKeyForEncryption] = useState<string | null>(null);
  const [encryptOnAppend, setEncryptOnAppend] = useState(false);
  const [allowSpamTraining, setAllowSpamTraining] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || !publicKey.trim()) return;

    try {
      await createPublicKey({
        description: description.trim(),
        key: publicKey.trim(),
      });
      setDescription('');
      setPublicKey('');
      setShowAdd(false);
      toast.success(tk('added'));
    } catch (err) {
      toast.error(tk('add_error'), err instanceof Error ? err.message : undefined);
    }
  };

  const ask = useAskForAccount();

  const handleRemove = async (id: string) => {
    const key = publicKeys.find((k) => k.id === id);
    const ok = await ask.confirm({
      at: id,
      title: tk('delete_title'),
      message: t('public_keys.delete_message', { name: key?.description || id }),
      confirmText: tCommon('delete'),
      variant: 'destructive',
    });
    if (!ok) return;
    try {
      await removePublicKey(id);
      toast.success(tk('removed'));
    } catch (err) {
      toast.error(tk('remove_error'), err instanceof Error ? err.message : undefined);
    }
  };

  const handleToggleEncryption = async (keyId: string) => {
    const isCurrentlyActiveKey =
      encryptionConfig.type !== 'Disabled' && encryptionConfig.publicKeyId === keyId;

    if (isCurrentlyActiveKey) {
      // Turning it off changes how new mail is stored, so it asks first. It can be turned on again.
      const ok = await ask.confirm({
        at: keyId,
        title: t('encryption.disable_title'),
        message: t('encryption.disable_message'),
        confirmText: t('encryption.disable_button'),
      });
      if (!ok) return;
      try {
        await updateEncryptionAtRest({ type: 'Disabled' });
        toast.success(t('encryption.disabled_success'));
      } catch (err) {
        toast.error(t('encryption.error'), err instanceof Error ? err.message : undefined);
      }
    } else {
      // Open the encryption options for this key
      setSelectedKeyForEncryption(keyId);
      setEncryptOnAppend(false);
      setAllowSpamTraining(false);
    }
  };

  const handleEnableEncryptionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedKeyForEncryption) return;

    try {
      await updateEncryptionAtRest({
        type: 'Enabled',
        publicKeyId: selectedKeyForEncryption,
        encryptOnAppend,
        allowSpamTraining,
      });
      setSelectedKeyForEncryption(null);
      toast.success(t('encryption.enabled_success'));
    } catch (err) {
      toast.error(t('encryption.error'), err instanceof Error ? err.message : undefined);
    }
  };

  if (isLoadingAuth) {
    return <SectionLoading icon={Lock} title={t('encryption.section_title')} />;
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <SectionTitle icon={Lock} title={t('encryption.section_title')}>
          <TermInfo id="encryption_at_rest" />
        </SectionTitle>
        <Button variant="outline" size="sm" onClick={() => setShowAdd(!showAdd)}>
          <Plus className="w-3 h-3 me-1" />
          {tk('add')}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{t('encryption.description')}</p>

      {showAdd && (
        <form onSubmit={handleAdd} className="p-3 bg-muted rounded-md space-y-2">
          <div>
            <label htmlFor={labelFor("field9")} className="text-xs text-muted-foreground mb-1 block">{tk('name_label')}</label>
            <Input
              id={labelFor("field9")}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={tk('name_placeholder')}
              required
            />
          </div>
          <div>
            <div className="mb-1 flex items-center gap-1">
              <label htmlFor={labelFor("field10")} className="text-xs text-muted-foreground block">{tk('key_label')}</label>
              <TermInfo id="public_key" />
            </div>
            <textarea
              id={labelFor("field10")}
              value={publicKey}
              onChange={(e) => setPublicKey(e.target.value)}
              placeholder={tk('key_placeholder')}
              rows={3}
              required
              className="w-full text-xs font-mono px-3 py-2 rounded-md border border-border bg-background focus:outline-hidden"
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={isSaving || !description.trim() || !publicKey.trim()}>
              {isSaving ? <Loader2 className="w-4 h-4 me-1 animate-spin" /> : null}
              {tk('add_submit')}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setShowAdd(false)}>
              {t('app_passwords.cancel')}
            </Button>
          </div>
        </form>
      )}

      {selectedKeyForEncryption && (
        <form onSubmit={handleEnableEncryptionSubmit} className="p-3 bg-muted border border-border rounded-md space-y-3">
          <h5 className="text-xs font-semibold text-foreground">{t('encryption.configure_title')}</h5>
          
          <div className="space-y-2">
            <label className="flex items-center gap-2 cursor-pointer text-xs text-foreground">
              <input
                type="checkbox"
                checked={encryptOnAppend}
                onChange={(e) => setEncryptOnAppend(e.target.checked)}
                className="rounded border-border text-primary"
              />
              {t('encryption.encrypt_on_append')}
            </label>

            <label className="flex items-center gap-2 cursor-pointer text-xs text-foreground">
              <input
                type="checkbox"
                checked={allowSpamTraining}
                onChange={(e) => setAllowSpamTraining(e.target.checked)}
                className="rounded border-border text-primary"
              />
              {t('encryption.allow_spam_training')}
            </label>
          </div>

          <div className="flex gap-2 pt-1">
            <Button type="submit" size="sm" disabled={isSaving}>
              {isSaving ? <Loader2 className="w-4 h-4 me-1 animate-spin" /> : null}
              {t('encryption.enable_button')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setSelectedKeyForEncryption(null)}
            >
              {t('app_passwords.cancel')}
            </Button>
          </div>
        </form>
      )}

      {publicKeys.length > 0 ? (
        <div className="space-y-1">
          {publicKeys.map((key) => {
            const isEncryptedWithThisKey =
              encryptionConfig.type !== 'Disabled' && encryptionConfig.publicKeyId === key.id;

            return (
              <div key={key.id}>{ask.place(key.id, (
              <div className="flex items-start justify-between py-2 px-3 bg-muted/50 rounded-md gap-2">
                <div className="flex flex-col min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-foreground truncate">{key.description || key.id}</span>
                    {isEncryptedWithThisKey && (
                      <span className="text-3xs bg-green-500/10 text-green-600 dark:text-green-400 font-medium px-1.5 py-0.5 rounded border border-green-500/20">
                        {t('encryption.in_use')}
                      </span>
                    )}
                  </div>
                  {key.createdAt && (
                    <span className="text-xs text-muted-foreground">
                      {format.dateTime(new Date(key.createdAt), { dateStyle: 'medium' })}
                    </span>
                  )}
                  <code className="text-3xs font-mono bg-background border border-border rounded px-1.5 py-0.5 text-muted-foreground truncate mt-1">
                    {key.key}
                  </code>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <IconButton
                    label={isEncryptedWithThisKey ? t('encryption.disable_tooltip') : t('encryption.enable_tooltip')}
                    onClick={() => handleToggleEncryption(key.id)}
                    disabled={isSaving}
                    className={cn(
                      isEncryptedWithThisKey
                        ? 'text-green-600 hover:text-green-700 dark:text-green-400'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {isEncryptedWithThisKey ? <Lock /> : <Unlock />}
                  </IconButton>

                  <IconButton
                    label={tCommon('delete')}
                    onClick={() => handleRemove(key.id)}
                    disabled={isSaving || isEncryptedWithThisKey}
                    className="text-destructive hover:text-destructive"
                  >
                    <Trash2 />
                  </IconButton>
                </div>
              </div>
              ))}</div>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground italic">{tk('none')}</p>
      )}
      {ask.fallback}
    </div>
  );
}

/**
 * kitomail (Style Guide, App passwords, phone): the names in a card, a tap asks to delete
 * (action sheet); "+ New app password" opens a form sheet with the name only (no expiry,
 * no allowed addresses); the new password shows once on a sheet whose check mark means Done.
 */
function KitoPhoneAppPasswords() {
  const t = useTranslations('settings.security');
  const tCommon = useTranslations('common');
  const { appPasswords, createAppPassword, removeAppPassword, isSaving, isLoadingAuth } = useAccountSecurityStore();
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [created, setCreated] = useState<{ name: string; secret: string } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const { dialogProps: confirmProps, confirm } = useConfirmDialog();

  const closeForm = () => { setFormOpen(false); setName(''); };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const description = name.trim();
    if (!description) return;
    try {
      const result = await createAppPassword({ description, expiresAt: null, allowedIps: [] });
      closeForm();
      setCreated({ name: description, secret: result.secret });
    } catch (err) {
      toast.error(t('app_passwords.add_error'), err instanceof Error ? err.message : undefined);
    }
  };
  const remove = async (entry: AppPasswordInfo) => {
    const ok = await confirm({
      title: t('app_passwords.delete_title'),
      message: t('app_passwords.delete_message', { name: entry.description || entry.id }),
      confirmText: tCommon('delete'),
      variant: 'destructive',
    });
    if (!ok) return;
    try {
      await removeAppPassword(entry.id);
      toast.success(t('app_passwords.removed'));
    } catch (err) {
      toast.error(t('app_passwords.remove_error'), err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <>
      <KitoHint>{t('app_passwords.description')}</KitoHint>
      {isLoadingAuth ? (
        <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
      ) : (
        <KitoCard testId="kito-app-passwords-list">
          {appPasswords.length > 0 ? appPasswords.map((entry) => (
            <KitoRowButton key={entry.id} label={entry.description || entry.id} chevron={false} onClick={() => { void remove(entry); }} testId={`kito-app-password-${entry.id}`} />
          )) : (
            <div data-kito-row="" data-kito-row-static="" data-kito-row-muted="">
              <span data-kito-row-label="">{t('app_passwords.none')}</span>
            </div>
          )}
        </KitoCard>
      )}
      <KitoCard>
        <KitoRowButton icon={<Plus />} label={t('app_passwords.new')} tone="action" onClick={() => setFormOpen(true)} testId="kito-app-password-new" />
      </KitoCard>

      <Dialog
        isOpen={formOpen}
        onClose={closeForm}
        title={t('app_passwords.new')}
        sheetSave={{ onSave: () => formRef.current?.requestSubmit(), disabled: isSaving || !name.trim(), label: t('app_passwords.create') }}
      >
        <div data-kito-page="">
          <form ref={formRef} onSubmit={(e) => { void submit(e); }}>
            <KitoCard>
              <div data-kito-row="" data-kito-row-static="">
                <input data-kito-input="" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('app_passwords.name_placeholder')} aria-label={t('app_passwords.name_label')} data-testid="kito-app-password-name" />
              </div>
            </KitoCard>
          </form>
        </div>
      </Dialog>

      <Dialog
        isOpen={!!created}
        onClose={() => setCreated(null)}
        title={t('app_passwords.added')}
        description={t('app_passwords.copy_now_warning')}
        preventOutsideClose
        sheetSave={{ onSave: () => setCreated(null), label: t('app_passwords.done'), noCancel: true }}
      >
        <div data-kito-page="">
          {created && (
            <KitoCard>
              <KitoCopyRow label={created.name} value={created.secret} copyLabel={t('email_client.copy')} mono testId="kito-app-password-secret" />
            </KitoCard>
          )}
        </div>
      </Dialog>
      <ConfirmDialog {...confirmProps} />
    </>
  );
}

/**
 * kitomail (Style Guide, Einstellungen › Password & sign-in, phone): the page in cards
 * with rows; what takes room opens as a sub-page (back, title, X) or a form sheet.
 */
type KitoSecurityPage = 'password' | 'totp' | 'apps' | 'app_passwords' | 'masked';

function KitoPhoneSecurity({ withoutPassword }: { withoutPassword: boolean }) {
  const t = useTranslations('settings.security');
  const tMasked = useTranslations('settings.security.masked_addresses');
  const tShell = useTranslations('shell');
  const { otpEnabled, appPasswords } = useAccountSecurityStore();
  const [page, setPage] = useState<KitoSecurityPage | null>(null);
  const [canChangePassword, setCanChangePassword] = useState(false);
  const back = () => setPage(null);
  const closeAll = () => { setPage(null); window.dispatchEvent(new CustomEvent(KITO_CLOSE_SETTINGS_SHEET)); };
  const subPage = (id: KitoSecurityPage, title: string, body: React.ReactNode) => (
    <Dialog
      isOpen={page === id}
      onClose={back}
      title={title}
      sheetBack={{ onBack: back, label: tShell('back'), onCloseAll: closeAll }}
    >
      <div data-kito-page="">{body}</div>
    </Dialog>
  );

  return (
    <div data-kito-sec="">
      {!withoutPassword && (
        <>
          <KitoGroupLabel>{t('title')}</KitoGroupLabel>
          <KitoCard>
            <KitoRowButton icon={<Key />} label={t('password.title')} searchLabel={t('password.title')} onClick={() => setPage('password')} testId="kito-sec-password" />
            <KitoRowButton icon={<Shield />} label={t('totp.label')} value={otpEnabled ? t('totp.active') : t('totp.inactive')} searchLabel={t('totp.label')} onClick={() => setPage('totp')} testId="kito-sec-totp" />
          </KitoCard>
        </>
      )}

      <KitoGroupLabel>{withoutPassword ? t('title') : t('sections.devices')}</KitoGroupLabel>
      <KitoCard>
        <KitoRowButton icon={<Monitor />} label={t('email_client.kito_title')} searchLabel={t('email_client.title')} onClick={() => setPage('apps')} testId="kito-sec-apps" />
        <KitoRowButton icon={<Smartphone />} label={t('app_passwords.title')} value={appPasswords.length} searchLabel={t('app_passwords.title')} onClick={() => setPage('app_passwords')} testId="kito-sec-app-passwords" />
      </KitoCard>

      {/* kitomail: no group label here, the row already says Masked addresses. */}
      <KitoCard>
        <KitoRowButton icon={<Mask />} label={tMasked('title')} searchLabel={tMasked('title')} onClick={() => setPage('masked')} testId="kito-sec-masked" />
      </KitoCard>

      {/* Change password: a form sheet, X cancels, the check mark changes it. */}
      <Dialog
        isOpen={page === 'password'}
        onClose={back}
        title={t('password.title')}
        sheetSave={{
          onSave: () => (document.getElementById('kito-password-form') as HTMLFormElement | null)?.requestSubmit(),
          disabled: !canChangePassword,
          label: t('password.submit'),
        }}
      >
        <div data-kito-page="">
          <PasswordChangeSection formId="kito-password-form" onCanSubmitChange={setCanChangePassword} onDone={back} />
        </div>
      </Dialog>
      {subPage('totp', t('totp.label'), <TotpSection />)}
      {subPage('apps', t('email_client.kito_title'), <MailAppsSetup />)}
      {subPage('app_passwords', t('app_passwords.title'), <KitoPhoneAppPasswords />)}
      {subPage('masked', tMasked('title'), <MaskedAddressesSection phone={{ backLabel: tShell('back'), onCloseAll: closeAll }} />)}
    </div>
  );
}

export function AccountSecuritySettings() {
  const t = useTranslations('settings.security');
  const kitoPhone = useKitoPhone();
  const { isStalwart, isProbing, probe, fetchAll, fetchAuthInfo, fetchPublicKeys, fetchCryptoInfo } = useAccountSecurityStore();
  const { isAuthenticated, authMode, client } = useAuthStore();
  const activeAccount = useAccountStore((s) => s.getActiveAccount());
  // Identity-provider and access-token sign-ins hold no password to change
  // here, and mail apps need an app password instead.
  const withoutPassword = !isPasswordSession(authMode, activeAccount);
  const { stalwartFeaturesEnabled, stalwartJmapPassthroughEnabled } = useConfig();
  const canTurnTwoStepOff = authMode === 'oauth' && !withoutPassword && !IS_LITE
    && stalwartFeaturesEnabled !== false && stalwartJmapPassthroughEnabled !== false;

  // Wait for `client` before probing. On reload the persisted `isAuthenticated`
  // flips true before the async OAuth reconnect sets `client`; probing in that
  // window reads a null client, decides the server isn't Stalwart, and caches
  // that wrong verdict. Gating on `client` (which is set only after connect()
  // populates the session capabilities) makes the probe run with real data.
  useEffect(() => {
    if (isAuthenticated && client && isStalwart === null) {
      probe().then((detected) => {
        if (detected) {
          if (withoutPassword) {
            fetchAuthInfo();
            fetchPublicKeys();
            fetchCryptoInfo();
          } else {
            fetchAll();
          }
        }
      });
    }
  }, [isAuthenticated, client, isStalwart, probe, fetchAll, fetchAuthInfo, withoutPassword, fetchPublicKeys, fetchCryptoInfo]);

  // Until the probe has a verdict, show the spinner instead of guessing a
  // layout: switching layouts remounts every section below, which threw away
  // a pairing QR that was already on screen.
  if (isProbing || (isStalwart === null && isAuthenticated)) {
    return (
      <SettingsSection title={t('title')} description={t('description')}>
        <div className="flex items-center gap-2 py-4">
          <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
          <span className="text-sm text-muted-foreground">{t('detecting')}</span>
        </div>
      </SettingsSection>
    );
  }

  if (isStalwart === false) {
    // Even when Stalwart account-management isn't exposed (common for OAuth
    // sessions, whose tokens may lack the management capability), linking
    // the mobile app still works for every sign-in method: it runs through
    // this webmail's own /api/auth/pair routes, not `urn:stalwart:jmap`. So
    // show the linker above the "not available" note (except in Lite, which
    // has no server routes).
    // Use t.raw (not t) because the message is hand-injected HTML; passing it
    // through t() makes next-intl try to parse the <a> tag and throw
    // INVALID_TAG.
    return (
      <SettingsSection id="devices" title={t('title')} description={t('description')}>
        {!IS_LITE ? (
          <div className="space-y-6">
            {!IS_DESKTOP_BUILD && KITOMAIL_FEATURES.linkMobileApp && (
              <>
                <LinkDeviceSection />
                <div className="border-t border-border" />
              </>
            )}
            {canTurnTwoStepOff && <TotpSection turnOffOnly />}
            <div className="text-sm text-muted-foreground" dangerouslySetInnerHTML={{ __html: sanitizeI18nHtml(t.raw('not_available')) }} />
          </div>
        ) : (
          <div className="text-sm text-muted-foreground py-4" dangerouslySetInnerHTML={{ __html: sanitizeI18nHtml(t.raw('not_available')) }} />
        )}
      </SettingsSection>
    );
  }

  if (kitoPhone) return <KitoPhoneSecurity withoutPassword={withoutPassword} />;

  return (
    <div className="space-y-8">
      {/* Sign-in: password and two-factor. Identity-provider and token
          sessions have neither here, so the page opens with the apps and
          devices section. */}
      {!withoutPassword && (
        <SettingsSection id="signin" title={t('title')} description={t('description')}>
          <div className="space-y-6">
            <PasswordChangeSection />
            <div className="border-t border-border" />
            <div>
              {/* Named like its row, "Two-step sign-in", not "Two-factor authentication" (settings-p2-18). */}
              <SectionTitle icon={Shield} title={t('totp.label')} className="mb-3">
                <TermInfo id="two_factor" />
              </SectionTitle>
              <TotpSection />
            </div>
          </div>
        </SettingsSection>
      )}

      {/* Other apps and devices: the phone app first, since it is the most
          asked for, then a mail client, then the credentials those need. */}
      <SettingsSection
        id="devices"
        title={withoutPassword ? t('title') : t('sections.devices')}
        description={withoutPassword ? t('description') : t('sections.devices_description')}
      >
        <div className="space-y-6">
          {/* kitomail: no "Link mobile app" (KITOMAIL_FEATURES.linkMobileApp). */}
          {!IS_LITE && !IS_DESKTOP_BUILD && KITOMAIL_FEATURES.linkMobileApp && (
            <>
              <LinkDeviceSection />
              <div className="border-t border-border" />
            </>
          )}
          <MailAppsSetup />
          <div className="border-t border-border" />
          <AppPasswordsSection />
          {/* kitomail: no API keys for customers (KITOMAIL_FEATURES.apiKeys). */}
          {KITOMAIL_FEATURES.apiKeys && (
          <AdvancedOnly>
            <div className="border-t border-border" />
            <ApiKeysSection />
          </AdvancedOnly>
          )}
        </div>
      </SettingsSection>

      <MaskedAddressesSection />

      {/* kitomail: no encryption at rest (KITOMAIL_FEATURES.encryptionAtRest). */}
      {KITOMAIL_FEATURES.encryptionAtRest && (
      <SettingsSection id="encryption" title={t('sections.encryption')} advanced>
        <PublicKeysSection />
      </SettingsSection>
      )}
    </div>
  );
}
