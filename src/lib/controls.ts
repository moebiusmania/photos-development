import { sound } from './audio';

let nextId = 0;

function create<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

/** La plancia sotto la scena: ogni passo della lezione la svuota e ci rimette i suoi comandi. */
export class ControlPanel {
  readonly element: HTMLElement;

  constructor(element: HTMLElement) {
    this.element = element;
  }

  clear() {
    this.element.replaceChildren();
  }

  add(element: HTMLElement) {
    this.element.append(element);
    return element;
  }

  slider({ label, min, max, step = 'any', value, ends, format, onInput }: {
    label: string; min: number; max: number; step?: number | 'any'; value: number;
    /** Che cosa significano i due estremi. */
    ends?: [string, string];
    format?: (value: number) => string;
    onInput: (value: number) => void;
  }) {
    const id = `comando-${nextId++}`;
    const box = create('div', 'control slider');
    const name = create('label', 'control-name', label);
    name.htmlFor = id;
    const input = create('input');
    Object.assign(input, { type: 'range', id, min: String(min), max: String(max), step: String(step) });
    input.value = String(value);
    const paint = () => {
      const current = Number(input.value);
      input.style.setProperty('--fill', `${((current - min) / (max - min)) * 100}%`);
      if (format) input.setAttribute('aria-valuetext', format(current));
    };
    input.addEventListener('input', () => { paint(); onInput(Number(input.value)); });
    box.append(name, input);
    if (ends) {
      const row = create('div', 'ends');
      row.setAttribute('aria-hidden', 'true');
      row.append(create('span', '', ends[0]), create('span', '', ends[1]));
      box.append(row);
    }
    this.add(box);
    paint();
    return {
      input,
      set(next: number) { input.value = String(next); paint(); },
    };
  }

  button(text: string, onClick: () => void, kind: 'tint' | 'light' = 'tint') {
    const button = create('button', `btn btn--${kind}`, text);
    button.type = 'button';
    button.addEventListener('click', onClick);
    this.add(button);
    return button;
  }

  /** Pulsante da tenere premuto, anche con la barra spaziatrice. */
  hold(text: string, onStart: () => void, onEnd: () => void) {
    const button = create('button', 'btn btn--tint', text);
    button.type = 'button';
    let held = false;
    const start = () => {
      if (held || button.disabled) return;
      held = true;
      button.classList.add('is-held');
      onStart();
    };
    const end = () => {
      if (!held) return;
      held = false;
      button.classList.remove('is-held');
      onEnd();
    };
    button.style.touchAction = 'none';
    button.addEventListener('contextmenu', (event) => event.preventDefault());
    button.addEventListener('pointerdown', (event) => { button.setPointerCapture(event.pointerId); start(); });
    button.addEventListener('pointerup', end);
    button.addEventListener('pointercancel', end);
    button.addEventListener('keydown', (event) => {
      if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); start(); }
    });
    button.addEventListener('keyup', (event) => { if (event.key === ' ' || event.key === 'Enter') end(); });
    button.addEventListener('blur', end);
    this.add(button);
    return button;
  }

  choice<T extends string>({ label, options, value, onChange }: {
    label: string;
    options: { value: T; label: string; hint?: string }[];
    value: T | null;
    onChange: (value: T) => void;
  }) {
    const name = `comando-${nextId++}`;
    const box = create('fieldset', 'control choice');
    box.append(create('legend', 'control-name', label));
    const row = create('div', 'options');
    const inputs = options.map((option) => {
      const wrap = create('label');
      const input = create('input', 'visually-hidden');
      Object.assign(input, { type: 'radio', name, value: option.value, checked: option.value === value });
      input.addEventListener('change', () => { sound.tick(); onChange(option.value); });
      const face = create('span', 'option', option.label);
      if (option.hint) face.append(create('small', '', option.hint));
      wrap.append(input, face);
      row.append(wrap);
      return input;
    });
    box.append(row);
    this.add(box);
    return {
      element: box,
      set(next: T) { for (const input of inputs) input.checked = input.value === next; },
      mark(option: T, className: string) {
        inputs.find((input) => input.value === option)?.nextElementSibling?.classList.add(className);
      },
    };
  }

  /** Un valore che cambia: secondi, ingrandimento, temperatura. */
  readout(label: string, value = '') {
    const box = create('div', 'control readout');
    const output = create('output', '', value);
    box.append(create('span', 'control-name', label), output);
    this.add(box);
    return { set(next: string) { if (output.textContent !== next) output.textContent = next; } };
  }
}
