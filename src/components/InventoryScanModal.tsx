import { useState, useRef, useEffect } from 'react';
import { X, Package, AlertCircle, Check, Camera } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import jsQR from 'jsqr';

interface Product {
  id: string;
  name: string;
  sku: string;
  stock_quantity: number;
}

interface InventoryScanModalProps {
  documentId: string;
  onClose: () => void;
  onProductAdded: (product: Product, actualQuantity: number, notes: string) => void;
  existingItems: Array<{ product_id: string }>;
}

export default function InventoryScanModal({ documentId, onClose, onProductAdded, existingItems }: InventoryScanModalProps) {
  const [scanning, setScanning] = useState(true);
  const [product, setProduct] = useState<Product | null>(null);
  const [actualQuantity, setActualQuantity] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [success, setSuccess] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const [scanningActive, setScanningActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scanIntervalRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (scanning && inputRef.current && !showCamera) {
      inputRef.current.focus();
    }
  }, [scanning, showCamera]);

  useEffect(() => {
    if (scanning && showCamera && videoRef.current && !scanIntervalRef.current) {
      let cancelled = false;

      const tryStartScanning = () => {
        if (cancelled) return;

        if (videoRef.current && videoRef.current.readyState >= 2) {
          startScanning();
        } else {
          setTimeout(tryStartScanning, 100);
        }
      };

      tryStartScanning();

      return () => {
        cancelled = true;
      };
    }
  }, [scanning, showCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const startCamera = async () => {
    try {
      setError('');
      setShowCamera(true);

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'environment',
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      });

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;

        const playVideo = async () => {
          try {
            await videoRef.current?.play();
            setScanningActive(true);
            startScanning();
          } catch (playErr) {
            console.error('Error playing video:', playErr);
            setError('Не удалось запустить видео');
          }
        };

        videoRef.current.onloadedmetadata = playVideo;

        if (videoRef.current.readyState >= 2) {
          playVideo();
        }
      }
    } catch (err) {
      console.error('Error accessing camera:', err);
      setError('Не удалось получить доступ к камере');
      setShowCamera(false);
    }
  };

  const stopCamera = () => {
    if (scanIntervalRef.current) {
      cancelAnimationFrame(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }
    setScanningActive(false);

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setShowCamera(false);
  };

  const extractProductInfoFromUrl = (url: string): { type: 'id' | 'sku', value: string } | null => {
    try {
      const urlObj = new URL(url);

      const productIdParam = urlObj.searchParams.get('product');
      if (productIdParam) {
        return { type: 'id', value: productIdParam };
      }

      const pathSegments = urlObj.pathname.split('/').filter(Boolean);
      const catalogIndex = pathSegments.indexOf('catalog');
      if (catalogIndex !== -1 && catalogIndex < pathSegments.length - 1) {
        return { type: 'sku', value: pathSegments[catalogIndex + 1] };
      }
    } catch (e) {
      console.error('Error parsing URL:', e);
    }
    return null;
  };

  const pauseScanning = () => {
    if (scanIntervalRef.current) {
      cancelAnimationFrame(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }
    setScanningActive(false);
  };

  const startScanning = () => {
    setScanningActive(true);
    const scan = async () => {
      if (!videoRef.current || !canvasRef.current) {
        return;
      }

      const video = videoRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      if (video.readyState === video.HAVE_ENOUGH_DATA && ctx) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'dontInvert',
        });

        if (code && code.data) {
          const qrData = code.data;

          pauseScanning();

          if (qrData.startsWith('http://') || qrData.startsWith('https://')) {
            const productInfo = extractProductInfoFromUrl(qrData);
            if (productInfo) {
              if (productInfo.type === 'id') {
                await findProductById(productInfo.value);
              } else {
                setBarcodeInput(productInfo.value);
                await findProduct(productInfo.value);
              }
              return;
            }
          } else {
            setBarcodeInput(qrData);
            await findProduct(qrData);
            return;
          }
        }
      }

      scanIntervalRef.current = requestAnimationFrame(scan);
    };

    scan();
  };

  const handleBarcodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (barcodeInput.trim()) {
      await findProduct(barcodeInput.trim());
    }
  };

  const findProductById = async (productId: string) => {
    try {
      const { data, error: fetchError } = await apiClient
        .from('products')
        .select('id, name, sku, stock_quantity')
        .eq('id', productId)
        .maybeSingle()
        .execute();

      if (fetchError) {
        console.error('Error fetching product:', fetchError);
        setError('Ошибка при поиске товара');
        return;
      }

      if (!data) {
        setError('❌ Товар не найден');
        setTimeout(() => {
          setError('');
          setBarcodeInput('');
          if (showCamera && streamRef.current) {
            startScanning();
          }
        }, 2500);
        return;
      }

      const alreadyExists = existingItems.some(item => item.product_id === data.id);
      if (alreadyExists) {
        setError('⚠️ Этот товар уже добавлен в документ инвентаризации');
        setTimeout(() => {
          setError('');
          setBarcodeInput('');
          if (showCamera && streamRef.current) {
            startScanning();
          }
        }, 2500);
        return;
      }

      setBarcodeInput(data.sku);
      setProduct(data);
      setActualQuantity(String(data.stock_quantity));
      setScanning(false);
    } catch (err) {
      console.error('Error:', err);
      setError('Ошибка при поиске товара');
    }
  };

  const findProduct = async (skuOrBarcode: string) => {
    try {
      const { data, error: fetchError } = await apiClient
        .from('products')
        .select('id, name, sku, stock_quantity')
        .or(`sku.eq.${skuOrBarcode},barcode.eq.${skuOrBarcode}`)
        .maybeSingle()
        .execute();

      if (fetchError) throw fetchError;

      if (!data) {
        setError('❌ Товар не найден по артикулу или QR-коду');
        setTimeout(() => {
          setError('');
          setBarcodeInput('');
          if (showCamera && streamRef.current) {
            startScanning();
          }
        }, 2500);
        return;
      }

      const alreadyExists = existingItems.some(item => item.product_id === data.id);
      if (alreadyExists) {
        setError('⚠️ Этот товар уже добавлен в документ инвентаризации');
        setTimeout(() => {
          setError('');
          setBarcodeInput('');
          if (showCamera && streamRef.current) {
            startScanning();
          }
        }, 2500);
        return;
      }

      setProduct(data);
      setActualQuantity(String(data.stock_quantity));
      setScanning(false);
    } catch (err) {
      console.error('Error finding product:', err);
      setError('Ошибка при поиске товара');
      setScanning(false);
    }
  };

  const handleSave = async () => {
    if (!product || !actualQuantity) return;

    const qty = parseFloat(actualQuantity);
    if (isNaN(qty) || qty < 0) {
      setError('Введите корректное количество');
      return;
    }

    setSaving(true);
    setError('');

    try {
      onProductAdded(product, qty, notes);

      setSuccess(true);
      setTimeout(async () => {
        setProduct(null);
        setActualQuantity('');
        setNotes('');
        setBarcodeInput('');
        setSuccess(false);
        setError('');
        setScanning(true);

        if (showCamera) {
          stopCamera();
          await startCamera();
        }
      }, 1500);
    } catch (err) {
      console.error('Error saving item:', err);
      setError('Ошибка при сохранении');
    } finally {
      setSaving(false);
    }
  };

  const difference = product && actualQuantity
    ? parseFloat(actualQuantity) - product.stock_quantity
    : 0;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl max-w-md w-full">
        <div className="flex items-center justify-between p-4 sm:p-6 border-b border-gray-200">
          <div>
            <h2 className="text-xl font-bold text-gray-900">
              {success ? 'Товар добавлен!' : scanning ? 'Сканируйте товар' : 'Введите количество'}
            </h2>
            <p className="text-sm text-gray-600 mt-1">
              Отсканировано товаров: {existingItems.length}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-4 sm:p-6">
          {scanning ? (
            <div className="space-y-4">
              {showCamera ? (
                <div className="space-y-4">
                  <div className="relative bg-black rounded-lg overflow-hidden min-h-[300px] flex items-center justify-center">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-auto min-h-[300px] object-cover"
                    />
                    <canvas
                      ref={canvasRef}
                      className="hidden"
                    />
                    {scanningActive && (
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div className="relative w-48 h-48">
                          <div className="absolute inset-0 border-2 border-blue-500 rounded-lg shadow-lg"></div>
                          <div className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-blue-400 rounded-tl-lg"></div>
                          <div className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-blue-400 rounded-tr-lg"></div>
                          <div className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-blue-400 rounded-bl-lg"></div>
                          <div className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-blue-400 rounded-br-lg"></div>
                          <div className="absolute inset-0 flex items-center justify-center">
                            <div className="w-full h-0.5 bg-blue-500 animate-pulse shadow-lg"></div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                  {error && (
                    <div className="bg-amber-50 border-2 border-amber-400 rounded-lg p-4 mb-4">
                      <div className="flex items-start gap-3">
                        <AlertCircle className="w-6 h-6 text-amber-600 flex-shrink-0 mt-0.5" />
                        <div className="flex-1">
                          <p className="text-sm font-semibold text-amber-900 mb-1">{error}</p>
                          <p className="text-xs text-amber-700">Автоматически продолжу через несколько секунд...</p>
                        </div>
                      </div>
                    </div>
                  )}
                  <div className="text-center">
                    <p className="text-sm text-gray-600 mb-2">
                      Наведите камеру на QR-код товара
                    </p>
                    {scanningActive ? (
                      <p className="text-xs text-blue-600 font-medium animate-pulse">
                        Сканирование активно...
                      </p>
                    ) : (
                      <p className="text-xs text-gray-500">
                        Инициализация камеры...
                      </p>
                    )}
                  </div>
                  <button
                    onClick={stopCamera}
                    className="w-full px-4 py-3 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition font-medium"
                  >
                    Закрыть камеру
                  </button>
                </div>
              ) : (
                <form onSubmit={handleBarcodeSubmit} className="space-y-4">
                  <div className="text-center py-4">
                    <Package className="w-16 h-16 text-blue-600 mx-auto mb-4" />
                    <p className="text-gray-600 mb-4">Отсканируйте QR-код товара или введите артикул</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      QR-код / Артикул
                    </label>
                    <input
                      ref={inputRef}
                      type="text"
                      value={barcodeInput}
                      onChange={(e) => setBarcodeInput(e.target.value)}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-lg font-mono"
                      placeholder="Отсканируйте QR или введите артикул..."
                      autoFocus
                    />
                  </div>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={startCamera}
                      className="flex-1 px-4 py-3 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition font-medium flex items-center justify-center gap-2 border border-gray-300"
                    >
                      <Camera className="w-5 h-5" />
                      Включить камеру
                    </button>
                    <button
                      type="submit"
                      disabled={!barcodeInput.trim()}
                      className="flex-1 px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Найти товар
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : error && !product ? (
            <div className="text-center py-8">
              <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
              <p className="text-red-600 font-medium mb-4">{error}</p>
              <button
                onClick={() => {
                  setError('');
                  setBarcodeInput('');
                  setScanning(true);
                }}
                className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
              >
                Попробовать снова
              </button>
            </div>
          ) : success ? (
            <div className="text-center py-12">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Check className="w-10 h-10 text-green-600" />
              </div>
              <p className="text-xl font-bold text-green-600 mb-2">Товар добавлен!</p>
              <p className="text-gray-600">Готов к сканированию следующего товара...</p>
            </div>
          ) : product ? (
            <div className="space-y-4">
              {error && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start gap-2">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-red-800">{error}</p>
                </div>
              )}

              <div className="bg-gray-50 rounded-lg p-4">
                <div className="flex items-center gap-3 mb-2">
                  <Package className="w-6 h-6 text-blue-600" />
                  <h3 className="text-lg font-bold text-gray-900">{product.name}</h3>
                </div>
                <p className="text-sm text-gray-600">Артикул: {product.sku}</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Учётный остаток
                </label>
                <div className="px-4 py-3 bg-gray-50 border border-gray-300 rounded-lg text-gray-900 font-medium">
                  {product.stock_quantity} шт
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Фактическое количество *
                </label>
                <input
                  type="number"
                  value={actualQuantity}
                  onChange={(e) => setActualQuantity(e.target.value)}
                  min="0"
                  step="1"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-lg font-semibold"
                  placeholder="0"
                  autoFocus
                />
              </div>

              {actualQuantity && (
                <div className={`px-4 py-3 rounded-lg ${
                  difference === 0
                    ? 'bg-gray-100 text-gray-800'
                    : difference > 0
                    ? 'bg-green-50 text-green-800 border border-green-200'
                    : 'bg-red-50 text-red-800 border border-red-200'
                }`}>
                  <div className="flex items-center justify-between">
                    <span className="font-medium">Разница:</span>
                    <span className="text-lg font-bold">
                      {difference > 0 ? '+' : ''}{difference} шт
                      {difference > 0 ? ' 🟢' : difference < 0 ? ' 🔴' : ''}
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Примечание (необязательно)
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                  placeholder="Комментарий к расхождению..."
                />
              </div>
            </div>
          ) : null}
        </div>

        {product && !scanning && !success && (
          <div className="flex justify-end gap-3 p-4 sm:p-6 border-t border-gray-200">
            <button
              onClick={onClose}
              className="px-6 py-2.5 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition font-medium"
              disabled={saving}
            >
              Закрыть
            </button>
            <button
              onClick={handleSave}
              disabled={saving || !actualQuantity}
              className="px-6 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {saving ? (
                'Сохранение...'
              ) : (
                <>
                  <Check className="w-5 h-5" />
                  Добавить и продолжить
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
