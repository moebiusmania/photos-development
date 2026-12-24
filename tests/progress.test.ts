import { beforeEach, describe, expect, test } from 'bun:test';
import { createProgress } from '../src/lib/progress';

class FakeStorage {
  data = new Map<string, string>();
  getItem(key: string) { return this.data.get(key) ?? null; }
  setItem(key: string, value: string) { this.data.set(key, value); }
  removeItem(key: string) { this.data.delete(key); }
}

let storage: FakeStorage;
beforeEach(() => { storage = new FakeStorage(); });

describe('progressi', () => {
  test('ricorda le prove riuscite anche dopo aver ricaricato', () => {
    createProgress(storage).completeTask('scatola-buia', 'raggi');
    expect(createProgress(storage).tasksDone('scatola-buia')).toEqual(['raggi']);
  });

  test('la stessa prova conta una volta sola', () => {
    const progress = createProgress(storage);
    expect(progress.completeTask('a', 'x')).toBe(true);
    expect(progress.completeTask('a', 'x')).toBe(false);
    expect(progress.tasksDone('a')).toHaveLength(1);
  });

  test('conserva foto e nome', () => {
    const progress = createProgress(storage);
    progress.savePhoto('scatto', 'data:image/jpeg;base64,AAAA');
    progress.setName('Giulia');
    expect(createProgress(storage).photo('scatto')).toBe('data:image/jpeg;base64,AAAA');
    expect(createProgress(storage).name()).toBe('Giulia');
  });

  test('dati rovinati non bloccano il sito', () => {
    storage.setItem('acchiappaluce', '{non json');
    expect(createProgress(storage).tasksDone('a')).toEqual([]);
    storage.setItem('acchiappaluce', '{"tasks":[1,2],"photos":null}');
    expect(createProgress(storage).tasksDone('a')).toEqual([]);
    expect(createProgress(storage).photo('scatto')).toBeNull();
  });

  test('funziona (senza memoria) se il browser vieta il salvataggio', () => {
    const blocked = {
      getItem() { throw new Error('vietato'); },
      setItem() { throw new Error('vietato'); },
      removeItem() { throw new Error('vietato'); },
    };
    const progress = createProgress(blocked);
    expect(progress.completeTask('a', 'x')).toBe(true);
    expect(progress.tasksDone('a')).toEqual(['x']);
  });

  test('ricomincia da capo', () => {
    const progress = createProgress(storage);
    progress.completeTask('a', 'x');
    progress.savePhoto('stampa', 'data:image/jpeg;base64,AAAA');
    progress.reset();
    expect(createProgress(storage).tasksDone('a')).toEqual([]);
    expect(createProgress(storage).photo('stampa')).toBeNull();
  });
});
