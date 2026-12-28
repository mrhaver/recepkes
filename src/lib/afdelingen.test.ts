import { describe, expect, it } from 'vitest';
import { bronAfdeling, namenVan, toonAfdeling, type Indeling } from '../../supabase/functions/_shared/afdelingen';

const std = ['Zuivel & eieren', 'Dranken', 'Overig'];
const lijst = [{ naam: 'Koelvak', bron: 'Zuivel & eieren' }, { naam: 'Bakspullen', bron: null }, { naam: 'Overig', bron: 'Overig' }];
const eigen: Indeling = { eigen: true, lijst };
const recepkes: Indeling = { eigen: false, lijst };

describe('afdelingen per huishouden', () => {
  it('toont de eigen lijst of die van Recepkes', () => {
    expect(namenVan(eigen, std)).toEqual(['Koelvak', 'Bakspullen', 'Overig']);
    expect(namenVan(recepkes, std)).toBe(std);
    expect(namenVan({ eigen: true, lijst: [] }, std)).toBe(std);
  });
  it('vertaalt bij het tonen en gooit niets weg', () => {
    expect(toonAfdeling(eigen, std, 'Zuivel & eieren')).toBe('Koelvak');
    expect(toonAfdeling(eigen, std, 'Dranken')).toBe('Overig');
    expect(toonAfdeling(recepkes, std, 'Koelvak')).toBe('Zuivel & eieren');
    expect(toonAfdeling(recepkes, std, 'Bakspullen')).toBe('Overig');
    expect(bronAfdeling(eigen, 'Koelvak')).toBe('Zuivel & eieren');
  });
});
