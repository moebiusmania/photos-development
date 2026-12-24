import { progress } from './progress';

/** Aggiorna lo sviluppo di tutti i fotogrammi presenti nella pagina. */
export function developFrames() {
  for (const frame of document.querySelectorAll<HTMLElement>('[data-frame]')) {
    const { frame: name = '', tasks = '1' } = frame.dataset;
    const total = Number(tasks);
    const done = name === 'album' ? (progress().quizScore() === null ? 0 : total) : progress().tasksDone(name).length;
    frame.style.setProperty('--dev', String(Math.min(1, done / total)));
    const status = frame.parentElement?.querySelector('[data-frame-status]');
    if (status) {
      status.textContent = done >= total ? 'Sviluppata!' : done > 0 ? `${done} prove su ${total}` : 'Da sviluppare';
    }
  }
}
