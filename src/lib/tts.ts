/** Text-to-speech with a German voice (Web Speech API). */
let voice: SpeechSynthesisVoice | null = null;

function pickVoice(): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === 'undefined') return null;
  const voices = speechSynthesis.getVoices();
  return (
    voices.find((v) => v.lang === 'de-DE' && /google|enhanced|premium|neural/i.test(v.name)) ??
    voices.find((v) => v.lang === 'de-DE') ??
    voices.find((v) => v.lang?.startsWith('de')) ??
    null
  );
}

if (typeof speechSynthesis !== 'undefined') {
  voice = pickVoice();
  speechSynthesis.addEventListener?.('voiceschanged', () => (voice = pickVoice()));
}

export const ttsAvailable = () => typeof speechSynthesis !== 'undefined';
export const hasGermanVoice = () => !!(voice ?? pickVoice());

export function speak(text: string, rate = 0.9) {
  if (!ttsAvailable() || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'de-DE';
  u.rate = rate;
  const v = voice ?? pickVoice();
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}

/** Text to speak for a word: nouns with their article, notes in brackets removed. */
export function speakableLemma(lemma: string, article: string) {
  const clean = lemma.replace(/\s*\([^)]*\)/g, '').replace(/\s+\/\s+/g, ', ');
  return article && !article.includes('/') ? `${article} ${clean}` : clean;
}
