import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import { en } from './locales/en';

if (!i18n.isInitialized) {
  const instance = i18n;
  instance.use(initReactI18next).init({
    resources: {
      en: { translation: en },
    },
    lng: 'en',
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false,
    },
  });
}

export default i18n;
