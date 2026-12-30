"use client";

import type { ReactNode, Ref, UIEvent } from "react";
import { useTranslations } from "next-intl";
import { ChevronRight, LogOut, type AppIcon } from "@/components/icons";
import { AppMain } from "@/components/layout/app-landmarks";
import { KITO_PHONE_TAB_ICONS } from "@/components/settings/kito-phone-tab-icons";
import { cn } from "@/lib/cn";

interface KitoSettingsTab<Id extends string> {
  id: Id;
  label: string;
  icon: AppIcon;
  sub?: boolean;
}

interface KitoSettingsSub {
  label: string;
  advanced?: boolean;
}

/**
 * kitomail (Style Guide, Einstellungen): the list of settings pages on the phone, in cards with
 * their headings; the search is in the head pill above it (settings-app.tsx). A search shows the
 * matching rows under their page. At the end the advanced switch and Sign out.
 */
export function KitoSettingsList<Id extends string, Sub extends KitoSettingsSub>({ groups, subsOf, onOpen, onOpenSub, advancedBadge, extras, onSignOut, mainRef, onScroll }: {
  groups: { group: string; label?: string | null; items: KitoSettingsTab<Id>[] }[];
  subsOf: (tab: Id) => Sub[];
  onOpen: (tab: Id) => void;
  onOpenSub: (tab: Id, sub: Sub) => void;
  /** Beside a found row the page shows only with advanced settings on. */
  advancedBadge: ReactNode;
  extras: ReactNode;
  onSignOut: () => void;
  mainRef: Ref<HTMLElement>;
  onScroll: (e: UIEvent<HTMLElement>) => void;
}) {
  const t = useTranslations("settings");
  const tSidebar = useTranslations("sidebar");
  return (
    <AppMain
      ref={mainRef}
      onScroll={onScroll}
      label={t("title")}
      className="relative flex-1 overflow-y-auto"
      data-tour="settings-tabs"
    >
      <div className="py-2" data-kito-settings-groups="">
        {groups.length === 0 && (
          <div className="px-5 py-6 text-sm text-muted-foreground text-center">
            {t("search_no_results")}
          </div>
        )}
        {groups.map((group, groupIndex) => (
          <div key={group.group} data-kito-settings-group="">
            {groupIndex > 0 && <div className="mx-5 my-2 border-t border-border" data-kito-settings-rule="" />}
            {group.label && (
              <div className="px-5 pt-3 pb-1.5" data-kito-settings-group-label="">
                <span className="text-xs font-semibold text-muted-foreground">
                  {group.label}
                </span>
              </div>
            )}
            <div data-kito-settings-card="">
              {group.items.map((tab) => {
                const Icon = (KITO_PHONE_TAB_ICONS as Record<string, AppIcon>)[tab.id] ?? tab.icon;
                return (
                  <div key={tab.id}>
                    <button
                      data-testid={`settings-tab-${tab.id}`}
                      onClick={() => onOpen(tab.id)}
                      className={cn(
                        "w-full flex items-center justify-between py-3.5 pe-5 text-sm text-foreground hover:bg-muted transition-colors duration-150",
                        tab.sub ? "ps-12" : "ps-5",
                      )}
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="w-4 h-4 text-muted-foreground" />
                        {tab.label}
                      </span>
                      <ChevronRight className="w-4 h-4 text-muted-foreground" />
                    </button>
                    {subsOf(tab.id).map((sub) => (
                      <button
                        key={`${tab.id}:${sub.label}`}
                        onClick={() => onOpenSub(tab.id, sub)}
                        className="w-full flex items-center gap-2 ps-12 pe-5 py-2 pointer-coarse:min-h-11 text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors duration-150 text-start"
                      >
                        <span className="truncate" title={sub.label}>{sub.label}</span>
                        {sub.advanced && advancedBadge}
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="border-t border-border px-2 py-2" data-kito-settings-extras="">
        {extras}
      </div>
      <div className="border-t border-border px-5 py-3" data-kito-settings-signout="">
        <button
          onClick={onSignOut}
          className="w-full flex items-center gap-3 py-2.5 text-sm text-destructive hover:bg-muted rounded-md px-2 transition-colors duration-150"
        >
          <LogOut className="w-4 h-4" />
          <span>{tSidebar("sign_out")}</span>
        </button>
      </div>
    </AppMain>
  );
}
