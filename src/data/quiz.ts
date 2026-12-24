export interface Question {
  question: string;
  answers: string[];
  /** Indice della risposta giusta. */
  correct: number;
  explanation: string;
}

export const QUIZ: Question[] = [
  {
    question: 'Perché nella scatola buia l’immagine è a testa in giù?',
    answers: ['Perché la scatola è montata al contrario', 'Perché i raggi viaggiano dritti e nel foro si incrociano', 'Perché la carta da forno è lucida'],
    correct: 1,
    explanation: 'La luce della cima finisce in basso, quella della base finisce in alto.',
  },
  {
    question: 'A che cosa serve la lente?',
    answers: ['A far entrare tanta luce e avere un’immagine nitida', 'A proteggere la pellicola dalla polvere', 'A colorare le foto'],
    correct: 0,
    explanation: 'La lente piega i raggi e li fa ritrovare nello stesso punto, anche se il foro è grande.',
  },
  {
    question: 'Il tuo cane corre e lo vuoi perfettamente fermo. Quale tempo scegli?',
    answers: ['1/4 di secondo', '1/15 di secondo', '1/1000 di secondo'],
    correct: 2,
    explanation: 'In un millesimo di secondo anche un cane velocissimo si sposta pochissimo.',
  },
  {
    question: 'Che cosa succede allo sfondo con il diaframma tutto aperto, a f/2.8?',
    answers: ['Si sfoca', 'Diventa nitidissimo', 'Diventa in bianco e nero'],
    correct: 0,
    explanation: 'Con il buco grande resta nitido solo quello che hai messo a fuoco.',
  },
  {
    question: 'Nel negativo di una foto, com’è una nuvola bianca?',
    answers: ['Bianca', 'Nera', 'Non c’è'],
    correct: 1,
    explanation: 'Dove arriva tanta luce si forma tanto argento nero.',
  },
  {
    question: 'Perché quando si stampa in bianco e nero si usa la luce rossa?',
    answers: ['Perché scalda i liquidi', 'Perché fa sembrare le foto più belle', 'Perché la carta quasi non la vede'],
    correct: 2,
    explanation: 'La pellicola invece la vede eccome: per lei serve il buio totale.',
  },
  {
    question: 'Che cosa succede se accendi la luce bianca prima del fissaggio?',
    answers: ['Il foglio diventa tutto nero', 'La foto si asciuga prima', 'Non succede niente'],
    correct: 0,
    explanation: 'I cristalli rimasti sono ancora sensibili. Il fissaggio serve proprio a toglierli.',
  },
  {
    question: 'Hai in mano una foto istantanea appena uscita. Che cosa fai?',
    answers: ['La sventolo più forte che posso', 'La tengo al riparo dalla luce e aspetto', 'La metto nel congelatore'],
    correct: 1,
    explanation: 'Sventolarla non la aiuta e può lasciare bolle e macchie. Ci vuole solo pazienza.',
  },
];
