import { BookUser, Filter, FolderOpen, HardDrive, Pencil, RotateCcw, Users, type AppIcon } from '@/components/icons';
import { SETTINGS_TAB_ICONS } from '@/components/settings/settings-tab-icons';
import type { SettingsSearchTab } from '@/lib/settings-search';

/** kitomail (30.12.2026): the phone's list and its skeleton keep the icons from before Bulwark 1.26. */
export const KITO_PHONE_TAB_ICONS: Record<SettingsSearchTab, AppIcon> = {
  ...SETTINGS_TAB_ICONS,
  composing: Pencil,
  filters: Filter,
  organize: FolderOpen,
  sharing: Users,
  recovery: RotateCcw,
  contacts: BookUser,
  files: HardDrive,
};
