// Personalisierung: hier Namen und Glückwunsch anpassen.
// Der Name kann auch per URL gesetzt werden: ?name=Max
const params = new URLSearchParams(location.search);

export const CONFIG = {
  heroName: params.get('name') ?? 'Mathias',
  wife: 'Julia',
  kid1: 'Valentin',
  kid2: 'Luisa',
  /** So nennen die Kinder ihn */
  kidsCall: 'Hati',
  /** Tage Training bis zum 40er */
  days: 16,
  /** Persönliche Nachricht im Finale */
  message: params.get('msg') ?? 'Alles Liebe zum 40er! Auf viele weitere Gipfel und Griffe.',
};
