import { LESSONS } from '../data/lessons';
import { progress } from './progress';

/** Aggiorna lo sviluppo di tutti i fotogrammi presenti nella pagina. */
export function developFrames() {
  for (const frame of document.querySelectorAll<HTMLElement>('[data-frame]')) {
    const { frame: name = '', tasks = '1' } = frame.dataset;
    const total = Number(tasks);
    const done = name === 'album' ? (progress().quizScore() === null ? 0 : total) : progress().tasksDone(name).length;
    frame.style.setProperty('--dev', String(Math.min(1, done / total)));
  }
  for (const status of document.querySelectorAll<HTMLElement>('[data-frame-status]')) {
    const lesson = LESSONS.find(({ slug }) => slug === status.dataset.frameStatus);
    if (!lesson) continue;
    const [done, total] = [progress().tasksDone(lesson.slug).length, lesson.steps.length];
    status.textContent = done >= total ? 'Finita, ora è a colori!' : done > 0 ? `${done} prove su ${total}` : `${total} prove da fare`;
  }
}
