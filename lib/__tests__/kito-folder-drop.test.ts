import { describe, expect, it } from 'vitest';
import { kitoFolderDropPlan, kitoGapLevel, type KitoDropRow } from '@/lib/kito-folder-drop';

// kitomail (Style Guide, Ordner & Tags, variant D, 09.12.2026).
// Own folders as the page shows them (system folders are not rows): Projekte with the
// subfolder Rechnungen, then Reisen. Dragged: Neu (top level).
const rows: KitoDropRow[] = [
  { id: 'projekte', parentId: null, depth: 0 },
  { id: 'rechnungen', parentId: 'projekte', depth: 1 },
  { id: 'reisen', parentId: null, depth: 0 },
];
const system = ['inbox', 'sent'];

describe('where a dragged folder lands', () => {
  it('between two top-level folders: reorders, system folders stay in front', () => {
    expect(kitoFolderDropPlan(rows, 'neu', null, { kind: 'between', index: 2 }, system)).toEqual({
      parentId: null, orderedSiblingIds: ['inbox', 'sent', 'projekte', 'neu', 'reisen'], parentChanged: false,
    });
  });

  it('first place: right after the system folders', () => {
    expect(kitoFolderDropPlan(rows, 'neu', null, { kind: 'between', index: 0 }, system)?.orderedSiblingIds)
      .toEqual(['inbox', 'sent', 'neu', 'projekte', 'reisen']);
  });

  it('in a gap above a subfolder: inside its parent', () => {
    expect(kitoFolderDropPlan(rows, 'neu', null, { kind: 'between', index: 1 }, system)).toEqual({
      parentId: 'projekte', orderedSiblingIds: ['neu', 'rechnungen'], parentChanged: true,
    });
  });

  it('held on a folder: its last subfolder', () => {
    expect(kitoFolderDropPlan(rows, 'neu', null, { kind: 'into', id: 'reisen' }, system)).toEqual({
      parentId: 'reisen', orderedSiblingIds: ['neu'], parentChanged: true,
    });
    expect(kitoFolderDropPlan(rows, 'neu', null, { kind: 'into', id: 'projekte' }, system)?.orderedSiblingIds)
      .toEqual(['rechnungen', 'neu']);
  });

  it('dragged out of its parent into a top-level gap: top level again', () => {
    const without = rows.filter((r) => r.id !== 'rechnungen');
    expect(kitoFolderDropPlan(without, 'rechnungen', 'projekte', { kind: 'between', index: 2 }, system)).toEqual({
      parentId: null, orderedSiblingIds: ['inbox', 'sent', 'projekte', 'reisen', 'rechnungen'], parentChanged: true,
    });
  });

  it('shows the gap at the level it stands for', () => {
    expect(kitoGapLevel(rows, 1)).toEqual({ parentId: 'projekte', depth: 1 });
    expect(kitoGapLevel(rows, 2)).toEqual({ parentId: null, depth: 0 });
    expect(kitoGapLevel(rows, 3)).toEqual({ parentId: null, depth: 0 });
  });

  it('never into itself or an unknown folder', () => {
    expect(kitoFolderDropPlan(rows, 'neu', null, { kind: 'into', id: 'nope' }, system)).toBeNull();
  });
});
