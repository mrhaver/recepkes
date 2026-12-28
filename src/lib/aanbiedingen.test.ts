import { describe, expect, it } from 'vitest';
import { kiesAanbiedingen, past, vaakDrempel } from '../../supabase/functions/_shared/aanbiedingen';

describe('aanbiedingen koppelen', () => {
  it('neemt het product zelf, niet iets met dat smaakje', () => {
    expect(past('melk', 'Arla Biologisch volle melk', 'zuivel-eieren', 'Zuivel & eieren')).toBe(true);
    expect(past('melk', 'Noordertrots karnemelk', 'zuivel-eieren', 'Zuivel & eieren')).toBe(false);
    expect(past('koffie', 'Douwe Egberts Filterkoffie', 'koffie-thee', null)).toBe(true);
    expect(past('ui', 'Aviko Röstirondjes bacon & ui', 'groente-fruit', 'Groente & fruit')).toBe(false);
    expect(past('ui', 'Knorr Cup-a-Soup Franse Ui', 'soepen-conserven-sauzen', 'Groente & fruit')).toBe(false);
    expect(past('ui', 'AH Rauwkost Amsterdamse ui', 'groente-fruit', 'Groente & fruit')).toBe(false);
    expect(past('eieren', 'Jumbo Gevulde Eieren Kerrie', 'kaas', 'Zuivel & eieren')).toBe(false);
    expect(past('ui', 'Gele uien 1 kg', 'groente-fruit', 'Groente & fruit')).toBe(true);
    expect(past('pindakaas', 'Skippy Pindakaas', 'ontbijt', 'Conserven & sauzen')).toBe(true);
  });
  it('toont per winkel de beste, en niets verlopens', () => {
    const r = (name: string, retailer: string, price: number, original_price: number | null, valid_until = '2026-12-31') =>
      ({ name, retailer, price, original_price, valid_until, promotion_status: 'active', unified_category: 'zuivel-eieren' });
    const uit = kiesAanbiedingen({ results: [
      r('Volle melk', 'jumbo', 1.5, 1.7), r('Halfvolle melk', 'jumbo', 1, 2), r('Melk', 'plus', 1, null), r('Melk', 'dirk', 1, 2, '2026-12-01'),
    ] }, 'melk', 'Zuivel & eieren', '2026-12-27');
    expect(uit.map((a) => [a.winkel, a.naam])).toEqual([['Jumbo', 'Halfvolle melk']]);
  });
});

describe('vaak gekocht', () => {
  it('vraagt minstens 3 keer, bij veel gebruik 5, en duidelijk vaker dan de rest', () => {
    expect(vaakDrempel([])).toBe(3);
    expect(vaakDrempel([1, 1, 1, 4])).toBe(4); // gemiddeld 1,75
    expect(vaakDrempel(Array(100).fill(2))).toBe(5); // 200 keer toegevoegd, gemiddeld 2
    expect(vaakDrempel(Array(50).fill(4))).toBe(8);
  });
});
