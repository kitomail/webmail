"use client";

import { FolderSettings } from './folder-settings';
import { KeywordSettings } from './keyword-settings';
import { SharedTagSettings } from './shared-tag-settings';
import { usePolicyStore } from '@/stores/policy-store';
import { useKitoPhone } from '@/hooks/use-kito-phone';
import { KITOMAIL_FEATURES } from '@/lib/kitomail-features';
import { KitoOrganizeSettings } from './kito-organize-settings';

/**
 * The Folders & tags page: what the sidebar lists and how mail is labelled.
 * The sidebar gears still deep-link to each half by section.
 */
export function OrganizeSettings() {
  const tagsEnabled = usePolicyStore((s) => s.isFeatureEnabled('customKeywordsEnabled'));
  // kitomail (Style Guide, Ordner & Tags, 09.12.2026): the phone's own page.
  const phone = useKitoPhone();
  if (KITOMAIL_FEATURES.fewSettings && phone) return <KitoOrganizeSettings />;
  return (
    <div className="space-y-8">
      <FolderSettings />
      {tagsEnabled && <KeywordSettings />}
      {tagsEnabled && <SharedTagSettings />}
    </div>
  );
}
