import React, { createContext, useContext, useState } from 'react';

export type AppLang = 'hi' | 'en';

export const LANG_LABELS: Record<AppLang, string> = {
  hi: 'हिंदी',
  en: 'English',
};

const DICTIONARY = {
  hi: {
    brand: 'AIIMS HOSPITAL',
    patientMode: 'पेशेंट / महाराज जी मोड',
    caregiverMode: 'केयरगिवर एडमिन मोड',
    patientNav: 'पेशेंट मोड',
    caregiverNav: 'केयरगिवर डैशबोर्ड',
    signIn: 'साइन-इन',
    logout: 'लॉगआउट',
    sosAriaLabel: 'आपातकालीन मदद',
    sosButtonText: 'SOS मदद',
    sosHoldText: 'दबाए रखें...',
    tabOverview: 'ओवरव्यू',
    tabMeds: 'दवाइयाँ',
    tabOcr: 'प्रिस्क्रिप्शन AI',
    tabDoctors: 'डॉक्टर व अपॉइंटमेंट',
    tabDiet: 'डाइट व प्रोफ़ाइल',
    tabSettings: 'SOS व नंबर सेटिंग्स',
    tabSos: 'SOS अलर्ट',
    addToGoogleCal: 'Google Calendar',
    downloadIcs: '.ics डाउनलोड',
    editBtn: 'एडिट करें',
    saveBtn: 'सेव करें',
    cancelBtn: 'रद्द करें',
    approveActivate: 'स्वीकार करें और दवाइयाँ लागू करें',
    rejectBtn: 'अस्वीकार करें',
    encryptedNote: 'AES-256 एन्क्रिप्टेड स्टोरेज में सुरक्षित',
    languageLabel: 'भाषा',
  },
  en: {
    brand: 'AIIMS HOSPITAL',
    patientMode: 'Patient Mode',
    caregiverMode: 'Caregiver Admin',
    patientNav: 'Patient',
    caregiverNav: 'Dashboard',
    signIn: 'Sign In',
    logout: 'Sign Out',
    sosAriaLabel: 'आपातकालीन मदद',
    sosButtonText: 'SOS Help',
    sosHoldText: 'Hold...',
    tabOverview: 'Overview',
    tabMeds: 'Medications',
    tabOcr: 'Prescription AI',
    tabDoctors: 'Doctors & Visits',
    tabDiet: 'Diet & Profile',
    tabSettings: 'SOS & Numbers',
    tabSos: 'SOS Alerts',
    addToGoogleCal: 'Google Calendar',
    downloadIcs: 'Download .ics',
    editBtn: 'Edit',
    saveBtn: 'Save',
    cancelBtn: 'Cancel',
    approveActivate: 'Approve & Activate',
    rejectBtn: 'Reject',
    encryptedNote: 'Protected in AES-256 encrypted storage',
    languageLabel: 'Language',
  },
} as const;

export type TranslationKeys = keyof typeof DICTIONARY.hi;

interface I18nContextValue {
  lang: AppLang;
  setLang: (lang: AppLang) => void;
  t: (key: TranslationKeys) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'hi',
  setLang: () => {},
  t: (key) => DICTIONARY.hi[key],
});

const LANG_STORAGE_KEY = 'sahara_care_lang_v1';

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLang>(() => {
    if (typeof window === 'undefined') return 'hi';
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    return saved === 'en' || saved === 'hi' ? saved : 'hi';
  });

  const setLang = (next: AppLang) => {
    setLangState(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    }
  };

  const t = (key: TranslationKeys): string => DICTIONARY[lang][key] || DICTIONARY.hi[key];

  return (
    <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>
  );
};

export function useLanguage() {
  return useContext(I18nContext);
}
