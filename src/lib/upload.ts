import imageCompression from 'browser-image-compression';

const API_URL = import.meta.env.VITE_API_URL || '';

async function convertToWebP(file: File): Promise<File> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Failed to get canvas context'));
          return;
        }
        ctx.drawImage(img, 0, 0);
        canvas.toBlob((blob) => {
          if (!blob) {
            reject(new Error('Failed to convert to WebP'));
            return;
          }
          const webpFile = new File([blob], file.name.replace(/\.(jpg|jpeg|png)$/i, '.webp'), {
            type: 'image/webp'
          });
          resolve(webpFile);
        }, 'image/webp', 0.85);
      };
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

async function createThumbnail(file: File, maxWidth: number = 300): Promise<File> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ratio = img.width / img.height;
        canvas.width = maxWidth;
        canvas.height = maxWidth / ratio;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Failed to get canvas context'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
          if (!blob) {
            reject(new Error('Failed to create thumbnail'));
            return;
          }
          const thumbFile = new File([blob], 'thumb_' + file.name, {
            type: 'image/webp'
          });
          resolve(thumbFile);
        }, 'image/webp', 0.8);
      };
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export async function uploadImage(file: File, path?: string): Promise<string | null> {
  try {
    // Проверяем авторизацию ДО загрузки
    const sessionData = localStorage.getItem('session');
    if (!sessionData) {
      alert('Вы не авторизованы. Пожалуйста, войдите в систему для загрузки изображений.');
      console.error('Upload failed: No session in localStorage');
      return null;
    }

    let token: string | null = null;
    try {
      const session = JSON.parse(sessionData);
      token = session.access_token;
      if (!token) {
        alert('Сессия повреждена. Пожалуйста, войдите заново.');
        console.error('Upload failed: No access_token in session');
        return null;
      }
    } catch (e) {
      alert('Ошибка сессии. Пожалуйста, войдите заново.');
      console.error('Upload failed: Cannot parse session', e);
      return null;
    }

    const compressionOptions = {
      maxSizeMB: 1,
      maxWidthOrHeight: 1920,
      useWebWorker: true,
      fileType: 'image/webp'
    };

    let processedFile = file;

    if (file.type.startsWith('image/')) {
      processedFile = await imageCompression(file, compressionOptions);

      if (!file.type.includes('webp')) {
        processedFile = await convertToWebP(processedFile);
      }
    }

    const fileName = path || `${Math.random().toString(36).substring(2)}-${Date.now()}.webp`;

    const formData = new FormData();
    formData.append('file', processedFile, fileName);

    const headers: HeadersInit = {
      'Authorization': `Bearer ${token}`
    };

    console.log('Upload: Starting upload with token');

    const response = await fetch(`${API_URL}/api/upload`, {
      method: 'POST',
      headers,
      body: formData,
      credentials: 'include'
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Upload error:', errorText);
      if (response.status === 401) {
        alert('Сессия истекла. Пожалуйста, войдите заново.');
      }
      return null;
    }

    const result = await response.json();

    try {
      const thumbnail = await createThumbnail(processedFile);
      const thumbFormData = new FormData();
      thumbFormData.append('file', thumbnail, `thumb_${fileName}`);
      await fetch(`${API_URL}/api/upload`, {
        method: 'POST',
        headers,
        body: thumbFormData,
        credentials: 'include'
      });
    } catch (thumbError) {
      console.warn('Failed to create thumbnail:', thumbError);
    }

    return result.url;
  } catch (error) {
    console.error('Error uploading image:', error);
    return null;
  }
}

export async function uploadImageFromDataUrl(dataUrl: string, fileName?: string): Promise<string | null> {
  try {
    const response = await fetch(dataUrl);
    const blob = await response.blob();
    const file = new File([blob], fileName || `image-${Date.now()}.jpg`, { type: 'image/jpeg' });
    return await uploadImage(file);
  } catch (error) {
    console.error('Error converting data URL to file:', error);
    return null;
  }
}

export async function deleteImage(url: string): Promise<boolean> {
  try {
    const fileName = url.split('/uploads/').pop();
    if (!fileName) return false;

    const sessionData = localStorage.getItem('session');
    if (!sessionData) {
      console.error('Delete failed: No session');
      return false;
    }

    let token: string | null = null;
    try {
      const session = JSON.parse(sessionData);
      token = session.access_token;
      if (!token) {
        console.error('Delete failed: No access_token');
        return false;
      }
    } catch (e) {
      console.error('Delete failed: Cannot parse session', e);
      return false;
    }

    const headers: HeadersInit = {
      'Authorization': `Bearer ${token}`
    };

    const response = await fetch(`${API_URL}/api/upload/${encodeURIComponent(fileName)}`, {
      method: 'DELETE',
      headers,
      credentials: 'include'
    });

    if (!response.ok) {
      console.error('Delete error:', await response.text());
      return false;
    }

    return true;
  } catch (error) {
    console.error('Error deleting image:', error);
    return false;
  }
}
