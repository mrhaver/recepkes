import { describe, expect, it } from 'vitest';
import { heeft, watKanIkMaken } from '../../supabase/functions/_shared/watkanik';

const recept = (id: string, ...namen: string[]) => ({ id, title: id, ingredients: namen.map((name) => ({ name, category: 'Overig' })) });

describe('wat kan ik maken', () => {
  it('herkent meervoud en samenstellingen', () => {
    expect(heeft(['tomaten'], 'Tomaat')).toBe(true);
    expect(heeft(['ui'], 'Rode uien')).toBe(true);
    expect(heeft(['eieren'], 'Ei')).toBe(true);
    expect(heeft(['aardappel'], 'Aardappelen')).toBe(true);
    expect(heeft(['kip'], 'Kipfilet')).toBe(true);
    expect(heeft(['paprika’s'], 'Paprika')).toBe(true);
    expect(heeft(['wortels'], 'Wortel')).toBe(true);
  });
  it('matcht niet zomaar een deel van een woord', () => {
    expect(heeft(['ham'], 'Hamburger')).toBe(false);
    expect(heeft(['ui'], 'Uitjes')).toBe(false);
    expect(heeft(['rode kool'], 'Kool')).toBe(false);
  });
  it('sorteert op hoeveel je al hebt en slaat basisdingen over', () => {
    const uit = watKanIkMaken(['pasta', 'tomaat', 'ui'], [
      recept('stamppot', 'Aardappelen', 'Boerenkool', 'Rookworst', 'Ui'),
      recept('pasta', 'Pasta', 'Tomaten', 'Ui', 'Zout', 'Olijfolie'),
      recept('soep', 'Tomaat', 'Ui', 'Bouillon', 'Room'),
      recept('taart', 'Bloem', 'Suiker'),
    ]);
    expect(uit.map((m) => m.recipe_id)).toEqual(['pasta', 'soep', 'stamppot']);
    expect(uit[0].missing).toEqual([]);
    expect(uit[1].missing.map((i) => i.name)).toEqual(['Bouillon', 'Room']);
  });
});
