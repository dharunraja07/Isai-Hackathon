import { useState } from 'react';
import { getArtisanPhoto } from '../../utils/productImages';

export default function ArtisanAvatar({
  artisan,
  className = 'w-10 h-10 rounded-full border border-[#D4A373]',
  textClassName = 'text-xs',
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const photo = getArtisanPhoto(artisan);
  const initial = artisan?.name?.trim()?.charAt(0)?.toUpperCase() || 'A';

  if (photo && !imgFailed) {
    return (
      <img
        src={photo}
        alt={artisan?.name || 'Artisan'}
        onError={() => setImgFailed(true)}
        className={`object-cover shrink-0 ${className}`}
      />
    );
  }

  return (
    <span
      aria-label={artisan?.name || 'Artisan'}
      className={`inline-flex items-center justify-center bg-[#8B4513]/15 text-[#8B4513] font-bold shrink-0 ${textClassName} ${className}`}
    >
      {initial}
    </span>
  );
}
