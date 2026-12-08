import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import ta from './locales/ta.json';

const LANGUAGE_STORAGE_KEY = 'kottravai-language';
const storedLanguage = localStorage.getItem(LANGUAGE_STORAGE_KEY);
const initialLanguage = storedLanguage === 'ta' ? 'ta' : 'en';

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ta: { translation: ta },
  },
  lng: initialLanguage,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnEmptyString: false,
});

i18n.on('languageChanged', (language) => {
  const resolvedLanguage = language.startsWith('ta') ? 'ta' : 'en';
  localStorage.setItem(LANGUAGE_STORAGE_KEY, resolvedLanguage);
  document.documentElement.lang = resolvedLanguage;
});

document.documentElement.lang = initialLanguage;

export default i18n;
