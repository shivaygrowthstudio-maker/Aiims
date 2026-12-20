export type YoungVoiceId = 'Zephyr' | 'Puck';

let currentUtterance: SpeechSynthesisUtterance | null = null;
let pendingSpeakTimer: number | null = null;
let playbackSeq = 0;

const CUSTOM_VOICE_KEY = 'aiims_custom_male_voice_uri';

export function getSavedVoiceChoice(): YoungVoiceId {
  if (typeof window === 'undefined') return 'Zephyr';
  return window.localStorage.getItem('sahara_young_voice') === 'Puck' ? 'Puck' : 'Zephyr';
}

export function getSavedCustomMaleVoiceURI(): string {
  if (typeof window === 'undefined') return '';
  return window.localStorage.getItem(CUSTOM_VOICE_KEY) || '';
}

export function saveCustomMaleVoiceURI(uri: string) {
  if (typeof window === 'undefined') return;
  try {
    if (uri) window.localStorage.setItem(CUSTOM_VOICE_KEY, uri);
    else window.localStorage.removeItem(CUSTOM_VOICE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function listAvailableHindiVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const voices = window.speechSynthesis.getVoices();
  return voices.filter((v) => {
    const lang = v.lang.toLowerCase().replace('_', '-');
    return lang === 'hi-in' || lang.startsWith('hi');
  });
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

const MALE_HINT =
  /(male|madhur|prabhat|hemant|rishi|arjun|rahul|kunal|dev|hi-in-x-hid|hi-in-x-hie|hi-in-x-hif|hid-local|hie-local|hid-network|hie-network|hid|hie|in-d|in-e|guy|david|mark|daniel|george|ravi)/i;
const FEMALE_HINT =
  /(female|swara|kalpana|lekha|aditi|neerja|priya|kavya|hi-in-x-hia|hi-in-x-hic|hia-local|hic-local|hia-network|hic-network|hia|hic|in-c|in-a|zira|samantha|victoria)/i;

function pickBestHindiVoice(voiceChoice: YoungVoiceId): PickedVoice {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { voice: null, matchedGender: false };
  }
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return { voice: null, matchedGender: false };

  const hindiVoices = listAvailableHindiVoices();
  const wantMale = voiceChoice === 'Puck';
  const hint = wantMale ? MALE_HINT : FEMALE_HINT;

  if (wantMale) {
    const customUri = getSavedCustomMaleVoiceURI();
    if (customUri) {
      const saved = voices.find((v) => v.voiceURI === customUri);
      if (saved) return { voice: saved, matchedGender: true };
    }
  }

  if (hindiVoices.length > 0) {
    const exactMatch = hindiVoices.find((v) => hint.test(`${v.name} ${v.voiceURI}`));
    if (exactMatch) return { voice: exactMatch, matchedGender: true };

    // On Android Chrome, if multiple Hindi voices exist, pick a non-female / alternate voice for male
    if (wantMale && hindiVoices.length > 1) {
      const alt =
        hindiVoices.find((v) => !FEMALE_HINT.test(`${v.name} ${v.voiceURI}`)) || hindiVoices[1];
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
        // Distinct young male pitch & friendly pace.
        // Note: many Android phones only ship 1 female Hindi TTS voice and clamp subtle pitch shifts,
        // so use a noticeably lower pitch fallback AND explain how to enable Google's free Hindi male voice pack.
        utter.pitch = matchedGender ? 0.9 : 0.6;
        utter.rate = matchedGender ? 1.02 : 0.98;
        callbacks?.onVoiceNote?.(
          matchedGender
            ? null
            : 'आपके फ़ोन में अभी केवल 1 हिंदी महिला आवाज़ इंस्टॉल है, इसलिए दोनों बटन महिला जैसे लग सकते हैं। फ़्री असली पुरुष आवाज़ के लिए: फ़ोन Settings → Text-to-speech output → Google (⚙️) → Install voice data → Hindi (India) में दूसरा Voice पैक डाउनलोड करें।',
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
