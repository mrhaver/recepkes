import { describe, expect, it } from 'vitest';
import { paginaNaam } from './analytics';

describe('paginaNaam', () => {
  it('geeft vaste namen zonder id', () => {
    expect(paginaNaam('/recepten/3f2c1d6e-1111-2222-3333-444455556666')).toBe('Recept bekijken');
    expect(paginaNaam('/recepten/abc/bewerken')).toBe('Recept bewerken');
    expect(paginaNaam('/recepten/nieuw?via=link&url=x')).toBe('Nieuw recept');
    expect(paginaNaam('/beheer/huishoudens')).toBe('Beheer');
    expect(paginaNaam('/error=access_denied&error_code=otp_expired')).toBe('Onbekende pagina');
    expect(paginaNaam('/uitgaven')).toBe('Uitgaven');
  });
});
