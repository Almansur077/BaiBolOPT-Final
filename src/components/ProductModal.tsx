import React, { useState, useEffect, useRef } from 'react';
import { X, Plus, Trash2, Image as ImageIcon, Camera, Sparkles, HelpCircle, Upload, Loader2 } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { useStore } from '../contexts/StoreContext';
import { useCurrency } from '../hooks/useCurrency';
import { Database } from '../lib/database.types';
import { uploadImage, uploadImageFromDataUrl } from '../lib/upload';
import { generateProductDescription, generateProductImage } from '../lib/gemini';
import ConfirmModal from './ConfirmModal';
import { Product, Category, Brand } from '../types';

type ProductVariant = Database['public']['Tables']['product_variants']['Row'];
type ProductImage = Database['public']['Tables']['product_images']['Row'];

interface VariantForm {
  id?: string;
  name: string;
  sku: string;
  price_adjustment: number;
  stock_quantity: number;
}

interface ImageForm {
  id?: string;
  image_url: string;
}

interface ProductModalProps {
  product: Product | null;
  categories: Category[];
  brands: Brand[];
  onClose: () => void;
  onSaved: () => void;
}

export default function ProductModal({
  product,
  categories,
  brands,
  onClose,
  onSaved,
}: ProductModalProps) {
  const { store } = useStore();
  const currency = useCurrency();
  const [formData, setFormData] = useState({
    sku: '',
    name: '',
    description: '',
    price: 0,
    cost_price: 0,
    category_id: '',
    brand_id: '',
    image_url: '',
    instagram_url: '',
    social_media_type: null as 'instagram' | 'youtube' | null,
    package_type: 'unit' as 'unit' | 'package' | 'line' | 'box',
    package_quantity: 1,
    line_quantity: 1,
    box_quantity: 1,
    min_quantity: 1,
    stock_quantity: 0,
    discount_percent: 0,
    badge: '' as '' | 'hit' | 'new' | 'sale',
    is_active: true,
    has_variants: false,
    track_inventory_by_variant: false,
  });
  const [variants, setVariants] = useState<VariantForm[]>([]);
  const [images, setImages] = useState<ImageForm[]>([]);
  const [loading, setLoading] = useState(false);
  const [skuError, setSkuError] = useState('');
  const [nameError, setNameError] = useState('');
  const [showCamera, setShowCamera] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [generatingDescription, setGeneratingDescription] = useState(false);
  const [generatingImage, setGeneratingImage] = useState(false);
  const [showConfirmSaveModal, setShowConfirmSaveModal] = useState(false);
  const [errorModal, setErrorModal] = useState<{ isOpen: boolean; message: string }>({ isOpen: false, message: '' });
  const [confirmModal, setConfirmModal] = useState<{ isOpen: boolean; message: string; onConfirm: () => void }>({ isOpen: false, message: '', onConfirm: () => {} });
  const [activeTab, setActiveTab] = useState<'description' | 'images' | 'prices' | 'stock' | 'variants'>('description');
  const [priceInput, setPriceInput] = useState('');
  const [discountInput, setDiscountInput] = useState('');
  const [costPriceInput, setCostPriceInput] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (product) {
      setPriceInput(product.price != null ? String(product.price) : '');
      setDiscountInput(product.discount_percent != null ? String(product.discount_percent) : '');
      setCostPriceInput(product.cost_price != null ? String(product.cost_price) : '');
      setFormData({
        sku: product.sku,
        name: product.name,
        description: product.description || '',
        price: product.price,
        cost_price: product.cost_price || 0,
        category_id: product.category_id || '',
        brand_id: product.brand_id || '',
        image_url: product.image_url || '',
        instagram_url: product.instagram_url || '',
        social_media_type: product.social_media_type || null,
        package_type: product.package_type || 'unit',
        package_quantity: product.package_quantity || 1,
        line_quantity: product.line_quantity || 1,
        box_quantity: product.box_quantity || 1,
        min_quantity: product.min_quantity,
        stock_quantity: product.stock_quantity,
        discount_percent: product.discount_percent,
        badge: product.badge || '',
        is_active: product.is_active,
        has_variants: product.has_variants,
        track_inventory_by_variant: product.track_inventory_by_variant,
      });
      loadVariantsAndImages(product.id);
    } else {
      setPriceInput('');
      setDiscountInput('');
      setCostPriceInput('');
    }
  }, [product]);

  useEffect(() => {
    if (product) {
    }
  }, [product?.id]);

  useEffect(() => {
    return () => {
      // Сброс состояния модальных окон при размонтировании компонента
      setShowConfirmSaveModal(false);
      setErrorModal({ isOpen: false, message: '' });
      setConfirmModal({ isOpen: false, message: '', onConfirm: () => {} });
    };
  }, []);

  async function loadVariantsAndImages(productId: string) {
    try {
      const [variantsData, imagesData] = await Promise.all([
        apiClient.from('product_variants').select('*').eq('product_id', productId).order('sort_order', { ascending: true }).execute(),
        apiClient.from('product_images').select('*').eq('product_id', productId).order('sort_order', { ascending: true }).execute(),
      ]);

      if (variantsData.data) {
        setVariants(variantsData.data.map(v => ({
          id: v.id,
          name: v.name,
          sku: v.sku,
          price_adjustment: v.price_adjustment,
          stock_quantity: v.stock_quantity,
        })));
      }

      if (imagesData.data) {
        setImages(imagesData.data.map(img => ({
          id: img.id,
          image_url: img.image_url,
        })));
      }
    } catch (error) {
      console.error('Error loading variants and images:', error);
    }
  }

  useEffect(() => {
    return () => {
      if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
      }
    };
  }, [cameraStream]);


  async function generateUniqueSKU() {
    if (!store?.id) return;

    try {
      // Получаем префикс из категории или используем SKU по умолчанию
      let prefix = 'SKU'; // По умолчанию для товаров без категории
      if (formData.category_id) {
        const category = categories.find(cat => cat.id === formData.category_id);
        if (category?.prefix) {
          prefix = category.prefix;
        }
      }

      // Находим максимальный номер для этого префикса
      const { data: existingProducts, error: fetchError } = await apiClient
        .from('products')
        .select('sku')
        .eq('store_id', store.id)
        .like('sku', `${prefix}%`)
        .execute();

      if (fetchError) {
        if (fetchError.message?.includes('Failed to fetch') || fetchError.code === 'PGRST301') {
          setSkuError('Нет соединения с сервером. Проверьте интернет-соединение.');
          return;
        }
        throw fetchError;
      }

      // Извлекаем номера из существующих артикулов
      let maxNumber = 0;
      if (existingProducts && existingProducts.length > 0) {
        const numbers = existingProducts
          .map(p => {
            // Извлекаем число из артикула (например, ELEC001 -> 1, SKU123 -> 123)
            const match = p.sku.match(new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\d+)$`));
            return match ? parseInt(match[1], 10) : 0;
          })
          .filter(n => !isNaN(n) && n > 0);
        
        if (numbers.length > 0) {
          maxNumber = Math.max(...numbers);
        }
      }

      // Генерируем следующий номер
      let newNumber = maxNumber + 1;
      let newSku = `${prefix}${newNumber.toString().padStart(3, '0')}`;
      let isUnique = false;
      let attempts = 0;

      // Проверяем уникальность и увеличиваем номер, если нужно
      while (!isUnique && attempts < 100) {
        const { data, error } = await apiClient
          .from('products')
          .select('id')
          .eq('store_id', store.id)
          .eq('sku', newSku)
          .maybeSingle()
          .execute();

        if (error) {
          if (error.message?.includes('Failed to fetch') || error.code === 'PGRST301') {
            setSkuError('Нет соединения с сервером. Проверьте интернет-соединение.');
            return;
          }
          throw error;
        }

        if (!data) {
          isUnique = true;
        } else {
          // Если артикул существует, пробуем следующий номер
          newNumber++;
          newSku = `${prefix}${newNumber.toString().padStart(3, '0')}`;
        }

        attempts++;
      }

      if (isUnique) {
        setFormData({ ...formData, sku: newSku });
        setSkuError('');
      } else {
        setSkuError('Не удалось сгенерировать уникальный артикул. Попробуйте еще раз.');
      }
    } catch (error) {
      console.error('Error generating SKU:', error);
      setSkuError('Ошибка при генерации артикула. Попробуйте позже.');
    }
  }

  async function checkSkuUniqueness(sku: string) {
    if (!store?.id || !sku) return;

    try {
      const query = apiClient
        .from('products')
        .select('id')
        .eq('store_id', store.id)
        .eq('sku', sku);

      if (product?.id) {
        query.neq('id', product.id);
      }

      const { data, error } = await query.maybeSingle().execute();

      if (error) {
        if (error.message?.includes('Failed to fetch')) {
          setSkuError('');
          return;
        }
        throw error;
      }

      if (data) {
        setSkuError('Этот артикул уже используется');
      } else {
        setSkuError('');
      }
    } catch (error: any) {
      console.error('Error checking SKU:', error);
      if (!error.message?.includes('Failed to fetch')) {
        setSkuError('');
      }
    }
  }

  async function checkNameUniqueness(name: string) {
    if (!store?.id || !name.trim()) return;

    try {
      const query = apiClient
        .from('products')
        .select('id')
        .eq('store_id', store.id)
        .eq('name', name.trim());

      if (product?.id) {
        query.neq('id', product.id);
      }

      const { data, error } = await query.maybeSingle().execute();

      if (error) {
        if (error.message?.includes('Failed to fetch')) {
          setNameError('');
          return;
        }
        throw error;
      }

      if (data) {
        setNameError('Товар с таким названием уже существует');
      } else {
        setNameError('');
      }
    } catch (error: any) {
      console.error('Error checking name:', error);
      if (!error.message?.includes('Failed to fetch')) {
        setNameError('');
      }
    }
  }


  async function startCamera() {
    try {
      setShowCamera(true);

      await new Promise(resolve => setTimeout(resolve, 100));

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'environment',
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        }
      });

      setCameraStream(stream);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;

        videoRef.current.onloadedmetadata = () => {
          videoRef.current?.play().catch(err => {
            console.error('Error playing video:', err);
          });
        };
      }
    } catch (error) {
      console.error('Error accessing camera:', error);
      setShowCamera(false);
      if (error instanceof Error) {
        setErrorModal({ isOpen: true, message: `Не удалось получить доступ к камере: ${error.message}` });
      } else {
        setErrorModal({ isOpen: true, message: 'Не удалось получить доступ к камере. Проверьте разрешения браузера.' });
      }
    }
  }

  function stopCamera() {
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop());
      setCameraStream(null);
    }
    setShowCamera(false);
  }

  async function capturePhoto() {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    stopCamera();

    setLoading(true);
    const uploadedUrl = await uploadImageFromDataUrl(dataUrl, `camera-${Date.now()}.jpg`);
    setLoading(false);

    if (uploadedUrl) {
      setFormData({ ...formData, image_url: uploadedUrl });
    } else {
      setErrorModal({ isOpen: true, message: 'Ошибка при загрузке фото' });
    }
  }


  async function handleMainImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorModal({ isOpen: true, message: 'Пожалуйста, выберите изображение' });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setErrorModal({ isOpen: true, message: 'Размер файла не должен превышать 5MB' });
      return;
    }

    setLoading(true);
    const uploadedUrl = await uploadImage(file);
    setLoading(false);

    if (uploadedUrl) {
      setFormData({ ...formData, image_url: uploadedUrl });
    } else {
      setErrorModal({ isOpen: true, message: 'Ошибка при загрузке изображения' });
    }
  }

  async function handleGenerateDescription() {
    if (!formData.name.trim()) {
      setErrorModal({ isOpen: true, message: 'Сначала заполните название товара' });
      return;
    }

    if (!store?.groq_api_key) {
      setErrorModal({ isOpen: true, message: 'API ключ Gemini не настроен. Перейдите в Настройки → AI интеграция' });
      return;
    }

    setGeneratingDescription(true);
    try {
      const selectedBrand = brands.find(b => b.id === formData.brand_id);
      const selectedCategory = categories.find(c => c.id === formData.category_id);
      // AI описание через gemini-2.0-flash-lite: Thinking не поддерживается, без лишних токенов
      const description = await generateProductDescription(
        store.groq_api_key,
        formData.name,
        selectedBrand?.name,
        selectedCategory?.name,
        'gemini-2.0-flash-lite'
      );
      const trimmedDescription = description.substring(0, 250);
      setFormData({ ...formData, description: trimmedDescription });
    } catch (error) {
      console.error('Error generating description:', error);
      setErrorModal({ isOpen: true, message: 'Ошибка при генерации описания: ' + (error as Error).message });
    } finally {
      setGeneratingDescription(false);
    }
  }

  async function handleGenerateImage() {
    if (!formData.name.trim()) {
      setErrorModal({ isOpen: true, message: 'Сначала заполните название товара' });
      return;
    }

    if (!store?.groq_api_key) {
      setErrorModal({ isOpen: true, message: 'API ключ Gemini не настроен. Перейдите в Настройки → AI интеграция' });
      return;
    }

    setGeneratingImage(true);
    try {
      const category = categories.find(cat => cat.id === formData.category_id);
      const categoryName = category?.name || undefined;
      const brand = brands.find(b => b.id === formData.brand_id);
      const brandName = brand?.name || undefined;
      
      const imageUrl = await generateProductImage(
        store.groq_api_key,
        formData.name,
        categoryName,
        formData.description || undefined,
        brandName
      );

      if (imageUrl) {
        setFormData({ ...formData, image_url: imageUrl });
      } else {
        setErrorModal({ isOpen: true, message: 'Не удалось найти подходящее изображение. Попробуйте указать более подробное описание товара.' });
      }
    } catch (error) {
      console.error('Error generating image:', error);
      setErrorModal({ isOpen: true, message: 'Ошибка при поиске изображения: ' + (error as Error).message });
    } finally {
      setGeneratingImage(false);
    }
  }


  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!store?.id) {
      return;
    }

    if (skuError) {
      setErrorModal({ isOpen: true, message: 'Пожалуйста, исправьте ошибку артикула перед сохранением' });
      return;
    }

    if (nameError) {
      setErrorModal({ isOpen: true, message: 'Пожалуйста, исправьте ошибку названия перед сохранением' });
      return;
    }

    await checkNameUniqueness(formData.name);
    if (nameError) {
      setErrorModal({ isOpen: true, message: 'Товар с таким названием уже существует' });
      return;
    }

    if (formData.has_variants && variants.length === 0) {
      setErrorModal({ isOpen: true, message: 'Пожалуйста, добавьте хотя бы один вариант товара или снимите галочку "У товара есть варианты"' });
      return;
    }

    const hasEmptyVariants = formData.has_variants && variants.some(v => !v.name.trim() || !v.sku.trim());
    if (hasEmptyVariants) {
      setErrorModal({ isOpen: true, message: 'Пожалуйста, заполните название и артикул для всех вариантов товара' });
      return;
    }

    const priceNum = parseFloat(priceInput);
    if (priceInput.trim() === '' || isNaN(priceNum) || priceNum < 0) {
      setErrorModal({ isOpen: true, message: 'Укажите цену продажи' });
      return;
    }

    const costPriceNum = parseFloat(costPriceInput);
    if (!isNaN(costPriceNum) && costPriceNum > 0 && costPriceNum > priceNum) {
      setErrorModal({ isOpen: true, message: 'Себестоимость не может быть выше цены продажи' });
      return;
    }

    setShowConfirmSaveModal(true);
    return;
  }

  async function handleConfirmSave() {
    setShowConfirmSaveModal(false);
    if (!store?.id) {
      setErrorModal({ isOpen: true, message: 'Магазин не выбран. Войдите в систему или выберите магазин.' });
      return;
    }

    const priceNum = parseFloat(priceInput) || 0;
    const costPriceNum = parseFloat(costPriceInput) || 0;
    if (costPriceNum > 0 && costPriceNum > priceNum) {
      setErrorModal({ isOpen: true, message: 'Себестоимость не может быть выше цены продажи' });
      return;
    }

    setLoading(true);
    try {
      const { stock_quantity: _omitStock, ...formDataWithoutStock } = formData;
      const data = {
        ...formDataWithoutStock,
        store_id: store.id,
        category_id: formData.category_id || null,
        brand_id: formData.brand_id || null,
        badge: formData.badge || null,
        price: parseFloat(priceInput) || 0,
        discount_percent: parseInt(discountInput, 10) || 0,
        cost_price: parseFloat(costPriceInput) || 0,
      };

      let productId = product?.id;

      if (product) {
        const result = await apiClient
          .from('products')
          .update(data)
          .eq('id', product.id)
          .execute();
        const { data: updateData, error } = result;
        if (error) {
          console.error('[ProductModal] Error updating product:', error);
          throw error;
        }
      } else {
        const insertResult = await apiClient
          .from('products')
          .insert(data)
          .execute();
        if (insertResult.error) {
          console.error('Error creating product:', insertResult.error);
          throw insertResult.error;
        }
        const newProduct = Array.isArray(insertResult.data) ? insertResult.data[0] : insertResult.data;
        if (!newProduct) throw new Error('Failed to create product');
        productId = newProduct.id;
      }

      if (productId) {
        await saveVariants(productId);
        await saveImages(productId);
      }

      onSaved();
    } catch (error) {
      console.error('[ProductModal] Error saving product:', error);
      const errorMessage = error instanceof Error ? error.message : (typeof error === 'object' && error !== null && 'message' in error ? String(error.message) : 'Ошибка при сохранении товара');
      setErrorModal({ isOpen: true, message: `Ошибка при сохранении товара: ${errorMessage}` });
    } finally {
      setLoading(false);
    }
  }

  async function saveVariants(productId: string) {
    if (!formData.has_variants || variants.length === 0) {
      if (product?.id) {
        // Удаляем все варианты по одному (api поддерживает только DELETE по id)
        const { data: existingVariants } = await apiClient
          .from('product_variants')
          .select('id')
          .eq('product_id', productId)
          .execute();
        if (existingVariants && Array.isArray(existingVariants)) {
          for (const v of existingVariants) {
            await apiClient.from('product_variants').delete().eq('id', v.id).execute();
          }
        }
      }
      return;
    }

    const existingIds = variants.filter(v => v.id).map(v => v.id);
    if (product?.id && existingIds.length > 0) {
      // Удаляем варианты, которых нет в текущем списке (api поддерживает только DELETE по id)
      const { data: allVariants } = await apiClient
        .from('product_variants')
        .select('id')
        .eq('product_id', productId)
        .execute();
      if (allVariants && Array.isArray(allVariants)) {
        const idsToDelete = allVariants
          .filter((v: { id: string }) => !existingIds.includes(v.id))
          .map((v: { id: string }) => v.id);
        for (const id of idsToDelete) {
          await apiClient.from('product_variants').delete().eq('id', id).execute();
        }
      }
    }

    for (let i = 0; i < variants.length; i++) {
      const variant = variants[i];
      const { stock_quantity: _omitVariantStock, ...variantRest } = variant;
      const variantData = {
        product_id: productId,
        name: variantRest.name,
        sku: variantRest.sku,
        price_adjustment: variantRest.price_adjustment,
        sort_order: i,
      };

      if (variant.id) {
        await apiClient.from('product_variants').update(variantData).eq('id', variant.id).execute();
      } else {
        await apiClient.from('product_variants').insert(variantData).execute();
      }
    }
  }

  async function saveImages(productId: string) {
    if (images.length === 0) {
      if (product?.id) {
        // Удаляем все изображения по одному (api поддерживает только DELETE по id)
        const { data: existingImages } = await apiClient
          .from('product_images')
          .select('id')
          .eq('product_id', productId)
          .execute();
        if (existingImages && Array.isArray(existingImages)) {
          for (const img of existingImages) {
            await apiClient.from('product_images').delete().eq('id', img.id).execute();
          }
        }
      }
      return;
    }

    const existingIds = images.filter(img => img.id).map(img => img.id);
    if (product?.id && existingIds.length > 0) {
      // Удаляем изображения, которых нет в текущем списке (api поддерживает только DELETE по id)
      const { data: allImages } = await apiClient
        .from('product_images')
        .select('id')
        .eq('product_id', productId)
        .execute();
      if (allImages && Array.isArray(allImages)) {
        const idsToDelete = allImages
          .filter((img: { id: string }) => !existingIds.includes(img.id))
          .map((img: { id: string }) => img.id);
        for (const id of idsToDelete) {
          await apiClient.from('product_images').delete().eq('id', id).execute();
        }
      }
    }

    for (let i = 0; i < images.length; i++) {
      const image = images[i];
      const imageData = {
        product_id: productId,
        image_url: image.image_url,
        sort_order: i,
      };

      if (image.id) {
        await apiClient.from('product_images').update(imageData).eq('id', image.id).execute();
      } else {
        await apiClient.from('product_images').insert(imageData).execute();
      }
    }
  }

  function addVariant() {
    setVariants([...variants, { name: '', sku: '', price_adjustment: 0, stock_quantity: 0 }]);
  }

  function updateVariant(index: number, field: keyof VariantForm, value: any) {
    const newVariants = [...variants];
    newVariants[index] = { ...newVariants[index], [field]: value };
    setVariants(newVariants);

    if (field === 'stock_quantity' && formData.track_inventory_by_variant) {
      const totalStock = newVariants.reduce((sum, v) => sum + (v.stock_quantity || 0), 0);
      setFormData({ ...formData, stock_quantity: totalStock });
    }
  }

  function handleTrackInventoryToggle(checked: boolean) {
    if (checked && variants.length > 0 && formData.stock_quantity > 0) {
      setConfirmModal({
        isOpen: true,
        message: `Текущий остаток: ${formData.stock_quantity} шт.\n\nРаспределить остаток поровну между ${variants.length} вариант(ами)?`,
        onConfirm: () => {
          const stockPerVariant = Math.floor(formData.stock_quantity / variants.length);
          const remainder = formData.stock_quantity % variants.length;

          const updatedVariants = variants.map((v, index) => ({
            ...v,
            stock_quantity: stockPerVariant + (index === 0 ? remainder : 0),
          }));
          setVariants(updatedVariants);
          setFormData({ ...formData, track_inventory_by_variant: true });
          setConfirmModal({ isOpen: false, message: '', onConfirm: () => {} });
        },
      });
      return;
    }

    if (!checked && variants.some(v => v.stock_quantity > 0)) {
      setConfirmModal({
        isOpen: true,
        message: 'При отключении учета остатков по вариантам, остатки вариантов будут проигнорированы.\n\nПродолжить?',
        onConfirm: () => {
          setFormData({ ...formData, track_inventory_by_variant: false });
          setConfirmModal({ isOpen: false, message: '', onConfirm: () => {} });
        },
      });
      return;
    }

    setFormData({ ...formData, track_inventory_by_variant: checked });
  }

  function removeVariant(index: number) {
    setVariants(variants.filter((_, i) => i !== index));
  }

  function addImage() {
    setImages([...images, { image_url: '' }]);
  }

  async function handleSliderImageUpload(e: React.ChangeEvent<HTMLInputElement>, index: number) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorModal({ isOpen: true, message: 'Пожалуйста, выберите изображение' });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setErrorModal({ isOpen: true, message: 'Размер файла не должен превышать 5MB' });
      return;
    }

    setLoading(true);
    const uploadedUrl = await uploadImage(file);
    setLoading(false);

    if (uploadedUrl) {
      updateImage(index, uploadedUrl);
    } else {
      setErrorModal({ isOpen: true, message: 'Ошибка при загрузке изображения' });
    }
  }

  function updateImage(index: number, url: string) {
    const newImages = [...images];
    newImages[index] = { ...newImages[index], image_url: url };
    setImages(newImages);
  }

  function removeImage(index: number) {
    setImages(images.filter((_, i) => i !== index));
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <h2 className="text-xl font-bold text-gray-900">
            {product ? 'Редактировать товар' : 'Добавить товар'}
          </h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Основные поля вне вкладок */}
          <div className="space-y-4 pb-4 border-b border-gray-200">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Артикул *
                </label>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <input
                      type="text"
                      required
                      value={formData.sku}
                      onChange={(e) => {
                        setFormData({ ...formData, sku: e.target.value });
                        setSkuError('');
                      }}
                      onBlur={(e) => checkSkuUniqueness(e.target.value)}
                      className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none ${
                        skuError ? 'border-red-300' : 'border-gray-300'
                      }`}
                      placeholder="Введите артикул"
                    />
                    {skuError && (
                      <p className="mt-1 text-xs text-red-600">{skuError}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={generateUniqueSKU}
                    disabled={!formData.category_id}
                    className="px-3 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition flex items-center gap-1 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                    title={formData.category_id ? "Автогенерация уникального артикула с префиксом категории" : "Выберите категорию для автогенерации артикула"}
                  >
                    <Sparkles className="w-4 h-4" />
                    Авто
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Категория
                </label>
                <select
                  value={formData.category_id}
                  onChange={(e) => setFormData({ ...formData, category_id: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                >
                  <option value="">Без категории</option>
                  {categories
                    .filter(cat => !cat.parent_id)
                    .map((parentCat) => (
                      <React.Fragment key={parentCat.id}>
                        <option value={parentCat.id}>
                          {parentCat.name}
                        </option>
                        {categories
                          .filter(cat => cat.parent_id === parentCat.id)
                          .map((subCat) => (
                            <option key={subCat.id} value={subCat.id}>
                              → {subCat.name}
                            </option>
                          ))}
                      </React.Fragment>
                    ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Бренд
              </label>
              <select
                value={formData.brand_id}
                onChange={(e) => setFormData({ ...formData, brand_id: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
              >
                <option value="">Без бренда</option>
                {brands
                  .sort((a, b) => a.sort_order - b.sort_order)
                  .map((brand) => (
                    <option key={brand.id} value={brand.id}>
                      {brand.name}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Название *
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={formData.name}
                onChange={(e) => {
                  setFormData({ ...formData, name: e.target.value });
                  setNameError('');
                }}
                onBlur={(e) => checkNameUniqueness(e.target.value)}
                className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none ${
                  nameError ? 'border-red-300' : 'border-gray-300'
                }`}
              />
              <div className="text-xs text-gray-500 mt-1">
                {formData.name.length}/100 символов
              </div>
              {nameError && (
                <p className="mt-1 text-xs text-red-600">{nameError}</p>
              )}
            </div>
          </div>

          {/* Вкладки */}
          <div className="border-b border-gray-200 bg-gray-50 rounded-t-lg">
            <div className="flex gap-1 overflow-x-auto px-2 py-2">
              <button
                type="button"
                onClick={() => setActiveTab('description')}
                className={`px-5 py-2.5 text-sm font-semibold transition-all whitespace-nowrap rounded-lg border-2 -mb-px ${
                  activeTab === 'description'
                    ? 'border-green-500 border-b-green-500 border-b-4 bg-white text-green-700 shadow-md ring-2 ring-green-200 ring-offset-1 ring-offset-gray-50'
                    : 'border-transparent text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                }`}
              >
                Описание
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('images')}
                className={`px-5 py-2.5 text-sm font-semibold transition-all whitespace-nowrap rounded-lg border-2 -mb-px ${
                  activeTab === 'images'
                    ? 'border-green-500 border-b-green-500 border-b-4 bg-white text-green-700 shadow-md ring-2 ring-green-200 ring-offset-1 ring-offset-gray-50'
                    : 'border-transparent text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                }`}
              >
                Изображения
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('prices')}
                className={`px-5 py-2.5 text-sm font-semibold transition-all whitespace-nowrap rounded-lg border-2 -mb-px ${
                  activeTab === 'prices'
                    ? 'border-green-500 border-b-green-500 border-b-4 bg-white text-green-700 shadow-md ring-2 ring-green-200 ring-offset-1 ring-offset-gray-50'
                    : 'border-transparent text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                }`}
              >
                Цены
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('stock')}
                className={`px-5 py-2.5 text-sm font-semibold transition-all whitespace-nowrap rounded-lg border-2 -mb-px ${
                  activeTab === 'stock'
                    ? 'border-green-500 border-b-green-500 border-b-4 bg-white text-green-700 shadow-md ring-2 ring-green-200 ring-offset-1 ring-offset-gray-50'
                    : 'border-transparent text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                }`}
              >
                Остатки
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('variants')}
                className={`px-5 py-2.5 text-sm font-semibold transition-all whitespace-nowrap rounded-lg border-2 -mb-px ${
                  activeTab === 'variants'
                    ? 'border-green-500 border-b-green-500 border-b-4 bg-white text-green-700 shadow-md ring-2 ring-green-200 ring-offset-1 ring-offset-gray-50'
                    : 'border-transparent text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                }`}
              >
                Модификации
              </button>
            </div>
          </div>

          {/* Содержимое вкладок */}
          <div className="min-h-[400px]">
            {/* Вкладка: Описание */}
            {activeTab === 'description' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Описание
                  </label>
                  <textarea
                    maxLength={500}
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    rows={3}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                  />
                  <div className="flex items-center justify-between mt-1 relative z-0">
                    <div className="text-xs text-gray-500">
                      {formData.description.length}/500 символов
                    </div>
                    <button
                      type="button"
                      onClick={handleGenerateDescription}
                      disabled={!formData.name.trim() || generatingDescription}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-gradient-to-r from-purple-600 to-pink-600 rounded-lg hover:from-purple-700 hover:to-pink-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all relative z-10 whitespace-nowrap"
                    >
                      {generatingDescription ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin flex-shrink-0" />
                          <span>Генерация...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5 flex-shrink-0" />
                          <span>AI описание</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Тип ссылки на социальную сеть
                  </label>
                  <select
                    value={formData.social_media_type || ''}
                    onChange={(e) => setFormData({ ...formData, social_media_type: e.target.value as 'instagram' | 'youtube' | null || null })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                  >
                    <option value="">Не выбрано</option>
                    <option value="instagram">Instagram</option>
                    <option value="youtube">YouTube</option>
                  </select>
                </div>

                {formData.social_media_type && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      {formData.social_media_type === 'instagram' ? 'Ссылка на Instagram пост/рилс' : 'Ссылка на YouTube видео'}
                    </label>
                    <input
                      type="url"
                      value={formData.instagram_url}
                      onChange={(e) => setFormData({ ...formData, instagram_url: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                      placeholder={formData.social_media_type === 'instagram' ? 'https://instagram.com/p/...' : 'https://youtube.com/watch?v=...'}
                    />
                    <div className="text-xs text-gray-500 mt-1">
                      Клиенты смогут перейти по ссылке для просмотра {formData.social_media_type === 'instagram' ? 'видео или фото товара' : 'видео товара'}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Мин. количество
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={formData.min_quantity}
                      onChange={(e) =>
                        setFormData({ ...formData, min_quantity: parseInt(e.target.value) })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                    />
                    <div className="text-xs text-gray-500 mt-1">
                      Минимальное количество, которое клиент может заказать
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Стикер
                    </label>
                    <select
                      value={formData.badge}
                      onChange={(e) =>
                        setFormData({ ...formData, badge: e.target.value as any })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                    >
                      <option value="">Нет</option>
                      <option value="hit">Хит</option>
                      <option value="new">Новинка</option>
                      <option value="sale">Акция</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-3 p-4 bg-blue-50 rounded-lg border border-blue-200">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="sold_in_packages"
                      checked={formData.package_type !== 'unit'}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setFormData({
                            ...formData,
                            package_type: 'package',
                            has_variants: false,
                            track_inventory_by_variant: false
                          });
                          setVariants([]);
                        } else {
                          setFormData({
                            ...formData,
                            package_type: 'unit',
                            package_quantity: 1,
                            line_quantity: 1,
                            box_quantity: 1
                          });
                        }
                      }}
                      className="w-4 h-4 text-blue-600 rounded focus:ring-2 focus:ring-blue-500"
                    />
                    <label htmlFor="sold_in_packages" className="text-sm font-medium text-gray-900">
                      Продается только упаковками
                    </label>
                  </div>

                  {formData.package_type !== 'unit' && (
                    <div className="space-y-3 pt-3 border-t border-blue-200">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          Тип упаковки
                        </label>
                        <select
                          value={formData.package_type}
                          onChange={(e) => setFormData({ ...formData, package_type: e.target.value as any })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none text-sm"
                        >
                          <option value="package">Упаковками</option>
                          <option value="line">Линиями</option>
                          <option value="box">Коробками</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          Штук в одной {formData.package_type === 'package' ? 'упаковке' : formData.package_type === 'line' ? 'линии' : 'коробке'}
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={formData.package_quantity}
                          onChange={(e) => setFormData({ ...formData, package_quantity: parseInt(e.target.value) || 1 })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none text-sm"
                        />
                      </div>

                      <div className="text-xs text-gray-600 bg-white p-2 rounded border border-blue-100">
                        <p>Клиенты будут заказывать {formData.package_type === 'package' ? 'упаковками' : formData.package_type === 'line' ? 'линиями' : 'коробками'} по {formData.package_quantity} шт</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Вкладка: Изображения */}
            {activeTab === 'images' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Основное изображение
                  </label>
                  <div className="flex gap-2 mb-2">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleMainImageUpload}
                      className="hidden"
                      id="main-image-upload"
                    />
                    <label
                      htmlFor="main-image-upload"
                      className="flex-1 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                      Загрузить фото
                    </label>
                    <button
                      type="button"
                      onClick={startCamera}
                      className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition flex items-center gap-2"
                    >
                      <Camera className="w-4 h-4" />
                      Камера
                    </button>
                    <button
                      type="button"
                      onClick={handleGenerateImage}
                      disabled={!formData.name.trim() || generatingImage}
                      className="px-4 py-2 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-lg hover:from-purple-700 hover:to-pink-700 transition flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {generatingImage ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Поиск...
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4" />
                          AI изображение
                        </>
                      )}
                    </button>
                  </div>
                  <input
                    type="text"
                    value={formData.image_url}
                    onChange={(e) => setFormData({ ...formData, image_url: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none text-sm"
                    placeholder="Или введите URL изображения"
                  />
                  {formData.image_url && (
                    <div className="mt-2">
                      <img
                        src={formData.image_url}
                        alt="Preview"
                        className="w-32 h-32 object-cover rounded-lg border border-gray-300"
                        onError={(e) => {
                          e.currentTarget.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="100" height="100"%3E%3Crect fill="%23f0f0f0" width="100" height="100"/%3E%3Ctext fill="%23999" x="50%25" y="50%25" dominant-baseline="middle" text-anchor="middle"%3EНет фото%3C/text%3E%3C/svg%3E';
                        }}
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-3 p-4 bg-gray-50 rounded-lg">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-medium text-gray-700">Дополнительные изображения товара</label>
                    <button
                      type="button"
                      onClick={addImage}
                      className="text-blue-600 hover:text-blue-700 text-sm font-medium flex items-center gap-1"
                    >
                      <Plus className="w-4 h-4" />
                      Добавить
                    </button>
                  </div>
                  {images.length === 0 ? (
                    <p className="text-sm text-gray-500">Добавьте изображения для слайдера товара</p>
                  ) : (
                    <div className="space-y-3">
                      {images.map((image, index) => (
                        <div key={index} className="space-y-2">
                          <div className="flex gap-2">
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleSliderImageUpload(e, index)}
                              className="hidden"
                              id={`slider-image-${index}`}
                            />
                            <label
                              htmlFor={`slider-image-${index}`}
                              className="px-3 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition flex items-center gap-2 cursor-pointer text-sm"
                            >
                              <Upload className="w-4 h-4" />
                              Загрузить
                            </label>
                            <input
                              type="url"
                              value={image.image_url}
                              onChange={(e) => updateImage(index, e.target.value)}
                              placeholder="Или введите URL"
                              className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none text-sm"
                            />
                            <button
                              type="button"
                              onClick={() => removeImage(index)}
                              className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                          {image.image_url && (
                            <img
                              src={image.image_url}
                              alt={`Slide ${index + 1}`}
                              className="w-24 h-24 object-cover rounded-lg border border-gray-300"
                              onError={(e) => {
                                e.currentTarget.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="100" height="100"%3E%3Crect fill="%23f0f0f0" width="100" height="100"/%3E%3Ctext fill="%23999" x="50%25" y="50%25" dominant-baseline="middle" text-anchor="middle"%3EОшибка%3C/text%3E%3C/svg%3E';
                              }}
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Вкладка: Цены */}
            {activeTab === 'prices' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Цена продажи ({currency.symbol}) *
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      step="1"
                      value={priceInput}
                      onChange={(e) => setPriceInput(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Скидка (%)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      value={discountInput}
                      onChange={(e) => setDiscountInput(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Себестоимость ({currency.symbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={costPriceInput}
                    onChange={(e) => setCostPriceInput(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                    placeholder="0"
                  />
                  <div className="text-xs text-gray-500 mt-1">
                    Используется для расчета маржи в отчетах
                  </div>
                </div>
              </div>
            )}

            {/* Вкладка: Остатки — только для отображения, редактирование через поступление/корректировку/инвентаризацию */}
            {activeTab === 'stock' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                    Остаток
                    {formData.has_variants && formData.track_inventory_by_variant && (
                      <span className="text-xs text-blue-600 font-normal">
                        (сумма вариантов)
                      </span>
                    )}
                  </label>
                  <div className="w-full px-3 py-2 border border-gray-200 rounded-lg bg-gray-50 text-gray-700">
                    {formData.stock_quantity}
                  </div>
                  <div className="text-xs text-gray-500 mt-1">
                    Остатки в каталоге только для просмотра. Изменяйте через Поступление, Корректировку или Инвентаризацию.
                  </div>
                </div>
              </div>
            )}

            {/* Вкладка: Модификации */}
            {activeTab === 'variants' && (
              <div className="space-y-4">
                {formData.package_type === 'unit' ? (
                  <>
                    <div className="space-y-3 p-4 bg-blue-50 rounded-lg border border-blue-200">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            id="has_variants"
                            checked={formData.has_variants}
                            onChange={(e) => setFormData({ ...formData, has_variants: e.target.checked })}
                            className="w-4 h-4 text-blue-600 rounded focus:ring-2 focus:ring-primary-500"
                          />
                          <label htmlFor="has_variants" className="text-sm font-medium text-gray-900">
                            У товара есть варианты (цвета, размеры и т.д.)
                          </label>
                        </div>
                        <div className="group relative">
                          <HelpCircle className="w-4 h-4 text-gray-400 cursor-help" />
                          <div className="hidden group-hover:block absolute right-0 top-6 w-72 p-3 bg-gray-900 text-white text-xs rounded-lg shadow-lg z-10">
                            <p className="font-semibold mb-2">Варианты товара</p>
                            <p className="mb-2">Используйте варианты, если товар имеет разные модификации:</p>
                            <ul className="list-disc list-inside space-y-1">
                              <li>Цвета: Красный, Синий, Зеленый</li>
                              <li>Размеры: S, M, L, XL</li>
                              <li>Объем: 100мл, 250мл, 500мл</li>
                              <li>Комплектация: Базовая, Расширенная</li>
                            </ul>
                            <p className="mt-2">Каждый вариант может иметь свою цену и остаток.</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {formData.has_variants ? (
                      <>
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            id="track_inventory_by_variant"
                            checked={formData.track_inventory_by_variant}
                            onChange={(e) => handleTrackInventoryToggle(e.target.checked)}
                            className="w-4 h-4 text-blue-600 rounded focus:ring-2 focus:ring-primary-500"
                          />
                          <label htmlFor="track_inventory_by_variant" className="text-sm font-medium text-gray-700">
                            Вести учет остатков отдельно по каждому варианту
                          </label>
                        </div>
                        {formData.track_inventory_by_variant && (
                          <div className="text-sm text-amber-600 bg-amber-50 p-3 rounded-lg flex items-start gap-2">
                            <HelpCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                            <div>
                              <p className="font-medium">Учет по вариантам включен</p>
                              <p className="text-xs mt-1">
                                Общий остаток товара будет автоматически рассчитываться как сумма остатков всех вариантов.
                                Редактируйте остатки в каждом варианте ниже.
                              </p>
                            </div>
                          </div>
                        )}

                        <div className="mt-4">
                          <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2">
                              <label className="text-sm font-medium text-gray-900">Варианты товара</label>
                              <div className="group relative">
                                <HelpCircle className="w-3 h-3 text-gray-400 cursor-help" />
                                <div className="hidden group-hover:block absolute left-0 top-5 w-64 p-2 bg-gray-900 text-white text-xs rounded-lg shadow-lg z-10">
                                  <p><strong>Название:</strong> Красный, S, 100мл</p>
                                  <p><strong>Артикул:</strong> Уникальный код варианта</p>
                                  <p><strong>± к цене:</strong> +500 или -200</p>
                                  <p><strong>Остаток:</strong> Количество на складе</p>
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={addVariant}
                              className="text-blue-600 hover:text-blue-700 text-sm font-medium flex items-center gap-1"
                            >
                              <Plus className="w-4 h-4" />
                              Добавить вариант
                            </button>
                          </div>

                          {variants.length === 0 ? (
                            <div className="bg-white p-3 rounded-lg border border-gray-200">
                              <p className="text-sm text-gray-600 mb-2">Добавьте варианты товара</p>
                              <div className="text-xs text-gray-500 space-y-1">
                                <p><strong>Примеры:</strong></p>
                                <p>• Цвета: "Красный", "Синий", "Белый"</p>
                                <p>• Размеры: "S", "M", "L", "XL"</p>
                                <p>• Объем: "100мл", "250мл", "500мл"</p>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-3">
                              {variants.map((variant, index) => (
                                <div key={index} className="bg-white p-4 rounded-lg border border-gray-200 relative">
                                  <button
                                    type="button"
                                    onClick={() => removeVariant(index)}
                                    className="absolute top-3 right-3 p-1.5 text-red-600 hover:bg-red-50 rounded transition"
                                    title="Удалить модификацию"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                  <div className="grid grid-cols-2 gap-3 mb-3 pr-10">
                                    <div>
                                      <label className="block text-xs font-medium text-gray-700 mb-1">
                                        Название варианта *
                                      </label>
                                      <input
                                        type="text"
                                        required
                                        value={variant.name}
                                        onChange={(e) => updateVariant(index, 'name', e.target.value)}
                                        placeholder="напр. Красный, S, 100мл"
                                        className="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-xs font-medium text-gray-700 mb-1">
                                        Артикул варианта *
                                      </label>
                                      <div className="flex gap-1">
                                        <input
                                          type="text"
                                          required
                                          value={variant.sku}
                                          onChange={(e) => updateVariant(index, 'sku', e.target.value)}
                                          placeholder="PROD-01"
                                          className="flex-1 px-3 py-2 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const baseSku = formData.sku || 'SKU';
                                            const suffix = (index + 1).toString().padStart(2, '0');
                                            updateVariant(index, 'sku', `${baseSku}-${suffix}`);
                                          }}
                                          className="px-2 py-2 bg-gray-100 hover:bg-gray-200 rounded text-xs transition flex items-center gap-1"
                                          title="Автогенерация артикула"
                                        >
                                          <Sparkles className="w-3 h-3" />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                  <div className={`grid gap-3 ${formData.track_inventory_by_variant ? 'grid-cols-2' : 'grid-cols-1'}`}>
                                    <div>
                                      <div className="flex items-center gap-1 mb-1">
                                        <label className="block text-xs font-medium text-gray-700">
                                          Корр. цены {currency.symbol}
                                        </label>
                                        <div className="group relative">
                                          <HelpCircle className="w-3.5 h-3.5 text-gray-400 cursor-help" />
                                          <div className="invisible group-hover:visible absolute left-0 bottom-full mb-2 w-64 p-3 bg-gray-900 text-white text-xs rounded-lg shadow-lg z-10">
                                            <div className="font-medium mb-1">Корректировка цены варианта</div>
                                            <div className="text-gray-300">
                                              Укажите на сколько этот вариант дороже базовой цены товара.
                                              <div className="mt-1.5 space-y-1">
                                                <div>• <span className="text-green-400">+500</span> — вариант дороже на 500{currency.symbol}</div>
                                                <div>• <span className="text-green-400">+1000</span> — вариант дороже на 1000{currency.symbol}</div>
                                              </div>
                                            </div>
                                            <div className="absolute left-3 top-full w-0 h-0 border-l-4 border-r-4 border-t-4 border-transparent border-t-gray-900"></div>
                                          </div>
                                        </div>
                                      </div>
                                      <input
                                        type="text"
                                        value={variant.price_adjustment === 0 ? '' : (variant.price_adjustment > 0 ? `+${variant.price_adjustment}` : variant.price_adjustment.toString())}
                                        onChange={(e) => {
                                          const value = e.target.value.trim();
                                          if (value === '' || value === '+' || value === '-') {
                                            updateVariant(index, 'price_adjustment', 0);
                                          } else {
                                            const numValue = parseFloat(value.replace(/[^\d.-]/g, ''));
                                            if (!isNaN(numValue)) {
                                              updateVariant(index, 'price_adjustment', numValue);
                                            }
                                          }
                                        }}
                                        placeholder="+500"
                                        className="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                                      />
                                    </div>
                                    {formData.track_inventory_by_variant && (
                                      <div>
                                        <label className="block text-xs font-medium text-gray-700 mb-1">
                                          Остаток на складе
                                        </label>
                                        <div className="w-full px-3 py-2 border border-gray-200 rounded text-sm bg-gray-50 text-gray-700">
                                          {variant.stock_quantity ?? 0}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      <div className="text-sm text-gray-500 p-4 bg-gray-50 rounded-lg">
                        Включите опцию "У товара есть варианты" для добавления модификаций товара
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-sm text-gray-500 p-4 bg-gray-50 rounded-lg">
                    Модификации недоступны для товаров, продающихся упаковками. Отключите опцию "Продается только упаковками" во вкладке "Описание". Для добавления других модификаций создайте новый товар.
                  </div>
                )}
              </div>
            )}
          </div>


          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="is_active"
              checked={formData.is_active}
              onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
              className="w-4 h-4 text-blue-600 rounded focus:ring-2 focus:ring-primary-500"
            />
            <label htmlFor="is_active" className="text-sm font-medium text-gray-700">
              Товар активен
            </label>
          </div>

          <div className="flex gap-3 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition disabled:opacity-50"
            >
              {loading ? 'Сохранение...' : 'Сохранить'}
            </button>
          </div>
        </form>
      </div>

      {showCamera && (
        <div className="fixed inset-0 bg-black z-[60] flex flex-col">
          <div className="bg-gradient-to-b from-black/80 to-transparent px-4 py-3 flex items-center justify-between flex-shrink-0 absolute top-0 left-0 right-0 z-10">
            <h3 className="text-lg font-bold text-white drop-shadow-lg">Сфотографировать товар</h3>
            <button
              onClick={stopCamera}
              className="p-2 bg-white/20 hover:bg-white/30 rounded-full transition backdrop-blur-sm"
            >
              <X className="w-6 h-6 text-white" />
            </button>
          </div>

          <div className="flex-1 relative bg-black flex items-center justify-center overflow-hidden">
            <video
              ref={videoRef}
              className="w-full h-full object-contain"
              autoPlay
              playsInline
              muted
            />
            <canvas ref={canvasRef} className="hidden" />
          </div>

          <div className="p-6 bg-gradient-to-t from-black/80 to-transparent flex-shrink-0 absolute bottom-0 left-0 right-0 z-10">
            <button
              onClick={capturePhoto}
              disabled={loading}
              className="w-full px-6 py-4 bg-white text-black rounded-2xl hover:bg-gray-100 active:scale-95 transition-all font-bold disabled:opacity-50 disabled:scale-100 flex items-center justify-center gap-3 text-lg shadow-xl"
            >
              {loading ? (
                <>
                  <div className="w-6 h-6 border-3 border-black border-t-transparent rounded-full animate-spin" />
                  Сохранение...
                </>
              ) : (
                <>
                  <div className="w-16 h-16 rounded-full bg-black flex items-center justify-center">
                    <div className="w-14 h-14 rounded-full border-4 border-white" />
                  </div>
                  <span>Сделать фото</span>
                </>
              )}
            </button>
            <button
              onClick={stopCamera}
              className="w-full mt-3 px-6 py-3 text-white font-semibold rounded-xl hover:bg-white/10 active:scale-95 transition-all"
            >
              Отмена
            </button>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={showConfirmSaveModal}
        onClose={() => setShowConfirmSaveModal(false)}
        onCancel={() => setShowConfirmSaveModal(false)}
        onConfirm={handleConfirmSave}
        title="Подтверждение сохранения"
        message="Вы действительно хотите сохранить изменения?"
        confirmText="Да, сохранить"
        cancelText="Отмена"
        type="warning"
        loading={loading}
      />

      <ConfirmModal
        isOpen={errorModal.isOpen}
        onClose={() => setErrorModal({ isOpen: false, message: '' })}
        onConfirm={() => setErrorModal({ isOpen: false, message: '' })}
        title="Ошибка"
        message={errorModal.message}
        confirmText="ОК"
        type="danger"
      />

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal({ isOpen: false, message: '', onConfirm: () => {} })}
        onCancel={() => setConfirmModal({ isOpen: false, message: '', onConfirm: () => {} })}
        onConfirm={confirmModal.onConfirm}
        title="Подтверждение"
        message={confirmModal.message}
        confirmText="Да"
        cancelText="Отмена"
        type="warning"
      />
    </div>
  );
}
