import { describe, expect, it } from 'vitest';
import { filterRecepten, GEEN_FILTERS, labelTelling, sorteerRecepten } from './receptfilter';
import type { Recipe } from './types';

const r = (title: string, x: Partial<Recipe> = {}): Recipe => ({
  id: title, title, description: null, servings: 2, prep_minutes: null, steps: [], tags: [], source: null, image_url: null, share_token: null, ...x,
});
const lijst = [
  r('Stamppot', { tags: ['winter', 'snel'], cijfer: 8, prep_minutes: 30, created_at: '2026-01-01' }),
  r('appeltaart', { tags: ['toetje'], cijfer: null, prep_minutes: 90, created_at: '2026-03-01' }),
  r('Curry', { tags: ['snel', 'pittig'], cijfer: 6.5, prep_minutes: null, created_at: '2026-02-01' }),
  r('Zuurkool', { tags: ['winter'], cijfer: 9, op_slot: true, created_at: '2026-04-01' }),
];
const titels = (x: Recipe[]) => x.map((y) => y.title);

describe('receptfilter', () => {
  it('sorteert op naam, nieuw, cijfer en tijd, met op slot onderaan', () => {
    expect(titels(sorteerRecepten(lijst, 'naam'))).toEqual(['appeltaart', 'Curry', 'Stamppot', 'Zuurkool']);
    expect(titels(sorteerRecepten(lijst, 'nieuw'))).toEqual(['appeltaart', 'Curry', 'Stamppot', 'Zuurkool']);
    expect(titels(sorteerRecepten(lijst, 'cijfer'))).toEqual(['Stamppot', 'Curry', 'appeltaart', 'Zuurkool']);
    expect(titels(sorteerRecepten(lijst, 'tijd'))).toEqual(['Stamppot', 'appeltaart', 'Curry', 'Zuurkool']);
  });
  it('filtert op labels (allemaal), cijfer en tijd', () => {
    expect(titels(filterRecepten(lijst, { ...GEEN_FILTERS, labels: ['snel', 'winter'] }))).toEqual(['Stamppot']);
    expect(titels(filterRecepten(lijst, { ...GEEN_FILTERS, cijfer: 7 }))).toEqual(['Stamppot', 'Zuurkool']);
    expect(titels(filterRecepten(lijst, { ...GEEN_FILTERS, cijfer: 'geen' }))).toEqual(['appeltaart']);
    expect(titels(filterRecepten(lijst, { ...GEEN_FILTERS, maxMinuten: 30 }))).toEqual(['Stamppot']);
    expect(titels(filterRecepten(lijst, { ...GEEN_FILTERS, zoek: 'cur' }))).toEqual(['Curry']);
  });
  it('telt labels, meest gebruikt eerst', () => {
    expect(labelTelling(lijst).slice(0, 2)).toEqual([{ label: 'snel', aantal: 2 }, { label: 'winter', aantal: 2 }]);
  });
});
