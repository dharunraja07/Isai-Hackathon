
export const KOTTRAVAI_LOGO = '/assets/brand/kottravai-logo.webp';
export const KOTTRAVAI_HERO = '/assets/brand/hero-craft.webp';
export const KOTTRAVAI_COCONUT_FALLBACK = '/assets/brand/coconut-craft.webp';
export const KOTTRAVAI_HAMPERS_BANNER = '/assets/brand/gift-hampers.webp';
export const KOTTRAVAI_ARTISAN_FALLBACK = '/assets/artisans/regina.webp';
export const DEFAULT_PRODUCT_IMAGE = '/assets/brand/default-image.png';
export const DEFAULT_INVENTORY_IMAGE = '/assets/brand/default-inventory.jpg';

const SKU_IMAGE_MAP = {
  'KTV-001': '/assets/products/ktv-001.webp',
  'KTV-002': '/assets/products/ktv-002.webp',
  'KTV-003': '/assets/products/ktv-003.webp',
  'KTV-004': '/assets/products/ktv-004.webp',
  'KTV-005': '/assets/products/ktv-005.webp',
  'KTV-006': '/assets/products/ktv-006.webp',
  'KTV-007': '/assets/products/ktv-007.webp',
  'KTV-008': '/assets/products/ktv-008.webp',
  'KTV-009': '/assets/products/ktv-009.webp',
  'KTV-010': '/assets/products/ktv-010.webp',
  'KTV-011': '/assets/products/ktv-011.webp',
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

export function getProductImage(product, fallback = DEFAULT_PRODUCT_IMAGE) {
  if (!product) return fallback;
  if (typeof product === 'string') return product || fallback;
  if (product.image) return product.image;
  if (product.sku && SKU_IMAGE_MAP[product.sku]) {
    return SKU_IMAGE_MAP[product.sku];
  }
  return fallback;
}

export function getArtisanPhoto(artisan) {
  if (!artisan) return '';
  if (artisan.photo) return artisan.photo;
  return '';
}

export function handleImageError(fallback = DEFAULT_PRODUCT_IMAGE) {
  return (e) => {
    if (e.currentTarget.dataset.fallbackApplied) return;
    e.currentTarget.dataset.fallbackApplied = 'true';
    e.currentTarget.src = fallback;
  };
}
