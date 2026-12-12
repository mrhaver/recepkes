import { describe, expect, it } from 'vitest';
import { isTraag, TRAAG_MS, volg } from './traag';

describe('traag laden', () => {
  it('alleen traag zolang iets langer dan 10 seconden bezig is', async () => {
    let klaar!: () => void;
    const p = volg(new Promise<void>((r) => (klaar = r)));
    expect(isTraag()).toBe(false);
    expect(isTraag(Date.now() + TRAAG_MS + 1)).toBe(true);
    klaar();
    await p;
    expect(isTraag(Date.now() + TRAAG_MS + 1)).toBe(false);
  });
});
