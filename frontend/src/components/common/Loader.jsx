import { useTranslation } from 'react-i18next';

export default function Loader({ label = 'Loading...', fullScreen = false }) {
  const { t } = useTranslation();
  const content = (
    <div className="flex flex-col items-center justify-center gap-3 py-10">
      <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#E3D8C8] border-t-[#8B4513]" />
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
