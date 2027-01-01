"use client";

import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { MoreVertical, Terminal, Bell } from "@/components/icons";
import { IconButton } from "@/components/ui/icon-button";
import { ContextMenu, ContextMenuItem, ContextMenuSeparator } from "@/components/ui/context-menu";
import { AccountSwitcher } from "@/components/layout/account-switcher";
import { PluginMenuSection } from "@/components/plugins/plugin-actions";
import { AppSidePanelPhoneButton } from "@/components/plugins/app-side-panel";
import { PluginPhoneMenuEntries } from "@/components/plugins/plugin-phone-view-host";
import { useContextMenu } from "@/hooks/use-context-menu";
import { KITO_DESIGN_MIZU, useKitoDesign } from "@/hooks/use-kito-design";
import { useKitoNavMenuPlace, useKitoNavMenuWait } from "@/hooks/use-kito-nav-menu";
import { useKitoPhone } from "@/hooks/use-kito-phone";
import { useIsDesktop, useIsMobile } from "@/hooks/use-media-query";
import { openCommandPalette } from "@/lib/app-commands";
import { KITOMAIL_FEATURES } from "@/lib/kitomail-features";
import { cn } from "@/lib/cn";
import {
  NotificationSheet,
  formatBadgeCount,
  useUnreadNotificationCount,
} from "@/components/notifications/notification-center";

/** Plugin buttons in the top bar are not about any one item. */
const TOP_BAR_CONTEXT: Record<string, unknown> = {};

export interface PhoneHeaderMenuProps {
  /**
   * The app's own entries, listed above the shell's. They get the function
   * that closes the menu, to call when one is picked.
   */
  menuItems?: (close: () => void) => ReactNode;
}

/**
 * The phone header's overflow menu: the app's own entries if it has any, the
 * notifications (the desktop bell), the command palette (no Ctrl+K on a
 * phone) and what the desktop top bar shows as buttons (plugin
 * top-bar-actions) and has no room for here.
 *
 * kitomail (Mizu, r7d, 22.12.2026): on a phone the button stands at the end of the floating
 * navigation, with the same menu. No red dot there: red in the navigation means unread mail
 * only; the number beside "Notifications" in the menu stays. r9f: nor does the
 * button stand in the header until the navigation is there.
 */
export function PhoneHeaderMenu({ menuItems }: PhoneHeaderMenuProps) {
  const t = useTranslations("top_bar");
  const tPalette = useTranslations("command_palette");
  const tNotifications = useTranslations("notification_center");
  const unread = useUnreadNotificationCount();
  const [showNotifications, setShowNotifications] = useState(false);
  const menu = useContextMenu<null>();
  const open = menu.contextMenu.isOpen;
  const close = menu.closeContextMenu;

  const appItems = menuItems?.(close);
  const place = useKitoNavMenuPlace();
  const phone = useKitoPhone();
  const mizuPhone = useKitoDesign() === KITO_DESIGN_MIZU && phone;
  const waiting = useKitoNavMenuWait(mizuPhone, place);

  const button = (
    <div className={place || waiting ? "contents" : "relative"}>
      {!waiting && <IconButton
        size="icon-lg"
        onClick={(e) => (open ? close() : menu.openContextMenuFrom(e.currentTarget, null, "end"))}
        className={cn(open && "bg-accent")}
        label={unread > 0 ? `${t("more")} (${tNotifications("unread_count", { count: unread })})` : t("more")}
        title=""
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <MoreVertical />
        {unread > 0 && !place && !mizuPhone && (
          <span className="absolute top-2 end-2 w-2 h-2 rounded-full bg-red-500 ring-2 ring-background" aria-hidden="true" />
        )}
      </IconButton>}
      <ContextMenu ref={menu.menuRef} isOpen={open} position={menu.contextMenu.position} onClose={close} label={t("more")}>
          {appItems && (
            <>
              {appItems}
              <ContextMenuSeparator />
            </>
          )}
          <ContextMenuItem
            icon={Bell}
            label={tNotifications("title")}
            badge={unread > 0 ? formatBadgeCount(unread) : undefined}
            onClick={() => { close(); setShowNotifications(true); }}
          />
          {/* kitomail (10.12.2026): no command palette. */}
          {KITOMAIL_FEATURES.commandPalette && (
            <ContextMenuItem
              icon={Terminal}
              label={tPalette("title")}
              onClick={() => { close(); openCommandPalette(); }}
            />
          )}
          <PluginMenuSection surface="top-bar-actions" context={TOP_BAR_CONTEXT} onRan={close} />
          {/* Plugins' side panels and rail frames, which have no place of their own on a phone. */}
          <PluginPhoneMenuEntries onRan={close} />
      </ContextMenu>
      {showNotifications && <NotificationSheet onClose={() => setShowNotifications(false)} />}
    </div>
  );
  return place ? createPortal(button, place) : button;
}

export interface PhoneHeaderActionsProps extends PhoneHeaderMenuProps {
  /**
   * Below which width the app shows the phone shell (bottom tab bar, no
   * rail): "md" for apps that keep the rail on a tablet, "lg" for those that
   * use the phone shell up to the desktop. Above it nothing is drawn, as the
   * rail or the Mountain View top bar holds these controls there.
   */
  below?: "md" | "lg";
}

/**
 * The cluster at the end of every app's phone header (answer 12 of the
 * 2026-10-27 usability test): a ⋮ with notifications and the command palette,
 * then the account avatar. Drop it in as the last child of the header row.
 */
export function PhoneHeaderActions({
  below = "lg",
  menuItems,
}: PhoneHeaderActionsProps) {
  const isMobile = useIsMobile();
  const isDesktop = useIsDesktop();
  const shown = below === "md" ? isMobile : !isDesktop;
  if (!shown) return null;

  return (
    <div data-phone-header-actions="" className="flex items-center gap-1 flex-shrink-0 ms-auto">
      {/* A plugin's side panel of this view, which opens as a dialog on a phone. */}
      <AppSidePanelPhoneButton />
      <PhoneHeaderMenu menuItems={menuItems} />
      {/* Which account you are in is otherwise only visible in Settings.
          Last, so it sits on the far edge, mirrored under RTL by the flex row. */}
      <AccountSwitcher variant="header" />
    </div>
  );
}

export interface PhoneAppHeaderProps extends PhoneHeaderActionsProps {
  title: string;
}

/** A whole phone header for a screen that has none of its own: title, then the shared cluster. */
export function PhoneAppHeader({ title, ...actions }: PhoneAppHeaderProps) {
  const isMobile = useIsMobile();
  const isDesktop = useIsDesktop();
  const shown = (actions.below ?? "lg") === "md" ? isMobile : !isDesktop;
  if (!shown) return null;
  return (
    <header className="flex items-center gap-2 h-14 shrink-0 border-b border-border bg-background px-4">
      <h1 className="font-semibold text-lg truncate min-w-0" title={title}>{title}</h1>
      <PhoneHeaderActions {...actions} />
    </header>
  );
}
