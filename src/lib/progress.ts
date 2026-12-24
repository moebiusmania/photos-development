/** Progressi e foto restano nel browser: nessun dato esce dal dispositivo. */
export type PhotoKind = 'scatto' | 'stampa' | 'istantanea';

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

interface Saved {
  tasks: Record<string, string[]>;
  photos: Partial<Record<PhotoKind, string>>;
  quiz: number | null;
  name: string;
}

const KEY = 'acchiappaluce';
const empty = (): Saved => ({ tasks: {}, photos: {}, quiz: null, name: '' });
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function parse(raw: string | null): Saved {
  const saved = empty();
  if (!raw) return saved;
  try {
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data)) return saved;
    if (isRecord(data.tasks)) {
      for (const [lesson, tasks] of Object.entries(data.tasks)) {
        if (Array.isArray(tasks)) saved.tasks[lesson] = tasks.filter((t): t is string => typeof t === 'string');
      }
    }
    if (isRecord(data.photos)) {
      for (const kind of ['scatto', 'stampa', 'istantanea'] as const) {
        const photo = data.photos[kind];
        if (typeof photo === 'string' && photo.startsWith('data:image/')) saved.photos[kind] = photo;
      }
    }
    if (typeof data.quiz === 'number') saved.quiz = data.quiz;
    if (typeof data.name === 'string') saved.name = data.name;
  } catch {
    // Dati illeggibili: si riparte da zero.
  }
  return saved;
}

export function createProgress(storage: StorageLike) {
  let saved = empty();
  try {
    saved = parse(storage.getItem(KEY));
  } catch {
    // Salvataggio vietato dal browser: si gioca lo stesso, senza memoria.
  }

  const persist = () => {
    try {
      storage.setItem(KEY, JSON.stringify(saved));
    } catch {
      // Vedi sopra.
    }
  };

  return {
    tasksDone: (lesson: string): readonly string[] => saved.tasks[lesson] ?? [],
    /** Restituisce true solo la prima volta che la prova riesce. */
    completeTask(lesson: string, task: string): boolean {
      const done = (saved.tasks[lesson] ??= []);
      if (done.includes(task)) return false;
      done.push(task);
      persist();
      return true;
    },
    photo: (kind: PhotoKind): string | null => saved.photos[kind] ?? null,
    savePhoto(kind: PhotoKind, dataUrl: string) {
      saved.photos[kind] = dataUrl;
      persist();
    },
    quizScore: () => saved.quiz,
    setQuizScore(score: number) {
      saved.quiz = Math.max(score, saved.quiz ?? 0);
      persist();
    },
    name: () => saved.name,
    setName(name: string) {
      saved.name = name;
      persist();
    },
    reset() {
      saved = empty();
      try {
        storage.removeItem(KEY);
      } catch {
        // Vedi sopra.
      }
    },
  };
}

export type Progress = ReturnType<typeof createProgress>;

let shared: Progress | undefined;

/** Progressi della pagina corrente. Da usare solo nel browser. */
export function progress(): Progress {
  if (!shared) {
    let storage: StorageLike;
    try {
      storage = window.localStorage;
    } catch {
      storage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
    }
    shared = createProgress(storage);
  }
  return shared;
}
