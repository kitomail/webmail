'use client';

import { useState, useRef, useEffect, type ReactNode } from 'react';
import { Loader2, CheckCircle, AlertCircle, MailFast } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { isValidUnsubscribeUrl, parseUnsubscribeMailto } from '@/lib/validation';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useIsDesktop } from '@/hooks/use-media-query';
import { openExternalLink } from '@/lib/plugin-hook-result';

interface UnsubscribeBannerProps {
  listUnsubscribe: {
    http?: string;
    mailto?: string;
    preferred?: 'http' | 'mailto';
  };
  senderEmail: string;
  // Sends the unsubscribe message through the app's own account. This is a
  // webmail client - handing a mailto: URL to the OS mail handler goes
  // nowhere for most users.
  onSendMailtoUnsubscribe: (fields: { to: string[]; subject?: string; body?: string }) => Promise<void>;
  onDismiss: () => void;
  /**
   * kitomail: 'card' draws it as a notice of its own among the reader's
   * notices (icon, "Newsletter", an Unsubscribe button) instead of the link
   * on the sender's line.
   */
  variant?: 'inline' | 'card';
}

export function UnsubscribeBanner({
  listUnsubscribe,
  senderEmail: _senderEmail,
  onSendMailtoUnsubscribe,
  onDismiss,
  variant = 'inline',
}: UnsubscribeBannerProps) {
  const t = useTranslations();
  const [showConfirm, setShowConfirm] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const isDesktop = useIsDesktop();

  const unsubMethod = listUnsubscribe.preferred;
  const unsubUrl = unsubMethod === 'http'
    ? listUnsubscribe.http
    : listUnsubscribe.mailto;
  // The sender wrote this URL: the confirmation shows exactly what will be
  // sent, and where, before the user's account sends it.
  const mailtoFields = unsubMethod === 'mailto' && unsubUrl ? parseUnsubscribeMailto(unsubUrl) : null;
  const mailtoDetails = mailtoFields ? (
    <div className="mt-2 space-y-0.5 text-xs text-muted-foreground break-all">
      <div className="font-medium text-foreground">{mailtoFields.to[0]}</div>
      {mailtoFields.subject && <div>{mailtoFields.subject}</div>}
      {mailtoFields.body && <div className="whitespace-pre-line line-clamp-4">{mailtoFields.body}</div>}
    </div>
  ) : null;

  useEffect(() => {
    if (!showConfirm) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setShowConfirm(false);
      }
    };
    // Use setTimeout to avoid the opening click triggering immediate close
    const timer = setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside);
    }, 0);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showConfirm]);

  if (!unsubUrl || !unsubMethod || (unsubMethod === 'mailto' && !mailtoFields)) {
    return null;
  }

  const handleUnsubscribe = async () => {
    if (!isValidUnsubscribeUrl(unsubUrl)) {
      setError(true);
      setProcessing(false);
      setShowConfirm(false);
      return;
    }

    setProcessing(true);

    try {
      if (unsubMethod === 'http') {
        // Through the plugins' link check like any other link in the mail;
        // a check that stops it leaves the banner as it was.
        if (!(await openExternalLink({ href: unsubUrl, target: '_blank' }))) {
          setProcessing(false);
          setShowConfirm(false);
          return;
        }
        setSuccess(true);
        setProcessing(false);
        setShowConfirm(false);
        setTimeout(onDismiss, 3000);
      } else {
        // Send the unsubscribe message ourselves and only report success
        // once the server accepted it. The previous hidden-link click handed
        // the mailto: to the OS mail handler and claimed success even though
        // nothing was ever sent.
        if (!mailtoFields) {
          setError(true);
          setProcessing(false);
          setShowConfirm(false);
          return;
        }
        await onSendMailtoUnsubscribe(mailtoFields);

        setSuccess(true);
        setProcessing(false);
        setShowConfirm(false);
        setTimeout(onDismiss, 3000);
      }
    } catch (err) {
      console.error('Unsubscribe error:', err);
      setError(true);
      setProcessing(false);
      setShowConfirm(false);
    }
  };

  const card = variant === 'card';
  // The card: the same parts as the other reader notices (icon, text, buttons).
  const cardShell = (icon: ReactNode, text: ReactNode, actions?: ReactNode) => (
    <div className="flex items-center gap-3" data-testid="unsubscribe-card">
      <div className="w-10 h-10 rounded-full bg-primary/15 text-primary flex items-center justify-center flex-shrink-0 shadow-sm">
        {icon}
      </div>
      <div className="flex-1 min-w-0 text-sm text-foreground break-words">{text}</div>
      {actions && <div className="flex flex-wrap items-center gap-1.5">{actions}</div>}
    </div>
  );

  if (success && card) {
    return cardShell(
      <CheckCircle className="w-5 h-5" />,
      t(unsubMethod === 'http'
        ? 'email_viewer.unsubscribe_banner.success_http'
        : 'email_viewer.unsubscribe_banner.success_mailto'),
    );
  }

  if (error && card) {
    return cardShell(
      <AlertCircle className="w-5 h-5" />,
      t('email_viewer.unsubscribe_banner.error'),
      <button
        onClick={onDismiss}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground px-3 py-1.5 rounded-md border border-border hover:bg-muted transition-colors min-h-[36px]"
      >
        {t('email_viewer.unsubscribe_banner.dismiss')}
      </button>,
    );
  }

  if (success) {
    return (
      <span className="inline-flex items-center gap-1 ms-1">
        <CheckCircle className="w-3 h-3 text-green-600 dark:text-green-400" />
        <span className="text-xs text-green-600 dark:text-green-400">
          {t(unsubMethod === 'http'
            ? 'email_viewer.unsubscribe_banner.success_http'
            : 'email_viewer.unsubscribe_banner.success_mailto'
          )}
        </span>
      </span>
    );
  }

  if (error) {
    return (
      <span className="inline-flex items-center gap-1 ms-1">
        <AlertCircle className="w-3 h-3 text-red-500 dark:text-red-400" />
        <button
          onClick={onDismiss}
          className="text-xs text-red-500 dark:text-red-400 hover:underline bg-transparent p-0 min-h-0"
        >
          {t('email_viewer.unsubscribe_banner.error')}
        </button>
      </span>
    );
  }

  const trigger = card ? (
    <button
      onClick={() => setShowConfirm(true)}
      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground px-3 py-1.5 rounded-md border border-border hover:bg-muted transition-colors min-h-[36px]"
    >
      {t('email_viewer.unsubscribe_banner.button')}
    </button>
  ) : (
    <>
      <span className="text-muted-foreground/40 mx-1">·</span>
      <button
        onClick={() => setShowConfirm(true)}
        className="text-xs text-blue-600 dark:text-blue-400 hover:underline bg-transparent p-0 min-h-0 leading-normal"
      >
        {t('email_viewer.unsubscribe_banner.button')}
      </button>
    </>
  );

  const content = (
    <>
      <span className="relative inline-flex items-center">
        {trigger}
        {/* Desktop popover */}
        {showConfirm && isDesktop && (
          <div
            ref={popoverRef}
            className={card ? "absolute top-full end-0 mt-1 z-50 bg-background border border-border rounded-lg shadow-lg p-3 min-w-[220px]" : "absolute top-full start-0 mt-1 z-50 bg-background border border-border rounded-lg shadow-lg p-3 min-w-[220px]"}
          >
            <p className="text-sm text-foreground mb-2">
              {t('email_viewer.unsubscribe_banner.confirm_title')}
            </p>
            {mailtoDetails && <div className="mb-2 max-w-[320px]">{mailtoDetails}</div>}
            <div className="flex items-center gap-2">
              <button
                onClick={handleUnsubscribe}
                disabled={processing}
                className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {processing && <Loader2 className="w-3 h-3 animate-spin" />}
                {t('email_viewer.unsubscribe_banner.confirm_button')}
              </button>
              <button
                onClick={() => setShowConfirm(false)}
                className="text-xs px-3 py-1.5 rounded-md text-muted-foreground hover:bg-muted transition-colors"
              >
                {t('email_viewer.unsubscribe_banner.cancel')}
              </button>
            </div>
          </div>
        )}
      </span>
      {/* Mobile/tablet: proper confirm dialog */}
      {!isDesktop && (
        <ConfirmDialog
          isOpen={showConfirm}
          onClose={() => setShowConfirm(false)}
          onConfirm={() => {
            setShowConfirm(false);
            handleUnsubscribe();
          }}
          title={t('email_viewer.unsubscribe_banner.confirm_title')}
          message={t(unsubMethod === 'http'
            ? 'email_viewer.unsubscribe_banner.confirm_message_http'
            : 'email_viewer.unsubscribe_banner.confirm_message_mailto'
          )}
          details={mailtoDetails}
          confirmText={t('email_viewer.unsubscribe_banner.confirm_button')}
          cancelText={t('email_viewer.unsubscribe_banner.cancel')}
          // kitomail: unsubscribing is no danger - a calm question with the
          // newsletter sign, and the confirm in the brand colour.
          icon={
            <div data-kito-confirm-icon="" className="flex-shrink-0 w-10 h-10 rounded-xl bg-[#E3DDF3] text-[#534474] dark:bg-[#3B2F57] dark:text-[#E3DDF3] flex items-center justify-center">
              <MailFast className="w-5 h-5" />
            </div>
          }
        />
      )}
    </>
  );

  return card
    ? cardShell(<MailFast className="w-5 h-5" />, t('email_viewer.unsubscribe_banner.label'), content)
    : content;
}
