/** Small words that say nothing about which place it is. */
const FILLER = new Set(["the", "of", "and", "de", "da", "do", "dos", "das", "del", "della", "di", "du", "des", "la", "le", "les", "el", "los", "las", "il", "lo", "van", "von", "der", "den", "file", "jpg", "jpeg", "png"]);

function words(s: string): Set<string> {
  const plain = s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  return new Set(plain.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !FILLER.has(w)));
}

/**
 * Whether a photo's or an article's title is about this place. Every word of
 * the place's name has to be in the title, or, when the title is the shorter
 * one, all of its words in the name and at least two of them: "Graça" alone
 * is the neighbourhood, not the viewpoint in it.
 */
export function sameName(place: string, title: string): boolean {
  const a = words(place);
  const b = words(title);
  if (!a.size || !b.size) return false;
  if ([...a].every((w) => b.has(w))) return true;
  return b.size >= 2 && [...b].every((w) => a.has(w));
}
