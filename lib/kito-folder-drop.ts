/**
 * kitomail (Style Guide, Ordner & Tags, 09.12.2026, variant D): where a dragged folder
 * lands on the phone's folder page.
 *
 * - Released between two rows: it takes the place there. The row under the gap decides
 *   the level - inside a parent when that row is a subfolder, else on the top level.
 * - Held half a second on one of the user's own folders: it becomes its last subfolder.
 *
 * `rows` are the folders that can move, in the order the page shows them, without the
 * dragged folder and its subtree. System folders (Inbox, Sent, ...) never move and take
 * nothing in; on the top level they stay first (`systemTopIds`), so a reorder there
 * keeps them in front.
 */

export interface KitoDropRow {
  id: string;
  parentId: string | null;
  depth: number;
}

export type KitoDrop =
  | { kind: 'between'; index: number }
  | { kind: 'into'; id: string };

export interface KitoDropPlan {
  /** The new parent; null = top level. */
  parentId: string | null;
  /** The new parent's children in their new order, the dragged folder among them. */
  orderedSiblingIds: string[];
  /** False: only the order among its siblings changes. */
  parentChanged: boolean;
}

/** The level a gap before `index` stands for (indented under a parent or not). */
export function kitoGapLevel(rows: KitoDropRow[], index: number): { parentId: string | null; depth: number } {
  const below = rows[index];
  return below && below.depth > 0 ? { parentId: below.parentId, depth: below.depth } : { parentId: null, depth: 0 };
}

export function kitoFolderDropPlan(
  rows: KitoDropRow[],
  activeId: string,
  activeParentId: string | null,
  drop: KitoDrop,
  systemTopIds: string[],
): KitoDropPlan | null {
  const withTop = (parentId: string | null, ids: string[]) => (parentId === null ? [...systemTopIds, ...ids] : ids);

  if (drop.kind === 'into') {
    const target = rows.find((row) => row.id === drop.id);
    if (!target || target.id === activeId) return null;
    const children = rows.filter((row) => row.parentId === target.id).map((row) => row.id);
    return { parentId: target.id, orderedSiblingIds: [...children, activeId], parentChanged: target.id !== activeParentId };
  }

  const index = Math.max(0, Math.min(drop.index, rows.length));
  const { parentId } = kitoGapLevel(rows, index);
  const before = rows.slice(0, index).filter((row) => row.parentId === parentId).map((row) => row.id);
  const after = rows.slice(index).filter((row) => row.parentId === parentId).map((row) => row.id);
  return {
    parentId,
    orderedSiblingIds: withTop(parentId, [...before, activeId, ...after]),
    parentChanged: parentId !== activeParentId,
  };
}
