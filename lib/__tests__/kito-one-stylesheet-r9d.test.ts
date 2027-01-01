import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// kitomail (r9d, 01.01.2027): every stylesheet comes with the page (app/(main)/layout.tsx). One
// imported by a part of its own is a file of its own, and React holds back what is drawn until
// it is there: at the start the bars stood over an empty list, with the ⋮ in the wrong place.

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.name === '__tests__' || e.name === 'node_modules' ? [] : e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []);
const sheets = (file: string) => [...readFileSync(file, 'utf8').matchAll(/^import\s+["']([^"']+\.css)["']/gm)].map((m) => m[1]);
const layout = join('app', '(main)', 'layout.tsx');
// Stands in for the whole page, layout included.
const globalError = join('app', 'global-error.tsx');

describe('stylesheets', () => {
  it('are imported by the page layout alone', () => {
    const others = ['app', 'components', 'hooks', 'lib', 'contexts', 'stores'].flatMap(files).filter((f) => f !== layout && f !== globalError && sheets(f).length > 0);
    expect(others).toEqual([]);
  });

  it('are all there', () => {
    const names = sheets(layout).map((s) => s.split('/').pop());
    for (const name of ['globals.css', 'email-content.css', 'composer.css', 'settings-search.css', 'calendar-animations.css', 'pdf-view.css', 'print.css']) expect(names).toContain(name);
  });
});
