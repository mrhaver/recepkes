import { describe, expect, it } from 'vitest';
import { bronLink } from './bron';

describe('bronLink', () => {
  it('Instagram: naar het bericht, zonder volgcodes', () => {
    expect(bronLink('https://www.instagram.com/reel/DAbc-12_x/?igsh=MWx0')?.href).toBe('https://www.instagram.com/reel/DAbc-12_x/');
    expect(bronLink('https://instagram.com/p/XYZ123/')?.href).toBe('https://www.instagram.com/p/XYZ123/');
    expect(bronLink('https://www.instagram.com/reels/XYZ123')?.href).toBe('https://www.instagram.com/reel/XYZ123/');
  });
  it('gewone site: sitenaam als tekst', () => {
    expect(bronLink('https://www.leukerecepten.nl/recepten/stamppot/')).toEqual({ href: 'https://www.leukerecepten.nl/recepten/stamppot/', label: 'leukerecepten.nl' });
  });
  it('geen link: null', () => {
    expect(bronLink('Boek van oma')).toBeNull();
  });
});
