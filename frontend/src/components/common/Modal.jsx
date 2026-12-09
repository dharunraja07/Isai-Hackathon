import { X } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

export default function Modal({
  isOpen,
  onClose,
  title,
  subtitle = '',
  size = 'md',
  showCloseButton = true,
  children,
}) {
  const { t } = useTranslation();
  useEffect(() => {
    if (!isOpen || !showCloseButton) return;

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        onClose();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, showCloseButton, onClose]);

  if (!isOpen) return null;

  const sizeClasses = {
    sm: 'sm:max-w-md',
    md: 'sm:max-w-xl',
    lg: 'sm:max-w-3xl',
    xl: 'sm:max-w-5xl',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#292524]/45 backdrop-blur-[1px]">
      <div
        className={`w-full ${
          sizeClasses[size] || sizeClasses.md
        } bg-[#FFFCF5] border border-[#E3D8C8] rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[90vh]`}
      >
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#E3D8C8] bg-[#F0E9DC]/55 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-semibold text-[#292524] truncate">{title}</h2>
            {subtitle && <p className="text-xs text-[#78716C] mt-0.5">{subtitle}</p>}
          </div>
          {showCloseButton && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 -mr-1 rounded-xl text-[#78716C] hover:bg-[#E3D8C8]/60 hover:text-[#292524] transition cursor-pointer shrink-0"
              aria-label={t('Close modal')}
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
