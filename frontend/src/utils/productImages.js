export const KOTTRAVAI_LOGO = '/assets/brand/kottravai-logo.png';
export const KOTTRAVAI_HERO = '/assets/brand/hero-craft.webp';
export const KOTTRAVAI_COCONUT_FALLBACK = '/assets/brand/coconut-craft.jpg';
export const KOTTRAVAI_HAMPERS_BANNER = '/assets/brand/gift-hampers.webp';
export const KOTTRAVAI_ARTISAN_FALLBACK = '/assets/artisans/regina.jpeg';

const SKU_IMAGE_MAP = {
  'KTV-001': '/assets/products/ktv-001.webp',
  'KTV-002': '/assets/products/ktv-002.png',
  'KTV-003': '/assets/products/ktv-003.png',
  'KTV-004': '/assets/products/ktv-004.png',
  'KTV-005': '/assets/products/ktv-005.png',
  'KTV-006': '/assets/products/ktv-006.png',
  'KTV-007': '/assets/products/ktv-007.png',
  'KTV-008': '/assets/products/ktv-008.jpg',
  'KTV-009': '/assets/products/ktv-009.png',
  'KTV-010': '/assets/products/ktv-010.png',
  'KTV-011': '/assets/products/ktv-011.png',
  'KTV-012': '/assets/products/ktv-012.webp',
  'KTV-013': '/assets/products/ktv-013.webp',
  'KTV-014': '/assets/products/ktv-014.webp',
  'KTV-015': '/assets/products/ktv-015.webp',
  'KTV-016': '/assets/products/ktv-016.webp',
  'KTV-017': '/assets/products/ktv-017.webp',
  'KTV-018': '/assets/products/ktv-018.webp',
  'KTV-019': '/assets/products/ktv-019.webp',
  'KTV-020': '/assets/products/ktv-020.webp',
};

export function getProductImage(product) {
  if (!product) return KOTTRAVAI_COCONUT_FALLBACK;
  if (typeof product === 'string') return product || KOTTRAVAI_COCONUT_FALLBACK;
  if (product.image) return product.image;
  if (product.sku && SKU_IMAGE_MAP[product.sku]) return SKU_IMAGE_MAP[product.sku];
  return KOTTRAVAI_COCONUT_FALLBACK;
}

export function getArtisanPhoto(artisan) {
  if (!artisan) return KOTTRAVAI_ARTISAN_FALLBACK;
  if (artisan.photo) return artisan.photo;
  return KOTTRAVAI_ARTISAN_FALLBACK;
}

export function handleImageError(fallback = KOTTRAVAI_COCONUT_FALLBACK) {
  return (e) => {
    if (e.currentTarget.dataset.fallbackApplied) return;
    e.currentTarget.dataset.fallbackApplied = 'true';
    e.currentTarget.src = fallback;
  };
}
