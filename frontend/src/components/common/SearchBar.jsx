import { Search, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export default function SearchBar({
  value,
  onChange,
  placeholder = 'Search...',
  className = '',
}) {
  const { t } = useTranslation();
  return (
    <div className={`relative ${className}`}>
      <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full pl-9 pr-8 py-2 rounded-xl border border-[#E3D8C8] bg-[#FFFCF5] text-sm text-[#292524] placeholder:text-[#78716C]/70 focus:outline-none focus:ring-2 focus:ring-[#D4A373] focus:border-[#8B4513]"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#292524] cursor-pointer"
          aria-label={t('Clear search')}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
