import { useTranslation } from 'react-i18next';
import { KOTTRAVAI_LOGO } from '../../utils/productImages';

export default function Loader({ label = 'Loading...', fullScreen = false }) {
  const { t } = useTranslation();
  const content = (
    <div
      className="flex flex-col items-center justify-center gap-3 py-10"
      role="status"
      aria-live="polite"
    >
      <div className="relative flex h-14 w-14 items-center justify-center">
        <div className="absolute inset-0 animate-spin rounded-full border-[3px] border-[#E3D8C8] border-t-[#8B4513]" />
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FFFCF5] shadow-xs">
          <img
            src={KOTTRAVAI_LOGO}
            alt="Kottravai"
            className="h-7 w-7 animate-pulse object-contain"
          />
        </div>
      </div>
      <p className="text-sm font-medium text-[#78716C]">{t(label)}</p>
    </div>
  );

  if (fullScreen) {
    return (
      <div className="min-h-screen bg-[#F5F0E6] flex items-center justify-center p-4">
        {content}
      </div>
    );
  }

  return content;
}
