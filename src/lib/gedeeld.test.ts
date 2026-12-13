import { describe, expect, it } from 'vitest';
import { gedeeldeLink } from './gedeeld';

describe('gedeeld vanuit een andere app', () => {
  it('pakt de link uit url', () => {
    expect(gedeeldeLink('?url=https%3A%2F%2Fwww.instagram.com%2Fp%2Fabc%2F')).toBe('https://www.instagram.com/p/abc/');
  });
  it('vindt een link in de tekst', () => {
    expect(gedeeldeLink('?text=' + encodeURIComponent('Bekijk dit recept! https://leukerecepten.nl/lasagne en smakelijk'))).toBe('https://leukerecepten.nl/lasagne');
  });
  it('geen link: null', () => {
    expect(gedeeldeLink('?text=hallo')).toBeNull();
    expect(gedeeldeLink('')).toBeNull();
  });
});
