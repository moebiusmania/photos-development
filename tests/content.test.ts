import { describe, expect, test } from 'bun:test';
import { CHAPTERS, LESSONS } from '../src/data/lessons';
import { QUIZ } from '../src/data/quiz';

const words = (text: string) => text.replace(/<[^>]+>/g, '').split(/\s+/).length;

describe('contenuti', () => {
  test('ogni capitolo ha lezioni e ogni lezione un capitolo', () => {
    for (const chapter of CHAPTERS) expect(LESSONS.some((l) => l.chapter === chapter.id)).toBe(true);
    for (const lesson of LESSONS) expect(CHAPTERS.some((c) => c.id === lesson.chapter)).toBe(true);
  });

  test('gli id dei passi sono unici dentro ogni lezione', () => {
    for (const lesson of LESSONS) {
      const ids = lesson.steps.map((step) => step.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  test('i passi restano leggibili: mai più di 40 parole per paragrafo', () => {
    for (const lesson of LESSONS) {
      for (const step of lesson.steps) {
        for (const text of step.text) expect(words(text), text).toBeLessThanOrEqual(40);
      }
    }
  });

  test('si usano apostrofi tipografici, non quelli dritti', () => {
    expect(JSON.stringify([CHAPTERS, LESSONS, QUIZ])).not.toContain("'");
  });

  test('ogni domanda ha una risposta giusta esistente', () => {
    for (const { answers, correct } of QUIZ) expect(answers[correct]).toBeString();
  });
});
