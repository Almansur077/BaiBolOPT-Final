export function optimizePexelsImage(url: string, width: number = 800, quality: number = 80): string {
  if (!url.includes('pexels.com')) {
    return url;
  }

  try {
    const urlObj = new URL(url);
    urlObj.searchParams.set('auto', 'compress');
    urlObj.searchParams.set('cs', 'tinysrgb');
    urlObj.searchParams.set('w', width.toString());
    urlObj.searchParams.set('h', Math.round(width * 0.75).toString());
    urlObj.searchParams.set('dpr', '1');
    urlObj.searchParams.set('fit', 'crop');

    return urlObj.toString();
  } catch {
    return url;
  }
}

export function optimizeUnsplashImage(url: string, width: number = 800, quality: number = 80): string {
  if (!url.includes('unsplash.com')) {
    return url;
  }

  try {
    const urlObj = new URL(url);
    urlObj.searchParams.set('w', width.toString());
    urlObj.searchParams.set('q', quality.toString());
    urlObj.searchParams.set('fm', 'webp');
    urlObj.searchParams.set('fit', 'crop');

    return urlObj.toString();
  } catch {
    return url;
  }
}

const API_BASE = import.meta.env.VITE_API_URL || '';

/**
 * Проверяет, что URL — наша загрузка с бэкенда (path содержит /uploads/).
 * Внешние стоки (pexels, unsplash) не считаются нашими.
 */
function isBackendUploadUrl(url: string): boolean {
  if (!url || url.includes('pexels.com') || url.includes('unsplash.com')) {
    return false;
  }
  try {
    const pathname = url.startsWith('http') ? new URL(url).pathname : url;
    return pathname.includes('/uploads/');
  } catch {
    return false;
  }
}

/**
 * Возвращает path для API ресайза: "uploads/filename.webp"
 */
function getBackendUploadPath(url: string): string | null {
  if (!isBackendUploadUrl(url)) return null;
  try {
    const pathname = url.startsWith('http') ? new URL(url).pathname : url;
    const normalized = pathname.startsWith('/') ? pathname.slice(1) : pathname;
    return normalized.includes('uploads/') ? normalized : null;
  } catch {
    return null;
  }
}

/**
 * URL сжатого/ресайзнутого изображения с бэкенда (Laravel /api/image).
 */
export function optimizeBackendImageUrl(
  url: string,
  width: number = 800,
  quality: number = 80
): string {
  const path = getBackendUploadPath(url);
  if (!path) return url;
  const params = new URLSearchParams({ path, w: String(width), q: String(quality) });
  return `${API_BASE}/api/image?${params.toString()}`;
}

export function optimizeImageUrl(url: string, width: number = 800, quality: number = 80): string {
  if (url.includes('pexels.com')) {
    return optimizePexelsImage(url, width, quality);
  }

  if (url.includes('unsplash.com')) {
    return optimizeUnsplashImage(url, width, quality);
  }

  if (isBackendUploadUrl(url)) {
    return optimizeBackendImageUrl(url, width, quality);
  }

  return url;
}
