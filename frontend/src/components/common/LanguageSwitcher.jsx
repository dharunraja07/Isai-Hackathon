import { useTranslation } from 'react-i18next';

export default function LanguageSwitcher({ className = '' }) {
  const { i18n, t } = useTranslation();
  const language = i18n.resolvedLanguage?.startsWith('ta') ? 'ta' : 'en';

  return (
    <label className={`inline-flex items-center gap-2 ${className}`}>
      <span className="sr-only">{t('Language')}</span>
      <select
        value={language}
        onChange={(event) => i18n.changeLanguage(event.target.value)}
        className="max-w-[120px] px-2 py-1.5 rounded-xl border border-[#E3D8C8] bg-[#FFFCF5] text-xs text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#D4A373] cursor-pointer"
        aria-label={t('Language')}
      >
        <option value="en">{t('English')}</option>
        <option value="ta">{t('தமிழ்')}</option>
      </select>
    </label>
  );
}
