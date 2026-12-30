"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Archive, Check, ChevronRight, Folder, Inbox, Plus, ShieldAlert, type AppIcon } from "@/components/icons";
import { Dialog } from "@/components/ui/dialog";
import { KitoActionSheet } from "@/components/kitomail/action-sheet";
import { KitoCard, KitoGroupLabel, KitoRowButton } from "@/components/kitomail/kito-rows";
import { KitoSelectRow, KitoSwitchRow } from "@/components/kitomail/kito-choice";
import { useDiscardChanges } from "@/components/settings/use-discard-changes";
import type { FilterCondition, FilterRule } from "@/lib/jmap/sieve-types";
import { sortFolderTree } from "@/lib/move-menu";
import { buildMailboxTree, type MailboxNode } from "@/lib/mailbox-tree";
import { generateUUID } from "@/lib/uuid";
import { localizeMailboxName } from "@/lib/mailbox-label";
import { appliesToExisting, type ApplyScope } from "@/lib/filters/rule-scope";
import {
  checklistFromActions,
  checklistProblem,
  checklistToActions,
  foldStopAction,
  keepActionOrder,
  type Checklist,
} from "@/lib/filters/rule-editor-model";
import type { RulePreview } from "@/lib/filters/rule-preview";
import { KITO_FILTER_COMPARATORS, KITO_FILTER_KINDS, KITO_HIDDEN_ACTIONS, kitoRuleFolderAllowed } from "@/lib/kito-filter-options";
import { singleLine } from "@/lib/sieve/strings";
import { useSettingsStore } from "@/stores/settings-store";
import { KEYWORD_PALETTE } from "@/stores/settings-keywords";
import { useKeywordFormat } from "@/hooks/use-keyword-format";
import { inputToValue, isEmptyValue, kindOf, takesNoValue, valueToInput, withKind, type ConditionKind, type RuleEditorProps } from "./rule-editor";

const ROLE_ICONS: Record<string, AppIcon> = { inbox: Inbox, archive: Archive, junk: ShieldAlert };

/** A new condition on the phone: From is the address (Style Guide, Neue Regel). */
const NEW_CONDITION: FilterCondition = { field: "from", comparator: "address_is", value: "" };

type Page = null | "folder" | "tag";

/**
 * kitomail (10.12.2026; Style Guide „Filter“): a filter rule on the phone as a form
 * sheet. ✕ left, the rule's name, Wenn (conditions as cards, each with its kind, comparison
 * and value; „eine/jede“ from two on), Dann (four actions as switches, folder and tag as
 * sub-pages with a lilac check), Anwenden auf, and on an existing rule „Aktivieren“ on top
 * and „Regel löschen“ at the bottom, asked in an action sheet. The check mark saves and is
 * locked until the rule has a name, a condition with a value and an action.
 */
export function KitoRuleEditor({
  rule,
  initialRule,
  offerApplyToExisting = false,
  applyExistingFolder,
  previewMatches,
  mailboxes,
  onSave,
  onDelete,
  onClose,
}: RuleEditorProps) {
  const t = useTranslations("settings.filters");
  const tEditor = useTranslations("settings.filters.editor");
  const tSidebar = useTranslations("sidebar");
  const tShell = useTranslations("shell");
  const locale = useLocale();
  const isEdit = !!rule;
  const emailKeywords = useSettingsStore((s) => s.emailKeywords);
  const { tagName } = useKeywordFormat();

  const start = rule ?? initialRule;
  const [name, setName] = useState(start?.name ?? "");
  const [matchType, setMatchType] = useState<"all" | "any">(start?.matchType ?? "any");
  const [conditions, setConditions] = useState<FilterCondition[]>(
    start?.conditions.length ? [...start.conditions] : [NEW_CONDITION],
  );
  const [folded] = useState(() => foldStopAction(start?.actions ?? [], start?.stopProcessing ?? true));
  const [checklist, setChecklist] = useState<Checklist>(() => checklistFromActions(folded.actions));
  const [enabled, setEnabled] = useState(start?.enabled ?? true);
  const [applyTo, setApplyTo] = useState<ApplyScope>("new");
  const [page, setPage] = useState<Page>(null);
  const [askDelete, setAskDelete] = useState(false);

  const draft = JSON.stringify([name, matchType, conditions, checklist, enabled, applyTo]);
  const [initialDraft] = useState(draft);
  const dirty = draft !== initialDraft;
  const { confirmDiscard, buttonRow } = useDiscardChanges();
  const requestClose = useCallback(async () => {
    if (await confirmDiscard(dirty)) onClose();
  }, [confirmDiscard, dirty, onClose]);

  const folderName = useCallback(
    (mb: { role?: string | null; name: string }) => localizeMailboxName(mb.role, mb.name, (k) => tSidebar(`mailboxes.${k}`)),
    [tSidebar],
  );

  // The folders, as the editor's path map has them (the Inbox is INBOX).
  const { folders, pathById } = useMemo(() => {
    const tree = sortFolderTree(buildMailboxTree(mailboxes.filter((mb) => !mb.isShared)), locale);
    const list: { node: MailboxNode; depth: number }[] = [];
    const paths = new Map<string, string>();
    const walk = (nodes: MailboxNode[], depth: number, parent: string) => {
      for (const node of nodes) {
        const path = parent ? `${parent}/${node.role === "inbox" ? "INBOX" : node.name}` : node.role === "inbox" ? "INBOX" : node.name;
        paths.set(node.id, path);
        if (kitoRuleFolderAllowed(node)) list.push({ node, depth });
        walk(node.children, depth + 1, path);
      }
    };
    walk(tree, 0, "");
    return { folders: list, pathById: paths };
  }, [mailboxes, locale]);

  const folderIdFor = useCallback((choice: Checklist["move"]): string => {
    if (choice.mailboxId) return choice.mailboxId;
    for (const [id, path] of pathById) if (path === choice.value) return id;
    return "";
  }, [pathById]);

  const resolved = useMemo<Checklist>(() => {
    const resolve = (choice: Checklist["move"]) => {
      const mailboxId = folderIdFor(choice);
      return mailboxId ? { ...choice, mailboxId, value: pathById.get(mailboxId) ?? choice.value } : choice;
    };
    return { ...checklist, move: resolve(checklist.move), copy: resolve(checklist.copy) };
  }, [checklist, folderIdFor, pathById]);
  const actions = useMemo(() => keepActionOrder(checklistToActions(resolved), folded.actions), [resolved, folded.actions]);
  const update = (patch: Partial<Checklist>) => setChecklist((prev) => ({ ...prev, ...patch }));

  const validConditions = useMemo(() => conditions
    // A value compares with one header line: a line break (a subject taken
    // from a message) never matches, and the field can't show it.
    .map((c) => ({ ...c, value: Array.isArray(c.value) ? c.value.map(singleLine) : singleLine(c.value ?? "") }))
    .map((c) => (takesNoValue(c) || typeof c.value !== "string" ? c : { ...c, value: inputToValue(c.value) }))
    .filter((c) => takesNoValue(c) || !isEmptyValue(c.value)), [conditions]);
  const problem = checklistProblem(resolved);
  const canSave = !!name.trim() && validConditions.length > 0 && problem === null;

  // Apply to: only new mail, or also what is already in the Inbox, as Bulwark's dialog offers it.
  const [preview, setPreview] = useState<{ key: string; result: RulePreview | null } | null>(null);
  const previewKey = previewMatches && validConditions.length > 0 ? JSON.stringify([matchType, validConditions]) : null;
  const previewRef = useRef(previewMatches);
  previewRef.current = previewMatches;
  useEffect(() => {
    if (!previewKey || !previewRef.current) return;
    const [type, conds] = JSON.parse(previewKey) as [FilterRule["matchType"], FilterCondition[]];
    let stale = false;
    const timer = setTimeout(() => {
      previewRef.current!(
        { id: "preview", name: "", enabled: true, matchType: type, conditions: conds, actions: [], stopProcessing: true },
        { includeJunk: false },
      )
        .then((result) => { if (!stale) setPreview({ key: previewKey, result }); })
        .catch(() => { if (!stale) setPreview({ key: previewKey, result: null }); });
    }, 500);
    return () => { stale = true; clearTimeout(timer); };
  }, [previewKey]);
  const current = preview && preview.key === previewKey ? preview.result : undefined;
  const partial = current?.complete === false;
  const counted = (n: number) => (n === 0 && partial ? null : `${n}${partial ? "+" : ""}`);
  const applyLabel = (key: "apply_folder" | "apply_all", count: string | null, folder = "") =>
    count === null ? tEditor(key, { folder }) : tEditor(`${key}_count`, { folder, count });
  const applyOffered = offerApplyToExisting && !!current && (current.total > 0 || partial)
    && appliesToExisting({ actions, conditions: validConditions });
  const folderUsable = applyOffered && applyExistingFolder !== undefined && current?.inFolder !== undefined
    && ((current?.inFolder ?? 0) > 0 || partial);
  const effectiveApply: ApplyScope = !applyOffered ? "new" : applyTo === "folder" && !folderUsable ? "new" : applyTo;
  const applyOptions = [
    { value: "new", label: tEditor("apply_new") },
    ...(folderUsable ? [{ value: "folder", label: applyLabel("apply_folder", counted(current!.inFolder!), applyExistingFolder) }] : []),
    ...(applyOffered ? [{ value: "all", label: applyLabel("apply_all", counted(current!.total)) }] : []),
  ];

  const save = () => {
    if (!canSave) return;
    onSave({
      id: start?.id || generateUUID(),
      name: name.trim(),
      enabled,
      matchType,
      conditions: validConditions,
      actions,
      stopProcessing: true,
      includeSpam: start?.includeSpam,
      activeFrom: start?.activeFrom,
      activeUntil: start?.activeUntil,
    }, { applyTo: effectiveApply });
  };

  const updateCondition = (index: number, next: FilterCondition) =>
    setConditions((prev) => prev.map((c, i) => (i === index ? next : c)));

  const kindLabel = (k: ConditionKind) =>
    k === "attachment_any" ? t("condition_fields.attachment") : k === "attachment_type" ? tEditor("attachment_type") : t(`condition_fields.${k}`);

  const setKind = (index: number, c: FilterCondition, kind: ConditionKind) => {
    const next = withKind(c, kind, false);
    const allowed = KITO_FILTER_COMPARATORS[kind];
    updateCondition(index, allowed && allowed.length > 0 && !allowed.includes(next.comparator) ? { ...next, comparator: allowed[0] } : next);
  };

  const moveFolderId = folderIdFor(checklist.move);
  const moveFolder = moveFolderId ? mailboxes.find((m) => m.id === moveFolderId) : undefined;
  const moveLabel = moveFolder ? folderName(moveFolder) : checklist.move.value.split("/").pop() ?? "";
  const tagIds = useMemo(() => {
    const ids = emailKeywords.map((kw) => kw.id);
    for (const id of checklist.tag.ids) if (!ids.includes(id)) ids.push(id);
    return ids;
  }, [emailKeywords, checklist.tag.ids]);
  const tagLabel = checklist.tag.ids.map((id) => tagName(id)).join(", ");
  const dot = (id: string) => {
    const color = emailKeywords.find((k) => k.id === id)?.color ?? "";
    return color.startsWith("#")
      ? <span data-kito-tag-dot="" style={{ background: color }} aria-hidden="true" />
      : <span data-kito-tag-dot="" className={KEYWORD_PALETTE[color]?.dot} aria-hidden="true" />;
  };

  const closeAll = () => { setPage(null); void requestClose(); };

  return (
    <>
      <Dialog
        isOpen
        onClose={() => void requestClose()}
        dirty={dirty}
        title={isEdit ? t("edit_rule") : t("new_rule")}
        sheetSave={{ onSave: save, disabled: !canSave, label: t("save") }}
      >
        <div data-kito-page="" data-testid="kito-rule-form">
          {isEdit && (
            <KitoCard>
              <KitoSwitchRow label={t("enable")} checked={enabled} onChange={setEnabled} testId="kito-rule-enabled" />
            </KitoCard>
          )}
          <KitoCard>
            <div data-kito-row="" data-kito-row-static="">
              <input
                data-kito-input=""
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("rule_name")}
                aria-label={t("rule_name")}
                maxLength={200}
                data-testid="kito-rule-name"
              />
            </div>
          </KitoCard>

          <KitoGroupLabel>{tEditor("if")}</KitoGroupLabel>
          {conditions.length > 1 && (
            <KitoCard>
              <KitoSelectRow
                label={tEditor("match_type")}
                value={matchType}
                options={[{ value: "any", label: tEditor("match_any") }, { value: "all", label: tEditor("match_all") }]}
                onChange={(v) => setMatchType(v as "all" | "any")}
                testId="kito-rule-match"
              />
            </KitoCard>
          )}
          {conditions.map((condition, index) => {
            const kind = kindOf(condition);
            const kinds: ConditionKind[] = [...KITO_FILTER_KINDS, ...((KITO_FILTER_KINDS as readonly string[]).includes(kind) ? [] : [kind])];
            const offered = KITO_FILTER_COMPARATORS[kind] ?? [];
            const comparators = takesNoValue(condition) ? [] : offered.includes(condition.comparator) ? offered : [...offered, condition.comparator];
            return (
              <KitoCard key={index} testId={`kito-rule-condition-${index}`}>
                <KitoSelectRow
                  label={tEditor("condition_number", { number: index + 1 })}
                  value={kind}
                  options={kinds.map((k) => ({ value: k, label: kindLabel(k) }))}
                  onChange={(v) => setKind(index, condition, v as ConditionKind)}
                  testId={`kito-rule-kind-${index}`}
                />
                {comparators.length > 0 && (
                  <KitoSelectRow
                    label={tEditor("comparison")}
                    value={condition.comparator}
                    options={comparators.map((c) => ({ value: c, label: t(`comparators.${c}`) }))}
                    onChange={(v) => updateCondition(index, { ...condition, comparator: v as FilterCondition["comparator"] })}
                    testId={`kito-rule-comparator-${index}`}
                  />
                )}
                {!takesNoValue(condition) && (
                  <div data-kito-row="" data-kito-row-static="">
                    <input
                      data-kito-input=""
                      value={valueToInput(condition.value)}
                      onChange={(e) => updateCondition(index, { ...condition, value: e.target.value })}
                      placeholder={t("condition_value")}
                      aria-label={t("condition_value")}
                      autoCapitalize="off"
                      autoCorrect="off"
                      spellCheck={false}
                      data-testid={`kito-rule-value-${index}`}
                    />
                  </div>
                )}
                {conditions.length > 1 && (
                  <KitoRowButton
                    label={t("remove_condition")}
                    tone="danger"
                    onClick={() => setConditions((prev) => prev.filter((_, i) => i !== index))}
                    testId={`kito-rule-remove-${index}`}
                  />
                )}
              </KitoCard>
            );
          })}
          <KitoCard>
            <KitoRowButton icon={<Plus />} label={t("add_condition")} tone="action" onClick={() => setConditions((prev) => [...prev, NEW_CONDITION])} testId="kito-rule-add-condition" />
          </KitoCard>

          <KitoGroupLabel>{t("then")}</KitoGroupLabel>
          <KitoCard testId="kito-rule-actions">
            <KitoSwitchRow label={t("action_types.move")} checked={checklist.move.on} onChange={(on) => update({ move: { ...checklist.move, on } })} testId="kito-rule-move" />
            {checklist.move.on && (
              <KitoRowButton label={t("move_to_folder")} value={moveLabel} onClick={() => setPage("folder")} testId="kito-rule-folder" />
            )}
            <KitoSwitchRow label={t("action_types.mark_read")} checked={checklist.markRead} onChange={(on) => update({ markRead: on })} testId="kito-rule-read" />
            <KitoSwitchRow label={t("action_types.star")} checked={checklist.star} onChange={(on) => update({ star: on })} testId="kito-rule-star" />
            {(tagIds.length > 0 || checklist.tag.on) && (
              <KitoSwitchRow label={t("action_types.add_label")} checked={checklist.tag.on} onChange={(on) => update({ tag: { ...checklist.tag, on } })} testId="kito-rule-tag" />
            )}
            {checklist.tag.on && (
              <KitoRowButton label={t("label_placeholder")} value={tagLabel} onClick={() => setPage("tag")} testId="kito-rule-tags" />
            )}
            {/* Not offered; a rule that still uses one shows it, so it can be switched off. */}
            {KITO_HIDDEN_ACTIONS.filter((key) => (typeof checklist[key] === "boolean" ? checklist[key] : (checklist[key] as { on: boolean }).on)).map((key) => (
              <KitoSwitchRow
                key={key}
                label={t(`action_types.${key}`)}
                checked
                onChange={() => update(key === "keep" || key === "discard" ? { [key]: false } : { [key]: { ...(checklist[key] as object), on: false } })}
                testId={`kito-rule-${key}`}
              />
            ))}
          </KitoCard>

          <KitoGroupLabel>{tEditor("apply_to")}</KitoGroupLabel>
          <KitoCard>
            <KitoApplyRow value={effectiveApply} options={applyOptions} onChange={(v) => setApplyTo(v as ApplyScope)} label={tEditor("apply_to")} />
          </KitoCard>

          {isEdit && onDelete && (
            <KitoCard>
              <KitoRowButton label={t("delete_rule")} tone="danger" onClick={() => setAskDelete(true)} testId="kito-rule-delete" />
            </KitoCard>
          )}
        </div>
      </Dialog>

      <Dialog
        isOpen={page === "folder"}
        onClose={() => setPage(null)}
        title={t("move_to_folder")}
        sheetBack={{ onBack: () => setPage(null), label: tShell("back"), onCloseAll: closeAll }}
      >
        <div data-kito-page="" data-testid="kito-rule-folder-page">
          <KitoCard>
            {folders.map(({ node, depth }) => {
              const Icon = (node.role && ROLE_ICONS[node.role]) || Folder;
              const chosen = node.id === moveFolderId;
              return (
                <div key={node.id} data-kito-row="" data-kito-row-static="" data-kito-row-with-icon="" data-kito-folder-row="" style={{ ["--kito-depth" as string]: depth }}>
                  <button
                    type="button"
                    data-kito-folder-open=""
                    aria-pressed={chosen}
                    onClick={() => { update({ move: { on: true, mailboxId: node.id, value: pathById.get(node.id) ?? "" } }); setPage(null); }}
                    data-testid={`kito-rule-folder-${node.id}`}
                  >
                    <span data-kito-row-icon="" aria-hidden="true"><Icon /></span>
                    <span data-kito-row-label="">{folderName(node)}</span>
                    {chosen && <Check aria-hidden="true" data-kito-choice-check="" />}
                  </button>
                </div>
              );
            })}
          </KitoCard>
        </div>
      </Dialog>

      <Dialog
        isOpen={page === "tag"}
        onClose={() => setPage(null)}
        title={t("label_placeholder")}
        sheetBack={{ onBack: () => setPage(null), label: tShell("back"), onCloseAll: closeAll }}
      >
        <div data-kito-page="" data-testid="kito-rule-tag-page">
          <KitoCard>
            {tagIds.map((id) => {
              const chosen = checklist.tag.ids.includes(id);
              return (
                <div key={id} data-kito-row="" data-kito-row-static="" data-kito-row-with-icon="" data-kito-folder-row="">
                  <button
                    type="button"
                    data-kito-folder-open=""
                    aria-pressed={chosen}
                    onClick={() => {
                      const ids = chosen ? checklist.tag.ids.filter((x) => x !== id) : [...checklist.tag.ids, id];
                      update({ tag: { on: true, ids } });
                    }}
                    data-testid={`kito-rule-tagpick-${id}`}
                  >
                    <span data-kito-row-icon="" aria-hidden="true">{dot(id)}</span>
                    <span data-kito-row-label="">{tagName(id)}</span>
                    {chosen && <Check aria-hidden="true" data-kito-choice-check="" />}
                  </button>
                </div>
              );
            })}
          </KitoCard>
        </div>
      </Dialog>

      <KitoActionSheet
        isOpen={askDelete}
        onClose={() => setAskDelete(false)}
        title={t("delete_rule")}
        message={t("delete_confirm")}
        actions={[{ label: t("confirm_delete"), destructive: true, onSelect: () => { setAskDelete(false); onDelete?.(); } }]}
        cancelText={t("cancel")}
        testId="kito-rule-delete-sheet"
      />
      {buttonRow(null)}
    </>
  );
}

/** „Anwenden auf“: the row shows the choice itself; with one choice it is only the text. */
function KitoApplyRow({ value, options, onChange, label }: {
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  label: string;
}) {
  const current = options.find((o) => o.value === value)?.label ?? options[0]?.label ?? "";
  const choice = options.length > 1;
  return (
    <div data-kito-row="" data-kito-row-static="" data-kito-select-row="" data-testid="kito-rule-apply">
      <span data-kito-row-label="">{current}</span>
      {choice && <ChevronRight aria-hidden="true" data-kito-row-chevron="" />}
      {choice && (
        <select data-kito-select="" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} data-testid="kito-rule-apply-select">
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}
    </div>
  );
}
