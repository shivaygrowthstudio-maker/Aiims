export type YoungVoiceId = 'Zephyr' | 'Puck';

let currentUtterance: SpeechSynthesisUtterance | null = null;
let pendingSpeakTimer: number | null = null;
let playbackSeq = 0;

export function getSavedVoiceChoice(): YoungVoiceId {
  if (typeof window === 'undefined') return 'Zephyr';
  return window.localStorage.getItem('sahara_young_voice') === 'Puck' ? 'Puck' : 'Zephyr';
}

export function stopAllSpeech() {
  playbackSeq += 1;
  if (pendingSpeakTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(pendingSpeakTimer);
    pendingSpeakTimer = null;
  }
  currentUtterance = null;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      window.speechSynthesis.cancel();
    }
  }
}

/**
 * Call synchronously inside a user tap/click handler on mobile Chrome/iOS Safari
 * so speechSynthesis stays unlocked after async AI text replies.
 */
export function unlockSpeechOutput() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.resume();
    window.speechSynthesis.getVoices();
  } catch {
    // ignore
  }
}

interface PickedVoice {
  voice: SpeechSynthesisVoice | null;
  matchedGender: boolean;
}

const MALE_HINT = /(male|madhur|prabhat|hemant|rishi|arjun|rahul|kunal|dev|hid|hie|in-d|in-e|guy|david|mark|daniel|george|ravi)/i;
const FEMALE_HINT = /(female|swara|kalpana|lekha|aditi|neerja|priya|kavya|hia|hic|in-c|in-a|zira|samantha|victoria)/i;

function pickBestHindiVoice(voiceChoice: YoungVoiceId): PickedVoice {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { voice: null, matchedGender: false };
  }
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return { voice: null, matchedGender: false };

  const hindiVoices = voices.filter((v) => {
    const lang = v.lang.toLowerCase().replace('_', '-');
    return lang === 'hi-in' || lang.startsWith('hi');
  });

  const wantMale = voiceChoice === 'Puck';
  const hint = wantMale ? MALE_HINT : FEMALE_HINT;

  if (hindiVoices.length > 0) {
    const exactMatch = hindiVoices.find((v) => hint.test(`${v.name} ${v.voiceURI}`));
    if (exactMatch) return { voice: exactMatch, matchedGender: true };

    // On Android Chrome, if multiple Hindi voices exist, try picking a distinct voice index for male
    if (wantMale && hindiVoices.length > 1) {
      const alt = hindiVoices.find((v) => !FEMALE_HINT.test(`${v.name} ${v.voiceURI}`)) || hindiVoices[1];
      return { voice: alt, matchedGender: true };
    }
    return { voice: hindiVoices[0], matchedGender: !wantMale && hindiVoices.length === 1 };
  }

  // Fallback to Indian English or any available voice with matching gender hint
  const indianVoices = voices.filter((v) => v.lang.toLowerCase().includes('in'));
  if (indianVoices.length > 0) {
    const match = indianVoices.find((v) => hint.test(`${v.name} ${v.voiceURI}`));
    return { voice: match || indianVoices[0], matchedGender: Boolean(match) };
  }

  return { voice: voices[0] || null, matchedGender: false };
}

export async function speakHindi(
  text: string,
  callbacks?: {
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (err: string) => void;
    onVoiceNote?: (note: string | null) => void;
  },
  voice?: YoungVoiceId,
): Promise<void> {
  const chosenVoice = voice || getSavedVoiceChoice();
  const wasSpeaking =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    (window.speechSynthesis.speaking || window.speechSynthesis.pending);

  stopAllSpeech();
  const seq = playbackSeq;

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    callbacks?.onError?.('आपके ब्राउज़र में आवाज़ सपोर्ट उपलब्ध नहीं है।');
    callbacks?.onEnd?.();
    return;
  }

  callbacks?.onStart?.();

  const runSpeak = () => {
    if (seq !== playbackSeq) return;
    try {
      window.speechSynthesis.resume();
      const utter = new SpeechSynthesisUtterance(text);
      currentUtterance = utter;
      utter.lang = 'hi-IN';
      utter.volume = 1;

      const { voice: selected, matchedGender } = pickBestHindiVoice(chosenVoice);
      if (selected) {
        utter.voice = selected;
        utter.lang = selected.lang || 'hi-IN';
      }

      if (chosenVoice === 'Puck') {
        // Distinct young male pitch & brisk friendly pace (deeper pitch shift if only female voice exists)
        utter.pitch = matchedGender ? 0.92 : 0.72;
        utter.rate = 1.02;
        callbacks?.onVoiceNote?.(
          matchedGender
            ? null
            : 'फ़ोन में अलग हिंदी पुरुष आवाज़ नहीं मिली — युवा पुरुष टोन (कम पिच) लागू की गई है।',
        );
      } else {
        utter.pitch = 1.18;
        utter.rate = 1.06;
        callbacks?.onVoiceNote?.(null);
      }

      const done = () => {
        if (seq === playbackSeq) {
          if (currentUtterance === utter) currentUtterance = null;
          callbacks?.onEnd?.();
        }
      };
      utter.onend = done;
      utter.onerror = (ev) => {
        if (ev.error !== 'interrupted' && ev.error !== 'canceled') {
          callbacks?.onError?.('फ़ोन की आवाज़ चलाने में समस्या आई। कृपया वॉल्यूम जांचकर दोबारा टैप करें।');
        }
        done();
      };
      window.speechSynthesis.speak(utter);
    } catch {
      callbacks?.onError?.('आवाज़ चलाने में समस्या आई।');
      callbacks?.onEnd?.();
    }
  };

  // Chrome Android drops speak() when called synchronously in the same tick as cancel()
  if (wasSpeaking) {
    pendingSpeakTimer = window.setTimeout(() => {
      pendingSpeakTimer = null;
      runSpeak();
    }, 60);
  } else {
    runSpeak();
  }
}

export interface SpeechRecognitionResultEvent {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
      };
    };
  };
}

export interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

export function createHindiRecognition(): BrowserSpeechRecognition | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) return null;
  const rec = new Ctor();
  rec.lang = 'hi-IN';
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  return rec;
}
