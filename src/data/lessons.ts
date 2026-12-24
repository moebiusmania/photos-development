/** Tutti i testi delle lezioni. `<strong>` segna le parole nuove da ricordare. */
export type ChapterId = 'macchina' | 'sviluppo' | 'istantanea';

export type LessonSlug =
  | 'scatola-buia'
  | 'dentro-la-macchina'
  | 'fermare-il-tempo'
  | 'cristalli-d-argento'
  | 'stanza-rossa'
  | 'foto-istantanea';

export interface Step {
  /** Identifica il passo e la sua prova: le scene 3D usano questo id. */
  id: string;
  title: string;
  text: string[];
  task: string;
}

export interface Experiment {
  title: string;
  materials: string[];
  steps: string[];
  warning?: string;
}

export interface Lesson {
  slug: LessonSlug;
  chapter: ChapterId;
  title: string;
  question: string;
  steps: Step[];
  facts: { title: string; text: string }[];
  experiment: Experiment;
}

export const CHAPTERS: { id: ChapterId; title: string; text: string }[] = [
  {
    id: 'macchina',
    title: 'La macchina',
    text: 'Una scatola buia, una lente e una tendina velocissima. Ecco come si acchiappa la luce.',
  },
  {
    id: 'sviluppo',
    title: 'Lo sviluppo',
    text: 'La foto è già sulla pellicola, ma è invisibile. Per farla apparire servono buio, acqua e un po’ di chimica.',
  },
  {
    id: 'istantanea',
    title: 'L’istantanea',
    text: 'Un laboratorio intero schiacciato dentro un foglietto. Esce dalla macchina e si sviluppa da solo.',
  },
];

export const LESSONS: Lesson[] = [
  {
    slug: 'scatola-buia',
    chapter: 'macchina',
    title: 'La scatola che disegna',
    question: 'Come fa un buchino a fare una foto?',
    steps: [
      {
        id: 'raggi',
        title: 'La luce viaggia dritta',
        text: [
          'Ogni punto del faro manda raggi di luce dappertutto, e sempre in linea retta.',
          'Davanti al faro c’è una scatola chiusa. Dentro è tutto buio: la luce può entrare solo da un forellino.',
        ],
        task: 'Accendi i raggi e guarda quali riescono a entrare.',
      },
      {
        id: 'capovolta',
        title: 'Tutto a testa in giù!',
        text: [
          'I raggi che partono dalla cima scendono verso il foro e continuano dritti. Quelli della base, invece, salgono.',
          'Nel foro si incrociano, e sul fondo della scatola compare un piccolo faro. Questa scatola si chiama <strong>camera oscura</strong>.',
        ],
        task: 'Dove finisce il tetto rosso del faro? Scegli la risposta sotto la scena.',
      },
      {
        id: 'foro',
        title: 'Foro piccolo o foro grande?',
        text: [
          'Da un foro grande entra tanta luce, ma ogni punto del faro lascia una macchia larga. Le macchie si mescolano e il disegno è sfocato.',
          'Con un foro piccolo il disegno è preciso, però è buio.',
        ],
        task: 'Cambia il foro finché il faro diventa nitido.',
      },
      {
        id: 'distanza',
        title: 'Più vicino, più grande',
        text: [
          'Se il faro si avvicina, i suoi raggi arrivano al foro più inclinati e finiscono più lontani tra loro.',
          'Risultato: il disegno sul fondo si ingrandisce.',
        ],
        task: 'Avvicina il faro finché riempie lo schermo.',
      },
      {
        id: 'lente',
        title: 'Arriva la lente',
        text: [
          'Una <strong>lente</strong> di vetro piega i raggi e li fa ritrovare tutti nello stesso punto. Così puoi avere un foro grande, tanta luce e un disegno nitido.',
          'C’è un trucco: funziona per una distanza alla volta. Cercare quella giusta si chiama <strong>mettere a fuoco</strong>.',
        ],
        task: 'Monta la lente, poi gira l’anello finché il faro è a fuoco.',
      },
    ],
    facts: [
      {
        title: 'Camera vuol dire stanza',
        text: '«Camera obscura» in latino significa «stanza buia». Secoli fa i pittori ci entravano davvero, per ricalcare il paesaggio disegnato dalla luce sul muro. Ancora oggi in inglese la macchina fotografica si chiama «camera».',
      },
      {
        title: 'Lo fa anche il tuo occhio',
        text: 'Sul fondo dell’occhio le immagini arrivano capovolte, proprio come nella scatola. È il cervello che ci fa vedere il mondo dritto.',
      },
    ],
    experiment: {
      title: 'Costruisci la tua scatola',
      materials: ['una scatola da scarpe', 'carta da forno', 'un pezzo di alluminio da cucina', 'uno spillo', 'nastro adesivo'],
      steps: [
        'Con l’aiuto di un adulto ritaglia una finestra su un lato corto della scatola e coprila con la carta da forno ben tesa.',
        'Sul lato opposto ritaglia un buco, coprilo con l’alluminio e fai un solo forellino con lo spillo.',
        'Chiudi il coperchio con il nastro, mettiti in una stanza in penombra e punta il forellino verso una lampada accesa. Guarda la carta da forno!',
      ],
      warning: 'Non puntarla mai verso il Sole: può fare molto male agli occhi.',
    },
  },
  {
    slug: 'dentro-la-macchina',
    chapter: 'macchina',
    title: 'Smontiamo la macchina',
    question: 'Che cosa succede quando fai clic?',
    steps: [
      {
        id: 'smonta',
        title: 'Una scatola buia con i superpoteri',
        text: [
          'Questa è una <strong>reflex</strong>, una macchina a pellicola come quelle usate dai tuoi nonni.',
          'Dentro c’è ancora la scatola buia della lezione 1. Al posto del forellino ha una lente, e sul fondo ha la pellicola.',
        ],
        task: 'Sposta il comando fino in fondo e smontala tutta.',
      },
      {
        id: 'pezzi',
        title: 'Caccia al pezzo',
        text: [
          'Ogni pezzo fa un lavoro solo, ma lo fa benissimo.',
          'Toccali nella scena oppure scegli il loro nome qui sotto.',
        ],
        task: 'Scopri a che cosa servono tutti e sei i pezzi.',
      },
      {
        id: 'mirino',
        title: 'Che cosa vedi nel mirino',
        text: [
          'La luce entra dall’obiettivo, rimbalza sullo <strong>specchio</strong>, sale nel <strong>pentaprisma</strong> e arriva al tuo occhio.',
          'Ecco perché nel mirino vedi proprio quello che finirà nella foto.',
        ],
        task: 'Fai partire la luce e segui il suo viaggio.',
      },
      {
        id: 'scatto',
        title: 'Clic, al rallentatore',
        text: [
          'Quando premi il pulsante succede tutto in una frazione di secondo. Qui lo rallentiamo per te.',
          'Guarda lo specchio: deve togliersi di mezzo, se no la luce non arriva alla pellicola.',
        ],
        task: 'Premi il pulsante di scatto.',
      },
      {
        id: 'leva',
        title: 'Avanti un’altra',
        text: [
          'Ora la foto è sulla pellicola, ma non si vede ancora: è nascosta. La faremo apparire nella lezione 4.',
          'Prima di scattare di nuovo devi far scorrere la pellicola, per avere un pezzetto nuovo che non ha mai visto la luce.',
        ],
        task: 'Carica la pellicola con la leva.',
      },
    ],
    facts: [
      {
        title: 'Trentasei foto e basta',
        text: 'In un rullino classico ci stanno 24 o 36 foto. Finite quelle, finito il gioco: per questo prima di scattare ci si pensava bene.',
      },
      {
        title: 'Spedire la macchina per posta',
        text: 'Nel 1888 la prima macchina Kodak si comprava con la pellicola già dentro, per 100 foto. Una volta finite, spedivi in fabbrica tutta la macchina e ti tornava indietro con le stampe e una pellicola nuova.',
      },
    ],
    experiment: {
      title: 'Cerca un tesoro di famiglia',
      materials: ['una vecchia macchina a pellicola', 'il permesso di chi la possiede'],
      steps: [
        'Chiedi a nonni, zii o vicini se hanno ancora una macchina a pellicola.',
        'Controllate insieme che dentro non ci sia un rullino: se apri il dorso, la luce rovina le foto.',
        'Aprite il dorso vuoto, puntate la macchina verso una finestra e scattate con un tempo lungo: vedrai la tendina dell’otturatore aprirsi.',
      ],
    },
  },
  {
    slug: 'fermare-il-tempo',
    chapter: 'macchina',
    title: 'Fermare il tempo',
    question: 'Come si comanda la luce?',
    steps: [
      {
        id: 'congela',
        title: 'Congela la girandola',
        text: [
          'L’<strong>otturatore</strong> è una tendina che si apre e si chiude. Il tempo di scatto dice quanto resta aperta.',
          'In un millesimo di secondo la girandola non riesce quasi a muoversi. Nella foto sembrerà ferma.',
        ],
        task: 'Scatta una foto con la girandola perfettamente ferma.',
      },
      {
        id: 'scia',
        title: 'Disegna il movimento',
        text: [
          'Se invece la tendina resta aperta a lungo, la girandola gira mentre la pellicola la sta guardando.',
          'Tutte le sue posizioni finiscono nella stessa foto, una sopra l’altra.',
        ],
        task: 'Scatta una foto in cui la girandola lascia la scia.',
      },
      {
        id: 'sfondo',
        title: 'Un buco che si allarga',
        text: [
          'Il <strong>diaframma</strong> funziona come la pupilla del gatto: si allarga e si stringe. Attenzione, i numeri vanno al contrario: f/2.8 è un buco grande, f/22 è piccolissimo.',
          'Con il buco grande è nitido solo ciò che hai messo a fuoco. Tutto il resto si scioglie.',
        ],
        task: 'Fotografa il gatto nitido davanti a uno sfondo sfocato.',
      },
      {
        id: 'esposimetro',
        title: 'La bilancia della luce',
        text: [
          'Finora alla quantità di luce ha pensato Fotino. Adesso tocca a te: se è troppa la foto viene bianca, se è poca viene nera.',
          'L’<strong>esposimetro</strong> ti aiuta. Se togli luce con un comando, ridalla con un altro. Puoi anche cambiare pellicola: quella da 1600 è sensibilissima, ma ha i granelli grossi.',
        ],
        task: 'Scatta con l’ago dell’esposimetro al centro.',
      },
      {
        id: 'capolavoro',
        title: 'Il tuo capolavoro',
        text: [
          'Ora decidi tutto tu: tempo, diaframma, pellicola, messa a fuoco. Trascina la scena per scegliere l’inquadratura.',
          'La foto che tieni verrà con te: la stamperai nella stanza rossa e la rivedrai uscire dalla macchina istantanea.',
        ],
        task: 'Scatta la foto che ti piace di più e tienila.',
      },
    ],
    facts: [
      {
        title: 'Una foto lunga un giorno',
        text: 'La più antica fotografia di un paesaggio arrivata fino a noi è di Nicéphore Niépce, un francese, e ha circa duecento anni. La luce dovette lavorare per molte ore, forse per giorni.',
      },
      {
        title: 'Perché nessuno sorrideva?',
        text: 'Nei primi ritratti bisognava restare immobili per molti secondi, a volte con un sostegno dietro la testa. Prova a tenere un sorriso fermo contando fino a venti!',
      },
    ],
    experiment: {
      title: 'Usa le palpebre come otturatore',
      materials: ['i tuoi occhi', 'un amico che si muove'],
      steps: [
        'Chiudi gli occhi mentre il tuo amico salta, balla o lancia una palla.',
        'Apri gli occhi per un istante e richiudili subito.',
        'Descrivi la «foto» che ti è rimasta in mente: dov’erano le mani? E la palla?',
      ],
    },
  },
  {
    slug: 'cristalli-d-argento',
    chapter: 'sviluppo',
    title: 'I cristalli che ricordano',
    question: 'Dove si nasconde la foto?',
    steps: [
      {
        id: 'zoom',
        title: 'Un tuffo nella pellicola',
        text: [
          'La pellicola è una striscia di plastica coperta da un velo di gelatina, parente stretta di quella dei budini.',
          'Dentro la gelatina ci sono miliardi di minuscoli cristalli che contengono argento. Per vederli serve un microscopio.',
        ],
        task: 'Tuffati dentro la pellicola.',
      },
      {
        id: 'disegna',
        title: 'Disegna con la luce',
        text: [
          'Quando la luce colpisce un cristallo, dentro si forma una macchiolina di pochissimi atomi d’argento. Il cristallo si ricorderà di quella luce.',
          'A guardarlo, però, sembra uguale a prima. Il disegno c’è ma non si vede: è l’<strong>immagine latente</strong>, cioè nascosta.',
        ],
        task: 'Trascina sui cristalli per fare un disegno, oppure usa uno dei disegni pronti.',
      },
      {
        id: 'rivelatore',
        title: 'Il liquido che svela',
        text: [
          'Il <strong>rivelatore</strong> cerca i cristalli che hanno la macchiolina e li trasforma tutti interi in argento nero.',
          'Quelli che non hanno visto la luce li lascia stare.',
        ],
        task: 'Versa il rivelatore.',
      },
      {
        id: 'fissaggio',
        title: 'Via quelli che avanzano',
        text: [
          'I cristalli rimasti sono ancora sensibili: alla prima luce diventerebbero neri anche loro, e addio disegno.',
          'Il <strong>fissaggio</strong> li scioglie e li porta via. Adesso l’immagine non ha più paura della luce.',
        ],
        task: 'Versa il fissaggio.',
      },
      {
        id: 'stampa',
        title: 'Il contrario del contrario',
        text: [
          'Dove c’era luce adesso è nero: hai fatto un <strong>negativo</strong>.',
          'Per raddrizzare le cose si rifà lo stesso trucco. La luce passa attraverso il negativo e colpisce un foglio pieno di altri cristalli. Dove il negativo è nero, il foglio resta bianco.',
        ],
        task: 'Stampa il tuo disegno.',
      },
    ],
    facts: [
      {
        title: 'Argento vero',
        text: 'Il nero delle foto in bianco e nero è fatto d’argento, lo stesso metallo dei gioielli. I laboratori lo recuperano dal fissaggio usato per riciclarlo.',
      },
      {
        title: 'E i colori?',
        text: 'Le pellicole a colori hanno tre strati di cristalli: uno vede la luce blu, uno la verde, uno la rossa. Li incontrerai da vicino nella lezione 6.',
      },
    ],
    experiment: {
      title: 'Disegna con il Sole',
      materials: ['un cartoncino colorato', 'foglie, chiavi o forbici', 'un davanzale molto soleggiato'],
      steps: [
        'Appoggia gli oggetti sul cartoncino.',
        'Lascialo al sole per qualche giorno, senza spostare niente.',
        'Togli gli oggetti: sotto, il colore è rimasto intenso. Tutto intorno il Sole l’ha schiarito.',
      ],
    },
  },
  {
    slug: 'stanza-rossa',
    chapter: 'sviluppo',
    title: 'La stanza rossa',
    question: 'Come si stampa una foto con le mani?',
    steps: [
      {
        id: 'buio',
        title: 'Buio totale!',
        text: [
          'La pellicola vede tutti i colori, anche il rosso. Per toglierla dal rullino serve il buio più completo: si lavora con le dita, senza vedere niente.',
          'Poi la pellicola si chiude nella <strong>tank</strong>, un barattolo a prova di luce, dove fa il bagno nel rivelatore e nel fissaggio.',
        ],
        task: 'Trova la tank al buio e chiudi il coperchio.',
      },
      {
        id: 'ingranditore',
        title: 'Un proiettore per negativi',
        text: [
          'Per stampare si può accendere la luce rossa: la carta in bianco e nero quasi non la vede.',
          'L’<strong>ingranditore</strong> fa passare la luce attraverso il negativo e proietta la foto sul foglio.',
        ],
        task: 'Tieni premuto per accendere la lampada e conta quattro secondi.',
      },
      {
        id: 'rivelatore',
        title: 'La magia nella bacinella',
        text: [
          'Il foglio sembra ancora bianco, ma tu sai già perché: l’immagine è latente.',
          'Nel rivelatore la foto affiora, prima i neri e poi i grigi. Qui il tempo corre: un tuo secondo ne vale dieci.',
        ],
        task: 'Tira fuori il foglio quando la stampa ti sembra giusta.',
      },
      {
        id: 'bagni',
        title: 'Ferma tutto!',
        text: [
          'Il <strong>bagno d’arresto</strong> blocca il rivelatore. Poi il fissaggio scioglie i cristalli rimasti.',
          'E se accendessi la luce bianca prima di aver finito? Provaci: qui puoi sbagliare quanto vuoi.',
        ],
        task: 'Fai i due bagni nell’ordine giusto.',
      },
      {
        id: 'asciuga',
        title: 'Acqua e mollette',
        text: [
          'L’ultimo bagno è di acqua pulita e porta via tutta la chimica: così la stampa può durare anche cent’anni.',
          'Poi si appende ad asciugare, come una maglietta.',
        ],
        task: 'Sciacqua la stampa, appendila e accendi la luce.',
      },
    ],
    facts: [
      {
        title: 'Pinze, non dita',
        text: 'I liquidi della camera oscura irritano la pelle e hanno un odore forte. Si usano pinze, guanti e una stanza ben arieggiata, sempre insieme a un adulto esperto.',
      },
      {
        title: 'Fare ombra con le mani',
        text: 'Sotto l’ingranditore i fotografi muovono le mani tra la lampada e il foglio. Dove fanno ombra arriva meno luce e la stampa resta più chiara: si chiama mascheratura.',
      },
    ],
    experiment: {
      title: 'Allena le dita al buio',
      materials: ['una benda', 'una matita, un tappo, una moneta, una graffetta, una chiave'],
      steps: [
        'Metti gli oggetti sul tavolo e fatti bendare.',
        'Mettili in fila dal più corto al più lungo, usando solo le dita.',
        'Togli la benda e controlla. È così che si carica la pellicola nella tank!',
      ],
    },
  },
  {
    slug: 'foto-istantanea',
    chapter: 'istantanea',
    title: 'La foto che si sviluppa da sola',
    question: 'Come fa ad apparire in mano tua?',
    steps: [
      {
        id: 'scatta',
        title: 'Clic… bzzz!',
        text: [
          'Una macchina istantanea ha lente, diaframma e otturatore come tutte le altre.',
          'Cambia la pellicola: non è un rullino, è un foglietto che contiene già tutto il laboratorio.',
        ],
        task: 'Scatta! Puoi anche toccare il pulsante rosso sulla macchina.',
      },
      {
        id: 'strati',
        title: 'Un panino di strati',
        text: [
          'Sembra un cartoncino, invece è un panino con più di dieci strati sottilissimi. Qui vedi i più importanti.',
          'C’è chi guarda la luce, chi conserva i colori e chi li riceve.',
        ],
        task: 'Apri il panino e tocca ogni strato.',
      },
      {
        id: 'rulli',
        title: 'La bustina segreta',
        text: [
          'Hai notato che il bordo bianco in basso è più largo? Lì si nasconde una bustina piena di pasta chimica.',
          'Mentre esce, la foto passa tra due <strong>rulli</strong>. La bustina scoppia e la pasta si spalma tra gli strati. Lo sviluppo è cominciato!',
        ],
        task: 'Fai passare tutta la foto tra i rulli.',
      },
      {
        id: 'colori',
        title: 'Tre guardiani per tre luci',
        text: [
          'Uno strato vede solo la luce blu, uno solo la verde, uno solo la rossa. Accanto a ognuno c’è un <strong>colorante</strong>.',
          'Se il guardiano vede la sua luce, trattiene il colorante. Se non la vede, lo lascia salire in superficie. I colori che arrivano si mescolano.',
        ],
        task: 'Prova almeno tre luci diverse e guarda che colore esce.',
      },
      {
        id: 'attesa',
        title: 'Adesso ci vuole pazienza',
        text: [
          'Una foto a colori ha bisogno di 10 o 15 minuti, lontano dalla luce forte. Con il freddo viene pallida e verdina, con il caldo giallo-rossa.',
          'E sventolarla? Non serve a niente. Anzi, può lasciare bolle e macchie.',
        ],
        task: 'Aspetta che la foto sia pronta e mettila nell’album.',
      },
    ],
    facts: [
      {
        title: 'La domanda di Jennifer',
        text: 'Nel 1943 Jennifer, tre anni, chiese al papà perché non poteva vedere subito la foto che le aveva appena fatto. Il papà era l’inventore Edwin Land. Nel 1948 le prime macchine istantanee Polaroid andarono in vendita a Boston e finirono in un giorno.',
      },
      {
        title: 'Una copia sola al mondo',
        text: 'Nella foto istantanea non c’è un negativo da ristampare. Quella che hai in mano è l’unica: se la regali, la regali davvero.',
      },
    ],
    experiment: {
      title: 'Spalma la pasta senza sporcarti',
      materials: ['un sacchetto trasparente con la chiusura', 'due cucchiai di tempera', 'un mattarello'],
      steps: [
        'Metti la tempera in un angolo del sacchetto, fai uscire l’aria e chiudilo bene.',
        'Passa il mattarello partendo dall’angolo con la tempera.',
        'Guarda come il colore si stende in uno strato sottile e uguale: è quello che fanno i rulli.',
      ],
    },
  },
];

export const lessonNumber = (slug: LessonSlug) => LESSONS.findIndex((lesson) => lesson.slug === slug) + 1;
export const chapterOf = (lesson: Lesson) => CHAPTERS.find((chapter) => chapter.id === lesson.chapter)!;
