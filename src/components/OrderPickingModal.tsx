import { useState, useRef, useEffect } from 'react';
import { X, Package, AlertCircle, Check, Camera, Scan, Save, CheckCircle } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { useAuth } from '../contexts/AuthContext';
import jsQR from 'jsqr';

interface OrderItem {
  id: string;
  product_id: string;
  product_name: string;
  product_sku: string;
  quantity: number;
  variant_id?: string | null;
  variant_name?: string | null;
}

interface Product {
  id: string;
  name: string;
  sku: string;
  has_variants: boolean;
}

interface ProductVariant {
  id: string;
  name: string;
  sku: string;
  stock_quantity: number | null;
}

interface ScannedItem {
  product_id: string;
  product_name: string;
  product_sku: string;
  variant_id: string | null;
  variant_name: string | null;
  quantity: number;
  expected_quantity: number;
  available_stock: number;
  status: 'Совпадает' | 'Проверьте количество' | 'Лишний товар' | 'Проверьте модификацию';
}

interface OrderPickingModalProps {
  orderId: string;
  orderNumber: string;
  customerName: string;
  orderItems: OrderItem[];
  onClose: () => void;
  onComplete: () => void;
}

export default function OrderPickingModal({
  orderId,
  orderNumber,
  customerName,
  orderItems,
  onClose,
  onComplete
}: OrderPickingModalProps) {
  console.log('OrderPickingModal opened');
  const { profile } = useAuth();
  const [scanning, setScanning] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const [scanningActive, setScanningActive] = useState(false);
  const [scannedItems, setScannedItems] = useState<ScannedItem[]>([]);
  const [currentProduct, setCurrentProduct] = useState<Product | null>(null);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [quantity, setQuantity] = useState<string>('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scanIntervalRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    loadExistingSession();
    console.log('Initial state - scanning:', scanning, 'currentProduct:', currentProduct);
  }, []);

  useEffect(() => {
    console.log('State changed - scanning:', scanning, 'currentProduct:', currentProduct, 'showCamera:', showCamera);
  }, [scanning, currentProduct, showCamera]);

  useEffect(() => {
    if (scanning && showCamera && videoRef.current && !scanIntervalRef.current) {
      let cancelled = false;

      const tryStartScanning = () => {
        if (cancelled) return;

        if (videoRef.current && videoRef.current.readyState >= 2) {
          startQRScanning();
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

  async function loadExistingSession() {
    try {
      const { data } = await apiClient
        .from('order_picking_sessions')
        .select('*')
        .eq('order_id', orderId)
        .eq('status', 'draft')
        .maybeSingle()
        .execute();

      if (data && data.items) {
        setSessionId(data.id);

        const updatedItems = await Promise.all(
          (data.items as ScannedItem[]).map(async (item) => {
            let availableStock = 0;

            if (item.variant_id) {
              const { data: variantData } = await apiClient
                .from('product_variants')
                .select('stock_quantity')
                .eq('id', item.variant_id)
                .maybeSingle()
                .execute();
              availableStock = variantData?.stock_quantity || 0;
            } else {
              const { data: productData } = await apiClient
                .from('products')
                .select('stock_quantity')
                .eq('id', item.product_id)
                .maybeSingle()
                .execute();
              availableStock = productData?.stock_quantity || 0;
            }

            return {
              ...item,
              available_stock: availableStock
            };
          })
        );

        setScannedItems(updatedItems);
      }
    } catch (error) {
      console.error('Error loading session:', error);
    }
  }

  const startCamera = async () => {
    try {
      console.log('Starting camera...');
      setError('');
      setShowCamera(true);
      setScanning(true);

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'environment',
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      });

      console.log('Camera stream obtained');
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;

        const playVideo = async () => {
          try {
            console.log('Playing video...');
            await videoRef.current?.play();
            console.log('Video playing, starting QR scan');
            setScanningActive(true);
            startQRScanning();
          } catch (playErr) {
            console.error('Error playing video:', playErr);
            setError('Не удалось запустить видео');
          }
        };

        videoRef.current.onloadedmetadata = playVideo;

        if (videoRef.current.readyState >= 2) {
          console.log('Video ready, playing immediately');
          playVideo();
        }
      }
    } catch (err) {
      console.error('Error accessing camera:', err);
      setError('Не удалось получить доступ к камере');
      setShowCamera(false);
      setScanning(false);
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
    setScanning(false);
  };

  const startQRScanning = () => {
    console.log('Starting QR scanning...');

    if (scanIntervalRef.current) {
      console.log('Cancelling previous scan');
      cancelAnimationFrame(scanIntervalRef.current);
    }

    const scan = () => {
      if (!videoRef.current || !canvasRef.current) {
        console.log('Missing video or canvas ref');
        return;
      }

      const video = videoRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');

      if (!ctx || video.readyState !== video.HAVE_ENOUGH_DATA) {
        scanIntervalRef.current = requestAnimationFrame(scan);
        return;
      }

      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height);

      if (code && code.data) {
        console.log('QR Code detected!', code.data);
        handleQRCode(code.data);
        return;
      }

      scanIntervalRef.current = requestAnimationFrame(scan);
    };

    console.log('Starting animation frame');
    scanIntervalRef.current = requestAnimationFrame(scan);
  };

  const extractProductInfoFromUrl = (url: string): { type: 'id' | 'sku', value: string } | null => {
    try {
      const urlObj = new URL(url);
      const productIdParam = urlObj.searchParams.get('product');
      if (productIdParam) {
        return { type: 'id', value: productIdParam };
      }
    } catch (e) {
      return null;
    }
    return null;
  };

  async function handleQRCode(qrData: string) {
    stopCamera();
    setError('');

    const productInfo = extractProductInfoFromUrl(qrData);
    if (!productInfo) {
      setError('QR-код не содержит информацию о товаре');
      return;
    }

    try {
      let query = apiClient.from('products').select('id, name, sku, has_variants');

      if (productInfo.type === 'id') {
        query = query.eq('id', productInfo.value);
      } else {
        query = query.eq('sku', productInfo.value);
      }

      const { data: product } = await query.maybeSingle().execute();

      if (!product) {
        setError('Товар не найден');
        return;
      }

      setCurrentProduct(product);

      if (product.has_variants) {
        const { data: variantsData } = await apiClient
          .from('product_variants')
          .select('id, name, sku, stock_quantity')
          .eq('product_id', product.id)
          .order('sort_order', { ascending: true })
          .execute();

        setVariants(variantsData || []);
      } else {
        setVariants([]);
      }

      setQuantity('1');
    } catch (error) {
      console.error('Error loading product:', error);
      setError('Ошибка при загрузке товара');
    }
  }

  async function handleAddScannedItem() {
    if (!currentProduct || !quantity || parseInt(quantity) <= 0) {
      setError('Укажите корректное количество');
      return;
    }

    if (currentProduct.has_variants && !selectedVariantId) {
      setError('Выберите модификацию товара');
      return;
    }

    const selectedVariant = variants.find(v => v.id === selectedVariantId);
    const scannedQty = parseInt(quantity);

    const orderItem = orderItems.find(oi =>
      oi.product_id === currentProduct.id &&
      (!currentProduct.has_variants || oi.variant_id === selectedVariantId)
    );

    let availableStock = 0;
    if (currentProduct.has_variants && selectedVariantId) {
      const variant = variants.find(v => v.id === selectedVariantId);
      availableStock = variant?.stock_quantity || 0;
    } else {
      const { data: productData } = await apiClient
        .from('products')
        .select('stock_quantity')
        .eq('id', currentProduct.id)
        .maybeSingle()
        .execute();
      availableStock = productData?.stock_quantity || 0;
    }

    let status: ScannedItem['status'];
    const expectedQty = orderItem?.quantity || 0;

    const normalizedOrderVariantId = orderItem?.variant_id || null;
    const normalizedSelectedVariantId = selectedVariantId || null;

    if (!orderItem) {
      status = 'Лишний товар';
    } else if (normalizedOrderVariantId !== normalizedSelectedVariantId) {
      status = 'Проверьте модификацию';
    } else if (scannedQty !== expectedQty) {
      status = 'Проверьте количество';
    } else {
      status = 'Совпадает';
    }

    const newItem: ScannedItem = {
      product_id: currentProduct.id,
      product_name: currentProduct.name,
      product_sku: currentProduct.sku,
      variant_id: selectedVariantId || null,
      variant_name: selectedVariant?.name || null,
      quantity: scannedQty,
      expected_quantity: expectedQty,
      available_stock: availableStock,
      status
    };

    setScannedItems([...scannedItems, newItem]);
    setCurrentProduct(null);
    setVariants([]);
    setSelectedVariantId('');
    setQuantity('');
    setError('');
  }

  async function updateScannedItem(index: number, field: 'quantity' | 'variant_id', value: string | number) {
    const updated = [...scannedItems];
    const item = updated[index];

    if (field === 'quantity') {
      item.quantity = typeof value === 'string' ? parseInt(value) : value;
    } else if (field === 'variant_id') {
      const variant = variants.find(v => v.id === value);
      item.variant_id = value as string;
      item.variant_name = variant?.name || null;
      item.available_stock = variant?.stock_quantity || 0;
    }

    const orderItem = orderItems.find(oi =>
      oi.product_id === item.product_id &&
      (!item.variant_id || oi.variant_id === item.variant_id)
    );

    const normalizedOrderVariantId = orderItem?.variant_id || null;
    const normalizedItemVariantId = item.variant_id || null;

    if (!orderItem) {
      item.status = 'Лишний товар';
    } else if (normalizedOrderVariantId !== normalizedItemVariantId) {
      item.status = 'Проверьте модификацию';
    } else if (item.quantity !== orderItem.quantity) {
      item.status = 'Проверьте количество';
    } else {
      item.status = 'Совпадает';
    }

    setScannedItems(updated);
  }

  function removeScannedItem(index: number) {
    setScannedItems(scannedItems.filter((_, i) => i !== index));
  }

  async function saveDraft() {
    if (!profile?.id) return;

    setSaving(true);
    try {
      const sessionData = {
        order_id: orderId,
        picker_id: profile.id,
        status: 'draft',
        items: scannedItems
      };

      if (sessionId) {
        await apiClient
          .from('order_picking_sessions')
          .update(sessionData)
          .eq('id', sessionId)
          .execute();
      } else {
        const insertResult = await apiClient
          .from('order_picking_sessions')
          .insert(sessionData)
          .execute();

        if (!insertResult.error) {
          const newData = Array.isArray(insertResult.data) ? insertResult.data[0] : insertResult.data;
          if (newData) setSessionId(newData.id);
        }
      }

      alert('Черновик сохранен');
    } catch (error) {
      console.error('Error saving draft:', error);
      alert('Ошибка при сохранении черновика');
    } finally {
      setSaving(false);
    }
  }

  async function completePicking() {
    if (!profile?.id) return;

    const hasErrors = scannedItems.some(item => item.status !== 'Совпадает');
    if (hasErrors) {
      alert('Завершить сборку можно только если все статусы "Совпадает"');
      return;
    }

    const allItemsScanned = orderItems.every(orderItem =>
      scannedItems.some(scanned =>
        scanned.product_id === orderItem.product_id &&
        scanned.variant_id === orderItem.variant_id &&
        scanned.quantity === orderItem.quantity
      )
    );

    if (!allItemsScanned) {
      if (!confirm('Не все товары из заказа отсканированы. Завершить сборку?')) {
        return;
      }
    }

    setSaving(true);
    try {
      const sessionData = {
        order_id: orderId,
        picker_id: profile.id,
        status: 'completed',
        items: scannedItems,
        completed_at: new Date().toISOString()
      };

      if (sessionId) {
        await apiClient
          .from('order_picking_sessions')
          .update(sessionData)
          .eq('id', sessionId)
          .execute();
      } else {
        await apiClient
          .from('order_picking_sessions')
          .insert(sessionData)
          .execute();
      }

      alert('Сборка успешно завершена!');
      onComplete();
      onClose();
    } catch (error) {
      console.error('Error completing picking:', error);
      alert('Ошибка при завершении сборки');
    } finally {
      setSaving(false);
    }
  }

  const allMatch = scannedItems.length > 0 && scannedItems.every(item => item.status === 'Совпадает');

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-6xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Проверить сборку</h2>
            <p className="text-sm text-gray-600 mt-1">
              Заказ #{orderNumber} • {customerName}
            </p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg transition">
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                <h3 className="text-sm font-medium text-gray-900 mb-2">Товары в заказе</h3>
                <div className="space-y-1.5 max-h-[60vh] overflow-y-auto">
                  {orderItems.map((item) => {
                    const isScanned = scannedItems.some(
                      si => si.product_id === item.product_id &&
                      si.variant_id === item.variant_id &&
                      si.status === 'Совпадает'
                    );
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between p-2 rounded-lg ${
                          isScanned ? 'bg-green-100' : 'bg-white'
                        }`}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-xs truncate">{item.product_name}</div>
                          <div className="text-[10px] text-gray-600 truncate">
                            {item.product_sku}
                            {item.variant_name && ` • ${item.variant_name}`}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 ml-2">
                          <span className="text-xs font-semibold whitespace-nowrap">{item.quantity} шт</span>
                          {isScanned && <CheckCircle className="w-4 h-4 text-green-600" />}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {!scanning && !currentProduct && (
                <button
                  onClick={() => {
                    console.log('Scan button clicked');
                    startCamera();
                  }}
                  className="w-full px-6 py-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center justify-center gap-2 text-lg font-semibold"
                >
                  <Scan className="w-6 h-6" />
                  Начать сканирование QR
                </button>
              )}

              {scanning && showCamera && (
                <div className="bg-gray-900 rounded-lg overflow-hidden">
                  <div className="relative">
                    <video
                      ref={videoRef}
                      className="w-full"
                      playsInline
                      muted
                    />
                    <canvas ref={canvasRef} className="hidden" />
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <div className="w-64 h-64 border-4 border-blue-500 rounded-lg"></div>
                    </div>
                  </div>
                  <div className="p-4 bg-gray-800 text-white text-center">
                    <p className="font-medium">Наведите камеру на QR-код товара</p>
                  </div>
                  <button
                    onClick={stopCamera}
                    className="w-full px-4 py-3 bg-red-600 text-white hover:bg-red-700 transition"
                  >
                    Остановить сканирование
                  </button>
                </div>
              )}

              {currentProduct && (
                <div className="bg-white border border-gray-200 rounded-lg p-4">
                  <h3 className="font-semibold text-gray-900 mb-3">Отсканированный товар</h3>
                  <div className="space-y-3">
                    <div>
                      <div className="font-medium">{currentProduct.name}</div>
                      <div className="text-sm text-gray-600">{currentProduct.sku}</div>
                    </div>

                    {currentProduct.has_variants && variants.length > 0 && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Модификация *
                        </label>
                        <select
                          value={selectedVariantId}
                          onChange={(e) => setSelectedVariantId(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                        >
                          <option value="">Выберите модификацию</option>
                          {variants.map(variant => (
                            <option key={variant.id} value={variant.id}>
                              {variant.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Количество *
                      </label>
                      <input
                        type="number"
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                        min="1"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                        autoFocus
                      />
                    </div>

                    {error && (
                      <div className="flex items-center gap-2 text-red-600 text-sm">
                        <AlertCircle className="w-4 h-4" />
                        {error}
                      </div>
                    )}

                    <div className="flex gap-2">
                      <button
                        onClick={handleAddScannedItem}
                        className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition"
                      >
                        Добавить
                      </button>
                      <button
                        onClick={() => {
                          setCurrentProduct(null);
                          setVariants([]);
                          setSelectedVariantId('');
                          setQuantity('');
                          setError('');
                        }}
                        className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition"
                      >
                        Отмена
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div>
              <div className="bg-white border border-gray-200 rounded-lg p-3">
                <h3 className="text-sm font-medium text-gray-900 mb-2">
                  Отсканировано: {scannedItems.length} позиций
                </h3>

                {scannedItems.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    <Package className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                    <p>Отсканируйте товары</p>
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-[60vh] overflow-y-auto">
                    {scannedItems.map((item, index) => (
                      <div
                        key={index}
                        className={`p-2 rounded-lg border ${
                          item.status === 'Совпадает' ? 'bg-green-50 border-green-200' :
                          item.status === 'Проверьте количество' ? 'bg-yellow-50 border-yellow-200' :
                          'bg-red-50 border-red-200'
                        }`}
                      >
                        <div className="flex items-start justify-between mb-1.5">
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-xs truncate">{item.product_name}</div>
                            <div className="text-[10px] text-gray-600 truncate">
                              {item.product_sku}
                              {item.variant_name && ` • ${item.variant_name}`}
                            </div>
                          </div>
                          <button
                            onClick={() => removeScannedItem(index)}
                            className="text-red-600 hover:text-red-800 p-0.5 ml-1"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2 text-xs">
                          <input
                            type="number"
                            value={item.quantity}
                            onChange={(e) => updateScannedItem(index, 'quantity', e.target.value)}
                            className="w-16 px-1.5 py-0.5 border border-gray-300 rounded text-center text-xs"
                            min="1"
                          />
                          <span className="text-gray-600 text-[10px]">из {item.expected_quantity} шт</span>
                        </div>

                        <div className={`mt-1.5 text-[10px] font-semibold ${
                          item.status === 'Совпадает' ? 'text-green-700' :
                          item.status === 'Проверьте количество' ? 'text-yellow-700' :
                          'text-red-700'
                        }`}>
                          {item.status}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-gray-200 p-6 bg-gray-50">
          <div className="flex items-center justify-between gap-4">
            <button
              onClick={saveDraft}
              disabled={saving || scannedItems.length === 0}
              className="px-6 py-3 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              <Save className="w-5 h-5" />
              Сохранить черновик
            </button>

            <button
              onClick={completePicking}
              disabled={saving || !allMatch}
              className="px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 font-semibold"
            >
              <CheckCircle className="w-5 h-5" />
              Завершить сборку
            </button>
          </div>

          {!allMatch && scannedItems.length > 0 && (
            <p className="text-sm text-red-600 mt-2 text-center">
              Для завершения сборки все статусы должны быть "Совпадает"
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
