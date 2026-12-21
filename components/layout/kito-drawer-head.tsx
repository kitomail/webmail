"use client";

import { useTranslations } from "next-intl";
import { Plus, X } from "@/components/icons";
import { useConfig } from "@/hooks/use-config";
import { withBasePath } from "@/lib/browser-navigation";
import { productName } from "@/lib/product-name";

const GIT_COMMIT = process.env.NEXT_PUBLIC_GIT_COMMIT || "";

interface KitoDrawerHeadProps {
  /** The line under the logo: in Mail the user's name, never the address (see kitoDrawerName);
   * in Calendar, Contacts and Files the app's name (r6q, 20.12.2026). */
  login: string;
  onClose?: () => void;
  /** kitomail (r6p): a + beside the X, e.g. a new event in the calendar's drawer; left out when not given.
   * Gets the button, for a menu that opens from it (contacts, r6q). */
  onCreate?: (button: HTMLButtonElement) => void;
  /** Whether the menu the + opens is open (r6q). */
  createExpanded?: boolean;
  /** The name of what + makes, for screen readers and the tooltip. */
  createLabel?: string;
}

/**
 * kitomail: the head of the phone's folder drawer. The logo for dark
 * surfaces (the drawer is smoked glass in both themes), the user's name
 * under it (no address, kitomail 15.12.2026), and an X that closes the drawer. The
 * account switcher stays on the round button over the list.
 */
export function KitoDrawerHead({ login, onClose, onCreate, createLabel, createExpanded }: KitoDrawerHeadProps) {
  const t = useTranslations("sidebar");
  const { appName, appLogoLightUrl, appLogoDarkUrl } = useConfig();
  const name = productName(appName);
  const logo = withBasePath(appLogoDarkUrl || appLogoLightUrl);
  return (
    <div data-kito-drawer-head="">
      {logo ? (
        <img src={logo} alt={name} data-kito-drawer-logo="" draggable={false} />
      ) : (
        <span data-kito-drawer-logo="" className="font-bold text-base">{name}</span>
      )}
      {login && <div data-kito-drawer-login="" className="truncate">{login}</div>}
      {onCreate && (
        <button
          type="button"
          onClick={(e) => onCreate(e.currentTarget)}
          aria-label={createLabel}
          aria-haspopup={createExpanded === undefined ? undefined : "menu"}
          aria-expanded={createExpanded}
          title={createLabel}
          data-kito-drawer-create=""
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        onClick={onClose}
        aria-label={t("close")}
        data-kito-drawer-close=""
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}

interface KitoDrawerFootProps {
  onOpenAbout: () => void;
}

/** kitomail: the foot of the phone's folder drawer, the build as a link to Settings > About. */
export function KitoDrawerFoot({ onOpenAbout }: KitoDrawerFootProps) {
  if (!GIT_COMMIT) return null;
  return (
    <div data-kito-drawer-foot="">
      <button type="button" onClick={onOpenAbout} data-kito-drawer-version="">
        kitomail: {GIT_COMMIT}
      </button>
    </div>
  );
}
