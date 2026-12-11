import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Owner, 13/12/2026: no browser-drawn alert, confirm or prompt ("<site> says") may reach a player; every question uses src/interface/game-dialog.ts. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : /\.(ts|html)$/.test(name) ? [path] : [];
  });
}

describe('the game never uses the browser popups', () => {
  it('no source file calls alert(), confirm() or prompt() on the window', () => {
    // A bare call (not a method like `this.confirm()` or `audio.alert()`, and not a method declaration) or one on window/globalThis.
    const bare = /(^|[^.\w])(alert|confirm|prompt)\s*\(/;
    const onWindow = /\b(window|globalThis)\.(alert|confirm|prompt)\s*\(/;
    const declaration =
      /^\s*(private |public |protected |static |async |readonly )*(alert|confirm|prompt)\s*\([^)]*\)\s*(:\s*[\w<>| ]+)?\s*\{/;
    const offenders: string[] = [];
    for (const file of [...sources('src'), 'index.html', 'admin.html']) {
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (/^\s*(\*|\/\*)/.test(line)) return;
          const code = line.replace(/\/\/.*$/, '').replace(/'[^']*'|"[^"]*"|`[^`]*`/g, "''");
          if (onWindow.test(code) || (bare.test(code) && !declaration.test(code)))
            offenders.push(`${file}:${i + 1}: ${line.trim()}`);
        });
    }
    expect(offenders).toEqual([]);
  });
});
