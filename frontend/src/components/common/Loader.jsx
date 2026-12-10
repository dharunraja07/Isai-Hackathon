import { useTranslation } from 'react-i18next';
import { KOTTRAVAI_LOGO } from '../../utils/productImages';

export default function Loader({ label = 'Loading...', fullScreen = false }) {
  const { t } = useTranslation();
  const ringSize = fullScreen
    ? 'h-20 w-20 md:h-32 md:w-32'
    : 'h-14 w-14 md:h-20 md:w-20';
  const innerSize = fullScreen
    ? 'h-16 w-16 md:h-28 md:w-28'
    : 'h-11 w-11 md:h-16 md:w-16';
  const logoSize = fullScreen
    ? 'h-11 w-11 md:h-20 md:w-20'
    : 'h-7 w-7 md:h-11 md:w-11';

  const content = (
    <div
      className="flex flex-col items-center justify-center gap-4 py-10"
      role="status"
      aria-live="polite"
    >
      <div className={`relative flex items-center justify-center ${ringSize}`}>
        <div className="absolute inset-0 animate-spin rounded-full border-[3px] md:border-4 border-[#E3D8C8] border-t-[#8B4513]" />
        <div className={`flex items-center justify-center rounded-full bg-[#FFFCF5] shadow-xs ${innerSize}`}>
          <img
            src={KOTTRAVAI_LOGO}
            alt="Kottravai"
            className={`animate-pulse object-contain ${logoSize}`}
          />
        </div>
      </div>
      <p className="text-sm md:text-base font-medium text-[#78716C]">{t(label)}</p>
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
