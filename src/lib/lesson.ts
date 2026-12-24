import type { LessonSlug } from '../data/lessons';
import type { Companion } from '../models/fotino';
import { sound } from './audio';
import { ControlPanel } from './controls';
import { developFrames } from './frames';
import { progress } from './progress';

export interface LessonContext {
  /** Riquadro in cui la scena crea il suo Stage. */
  host: HTMLElement;
  controls: ControlPanel;
  /** Segna riuscita la prova del passo indicato. */
  complete: (stepId: string) => void;
  isDone: (stepId: string) => boolean;
  /** Fa parlare Fotino sopra la scena. Testo vuoto = silenzio. */
  say: (text: string, mood?: 'smile' | 'wow') => void;
}

export interface LessonScene {
  /** Prepara la scena per un passo, qualunque cosa sia successa prima. */
  enter: (stepId: string) => void;
}

export type SceneFactory = (context: LessonContext) => LessonScene;

const SCENES: Record<LessonSlug, () => Promise<{ default: SceneFactory }>> = {
  'scatola-buia': () => import('../scenes/scatola-buia'),
  'dentro-la-macchina': () => import('../scenes/dentro-la-macchina'),
  'fermare-il-tempo': () => import('../scenes/fermare-il-tempo'),
  'cristalli-d-argento': () => import('../scenes/cristalli-d-argento'),
  'stanza-rossa': () => import('../scenes/stanza-rossa'),
  'foto-istantanea': () => import('../scenes/foto-istantanea'),
};

const find = <T extends HTMLElement>(root: ParentNode, selector: string): T => {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Manca ${selector}`);
  return element;
};

export async function startLesson(root: HTMLElement) {
  const slug = root.dataset.lesson as LessonSlug;
  const steps = [...root.querySelectorAll<HTMLElement>('[data-step]')];
  const host = find(root, '[data-stage]');
  const bubble = find(root, '[data-bubble]');
  const bubbleText = find(root, '[data-bubble-text]');
  const spot = find(root, '[data-fotino]');
  const previous = find<HTMLButtonElement>(root, '[data-previous]');
  const next = find<HTMLButtonElement>(root, '[data-next]');
  const finish = find<HTMLAnchorElement>(root, '[data-finish]');
  const dots = [...root.querySelectorAll<HTMLButtonElement>('[data-goto]')];
  const controls = new ControlPanel(find(root, '[data-controls]'));
  let scene: LessonScene | undefined;
  let companion: Companion | undefined;
  let spoken = { text: '', mood: 'smile' as 'smile' | 'wow' };
  let current = 0;

  const isDone = (stepId: string) => progress().tasksDone(slug).includes(stepId);

  const say: LessonContext['say'] = (text, mood = 'smile') => {
    spoken = { text, mood };
    companion?.fotino.feel(text ? mood : 'smile');
    companion?.fotino.talk(text);
    bubble.hidden = !text;
    bubble.classList.remove('is-talking');
    void bubble.offsetWidth; // fa ripartire l'animazione
    bubble.classList.add('is-talking');
    bubbleText.textContent = text;
  };

  const refreshTasks = () => {
    steps.forEach((step, index) => {
      const done = isDone(step.dataset.step!);
      step.classList.toggle('is-done', done);
      find(step, '[data-task-state]').textContent = done ? 'Prova riuscita!' : 'Tocca a te';
      dots[index]?.classList.toggle('is-done', done);
    });
    next.classList.toggle('is-ready', isDone(steps[current]!.dataset.step!));
  };

  const goTo = (index: number, focus = true) => {
    current = Math.min(steps.length - 1, Math.max(0, index));
    steps.forEach((step, i) => { step.hidden = i !== current; });
    dots.forEach((dot, i) => {
      if (i === current) dot.setAttribute('aria-current', 'step');
      else dot.removeAttribute('aria-current');
    });
    previous.disabled = current === 0;
    next.hidden = current === steps.length - 1;
    finish.hidden = !next.hidden;
    history.replaceState(null, '', current ? `#passo-${current + 1}` : location.pathname);
    say('');
    controls.clear();
    refreshTasks();
    scene?.enter(steps[current]!.dataset.step!);
    if (!focus) return;
    find(steps[current]!, 'h2').focus({ preventScroll: true });
    // Sul telefono il testo sta sopra la scena: a ogni passo si ricomincia a leggere da lì.
    if (matchMedia('(max-width: 60rem)').matches) find(root, '.dots').scrollIntoView({ block: 'start' });
  };

  previous.addEventListener('click', () => goTo(current - 1));
  next.addEventListener('click', () => goTo(current + 1));
  dots.forEach((dot, index) => dot.addEventListener('click', () => goTo(index)));

  goTo(Number(/^#passo-(\d+)$/.exec(location.hash)?.[1] ?? 1) - 1, false);
  root.classList.add('is-running');

  try {
    const [{ default: createScene }, { Companion }] = await Promise.all([SCENES[slug](), import('../models/fotino')]);
    companion = new Companion(spot);
    companion.fotino.wave();
    scene = createScene({
      host,
      controls,
      isDone,
      say,
      complete(stepId) {
        if (!progress().completeTask(slug, stepId)) return;
        sound.success();
        companion?.fotino.cheer();
        refreshTasks();
        developFrames();
      },
    });
    scene.enter(steps[current]!.dataset.step!);
    say(spoken.text, spoken.mood);
    host.classList.add('is-ready');
  } catch (error) {
    console.error(error);
    host.classList.add('is-broken');
  }
}
