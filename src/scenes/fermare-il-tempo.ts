import { sound } from '../lib/audio';
import { samplesFor, takePhoto } from '../lib/film-camera';
import type { SceneFactory } from '../lib/lesson';
import { progress } from '../lib/progress';
import { Stage } from '../lib/stage';
import { createVillage, lightVillage } from '../models/village';
import { APERTURES, FILMS, SHUTTERS, isFrozen, isTrail, stopsOff, verdict, type Settings } from '../physics/exposure';

type Subject = 'gatto' | 'girandola' | 'faro';
type Control = 'tempo' | 'diaframma' | 'pellicola' | 'fuoco';

const SHUTTER_HINTS = ['velocissimo', 'veloce', 'normale', 'lento', 'lentissimo'];
const APERTURE_HINTS = ['buco grande', 'medio', 'piccolo', 'piccolissimo'];
const APERTURE_RADIUS = 0.24; // diviso per il numero f: esagerato, per vedere bene l'effetto

/** Quali comandi si vedono a ogni passo, e con quali valori si comincia. */
const SETUPS: Record<string, { controls: Control[]; shutter: number; aperture: number; subject: Subject; automatic: boolean }> = {
  congela: { controls: ['tempo'], shutter: 2, aperture: 2, subject: 'girandola', automatic: true },
  scia: { controls: ['tempo'], shutter: 0, aperture: 2, subject: 'girandola', automatic: true },
  sfondo: { controls: ['diaframma', 'fuoco'], shutter: 0, aperture: 2, subject: 'faro', automatic: true },
  esposimetro: { controls: ['tempo', 'diaframma', 'pellicola'], shutter: 1, aperture: 3, subject: 'gatto', automatic: false },
  capolavoro: { controls: ['tempo', 'diaframma', 'pellicola', 'fuoco'], shutter: 1, aperture: 1, subject: 'gatto', automatic: false },
};

const scene: SceneFactory = ({ host, controls, complete, say }) => {
  const stage = new Stage(host, { aspect: 1.35, fov: 40, orbit: { yaw: 0.3, pitch: 0.1 } });
  const village = createVillage();
  stage.scene.add(village.scene);
  lightVillage(stage);
  stage.fly([0, 1.9, 4.6], [0, 1.85, 0], 0);

  host.insertAdjacentHTML('beforeend', `
    <div class="viewfinder" aria-hidden="true">
      <i class="focus-ring"></i>
      <div class="meter" hidden><b>−</b><span><i></i></span><b>+</b></div>
      <div class="curtain"></div>
    </div>
    <figure class="snap print" hidden><img alt="La foto che hai appena scattato"><figcaption></figcaption></figure>`);
  const finder = host.querySelector<HTMLElement>('.viewfinder')!;
  const meter = host.querySelector<HTMLElement>('.meter')!;
  const needle = meter.querySelector<HTMLElement>('i')!;
  const ring = host.querySelector<HTMLElement>('.focus-ring')!;
  const print = host.querySelector<HTMLElement>('.print')!;
  const printImage = print.querySelector('img')!;
  const caption = print.querySelector('figcaption')!;

  let step = 'congela';
  let time = 0;
  let frozen = false;
  let subject: Subject = 'gatto';
  let settings: Settings = { shutter: SHUTTERS[1]!, aperture: APERTURES[1]!, film: FILMS[0]! };

  stage.onFrame((dt) => {
    if (!frozen) time += dt;
    village.update(time);
    const point = village.focus[subject].clone().project(stage.camera);
    const box = finder.getBoundingClientRect();
    const area = host.getBoundingClientRect();
    ring.style.left = `${(point.x * 0.5 + 0.5) * area.width - (box.left - area.left)}px`;
    ring.style.top = `${(-point.y * 0.5 + 0.5) * area.height - (box.top - area.top)}px`;
  });

  const setup = () => SETUPS[step]!;
  const stops = () => (setup().automatic ? 0 : stopsOff(settings));

  const updateMeter = () => {
    const value = Math.max(-4, Math.min(4, stops()));
    needle.style.left = `${50 + value * 11.5}%`;
    meter.classList.toggle('is-right', verdict(stops()) === 'giusta');
  };

  const judge = () => {
    const light = verdict(stops());
    const sharpWheel = isFrozen(settings.shutter);
    switch (step) {
      case 'congela':
        if (sharpWheel) { complete('congela'); return say('Congelata! In quel lampo di tempo la girandola non ha fatto in tempo a girare.'); }
        return say('Vedi i bordi sfumati? Si è mossa mentre l’otturatore era aperto. Prova un tempo più veloce.', 'wow');
      case 'scia':
        if (isTrail(settings.shutter)) { complete('scia'); return say('Che scia! Hai fotografato il movimento, non solo la girandola.'); }
        return say('Quasi ferma. Lascia aperto l’otturatore più a lungo.', 'wow');
      case 'sfondo':
        if (subject !== 'gatto') return say('Guarda il gatto: è lui che deve essere nitido. Metti a fuoco su di lui.', 'wow');
        if (settings.aperture.f > 3) return say('Il gatto è nitido, ma anche tutto il resto. Allarga il buco del diaframma.', 'wow');
        complete('sfondo');
        return say('Perfetto! Lo sfondo si è sciolto e si guarda solo il gatto.');
      case 'esposimetro':
        if (light === 'giusta') { complete('esposimetro'); return say('Luce perfetta: né troppa né poca.'); }
        return say(light === 'chiara' ? 'Bruciata! È entrata troppa luce.' : 'Quasi nera! È entrata poca luce.', 'wow');
      default:
        if (light === 'giusta') return say('Bella! La tieni o ne fai un’altra?');
        return say(light === 'chiara'
          ? 'È bruciata: nella stanza rossa si vedrebbe pochissimo. Io la rifarei con meno luce!'
          : 'È troppo scura: nella stanza rossa si vedrebbe pochissimo. Io la rifarei con più luce!', 'wow');
    }
  };

  /** Cambia a ogni scatto e a ogni passo: una foto rimasta a metà si butta via. */
  let roll = 0;
  const shoot = async () => {
    const mine = ++roll;
    frozen = true;
    say('');
    sound.shutter();
    controls.clear();
    finder.classList.add('is-shut');
    await stage.wait(0.12);
    stage.paused = true;
    const apertureRadius = APERTURE_RADIUS / settings.aperture.f;
    const photo = await takePhoto(stage.renderer, {
      scene: stage.scene,
      camera: stage.camera,
      pose: village.update,
      time,
      shutterSeconds: settings.shutter.seconds,
      apertureRadius,
      samples: samplesFor(settings.shutter.seconds, apertureRadius, stage.look.quality === 0),
      focusDistance: Math.abs(village.focus[subject].clone().applyMatrix4(stage.camera.matrixWorldInverse).z),
      stops: stops(),
      grain: [0.04, 0.12, 0.34][FILMS.indexOf(settings.film)]!,
      crop: finder.clientHeight / host.clientHeight,
    });
    stage.paused = false;
    await stage.wait(Math.min(0.4, settings.shutter.seconds));
    if (mine !== roll) return;
    finder.classList.replace('is-shut', 'is-dim');
    printImage.src = photo;
    caption.textContent = `${settings.shutter.label} di secondo, ${settings.aperture.label}, pellicola da ${settings.film.label}`;
    print.hidden = false;
    judge();

    if (step === 'capolavoro') {
      controls.button('Tieni questa foto', () => {
        progress().savePhoto('scatto', photo);
        complete('capolavoro');
        showControls();
        say('È sul rullino! La ritrovi nella stanza rossa.');
      });
    }
    controls.button(step === 'capolavoro' ? 'Rifalla' : 'Scatta ancora', () => { sound.pop(); say(''); showControls(); }, 'light').focus();
  };

  const showControls = () => {
    frozen = false;
    print.hidden = true;
    finder.classList.remove('is-dim');
    controls.clear();
    const visible = setup().controls;
    if (visible.includes('tempo')) {
      controls.choice({
        label: 'Tempo di scatto, in secondi',
        options: SHUTTERS.map(({ label }, i) => ({ value: label, label, hint: SHUTTER_HINTS[i] })),
        value: settings.shutter.label,
        onChange: (label) => { settings.shutter = SHUTTERS.find((s) => s.label === label)!; updateMeter(); },
      });
    }
    if (visible.includes('diaframma')) {
      controls.choice({
        label: 'Diaframma',
        options: APERTURES.map(({ label }, i) => ({ value: label, label, hint: APERTURE_HINTS[i] })),
        value: settings.aperture.label,
        onChange: (label) => { settings.aperture = APERTURES.find((a) => a.label === label)!; updateMeter(); },
      });
    }
    if (visible.includes('pellicola')) {
      controls.choice({
        label: 'Pellicola',
        options: FILMS.map(({ label, hint }) => ({ value: label, label, hint })),
        value: settings.film.label,
        onChange: (label) => { settings.film = FILMS.find((f) => f.label === label)!; updateMeter(); },
      });
    }
    if (visible.includes('fuoco')) {
      controls.choice<Subject>({
        label: 'Metti a fuoco',
        options: [{ value: 'gatto', label: 'Gatto', hint: 'vicino' }, { value: 'girandola', label: 'Girandola', hint: 'a metà' }, { value: 'faro', label: 'Faro', hint: 'lontano' }],
        value: subject,
        onChange: (value) => { subject = value; },
      });
    }
    controls.button('Scatta!', () => void shoot());
    updateMeter();
  };

  return {
    enter(next) {
      roll++;
      finder.classList.remove('is-shut');
      step = next;
      const { shutter, aperture, automatic } = setup();
      settings = { shutter: SHUTTERS[shutter]!, aperture: APERTURES[aperture]!, film: FILMS[0]! };
      subject = setup().subject;
      meter.hidden = automatic;
      finder.classList.toggle('has-focus', setup().controls.includes('fuoco'));
      showControls();
    },
  };
};

export default scene;
