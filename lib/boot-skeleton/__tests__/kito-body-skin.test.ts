import { afterEach, describe, expect, it } from 'vitest';
import { KITO_BODY_SKIN_SCRIPT } from '../kito-body-skin';

// kitomail r4v: <body> gets the boot design mark from <html> at once.

const run = () => new Function(KITO_BODY_SKIN_SCRIPT)();

afterEach(() => {
  document.documentElement.removeAttribute('data-theme-skin');
  document.body.removeAttribute('data-theme-skin');
});

describe('kitomail: design mark on <body> while the page boots (r4v)', () => {
  it('copies the mark from <html>', () => {
    document.documentElement.setAttribute('data-theme-skin', 'mizu');
    run();
    expect(document.body.getAttribute('data-theme-skin')).toBe('mizu');
  });

  it('leaves <body> alone without a mark or with its own', () => {
    run();
    expect(document.body.hasAttribute('data-theme-skin')).toBe(false);
    document.documentElement.setAttribute('data-theme-skin', 'mizu');
    document.body.setAttribute('data-theme-skin', 'kitomail');
    run();
    expect(document.body.getAttribute('data-theme-skin')).toBe('kitomail');
  });
});
