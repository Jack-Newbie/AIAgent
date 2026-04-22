'use client';

import { useState, useCallback, useEffect, Suspense, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import ReactCrop, { Crop, PixelCrop } from 'react-image-crop';
import { AppHeader } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { ArrowLeft, Upload, Image as ImageIcon, Loader2, RotateCw, FlipHorizontal, FlipVertical, Download, Check, Undo, Redo, SlidersHorizontal, Sparkles, X } from 'lucide-react';

import 'react-image-crop/dist/ReactCrop.css';

interface ImageAdjustments {
  brightness: number;
  contrast: number;
  saturation: number;
  hue: number;
}

interface ImageState {
  imageSrc: string;
  adjustments: ImageAdjustments;
  filter: string;
  rotation: number;
  flipHorizontal: boolean;
  flipVertical: boolean;
}

interface FilterPreset {
  id: string;
  name: string;
  filter: string;
  preview: string;
}

const FILTER_PRESETS: FilterPreset[] = [
  { id: 'none', name: '原图', filter: 'none', preview: '' },
  { id: 'bw', name: '黑白', filter: 'grayscale(100%)', preview: ' grayscale' },
  { id: 'vintage', name: '复古', filter: 'sepia(40%) contrast(90%) brightness(90%)', preview: ' sepia contrast brightness' },
  { id: 'fresh', name: '清新', filter: 'brightness(110%) saturate(120%) contrast(105%)', preview: ' brightness saturate contrast' },
  { id: 'cold', name: '冷色调', filter: 'hue-rotate(20deg) saturate(90%) brightness(105%)', preview: ' hue-rotate saturate brightness' },
  { id: 'warm', name: '暖色调', filter: 'sepia(20%) saturate(130%) brightness(105%)', preview: ' sepia saturate brightness' },
  { id: 'vivid', name: ' vivid', filter: 'saturate(150%) contrast(115%)', preview: ' saturate contrast' },
  { id: 'fade', name: '褪色', filter: 'brightness(115%) saturate(70%) contrast(90%)', preview: ' brightness saturate contrast' },
];

const DEFAULT_ADJUSTMENTS: ImageAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hue: 0,
};

const MAX_HISTORY = 30;

const getProxiedImageUrl = (url: string): string => {
  if (!url) return '';
  if (url.startsWith('/api/proxy-image') || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }
  if (url.includes('dify.ai')) {
    return url;
  }
  if (url.startsWith('/uploads/')) {
    return `/api/proxy-image?url=${encodeURIComponent(url)}`;
  }
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return `/api/proxy-image?url=${encodeURIComponent(url)}`;
  }
  return url;
};

async function urlToBlob(url: string): Promise<Blob> {
  console.log('[urlToBlob] Fetching URL:', url);
  const response = await fetch(url);
  console.log('[urlToBlob] Response status:', response.status, response.statusText);
  if (!response.ok) {
    throw new Error(`Failed to fetch image: ${response.status} - ${response.statusText}`);
  }
  return response.blob();
}

function ImageEditorContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading: isAuthLoading } = useAuth();
  const imgRef = useRef<HTMLImageElement>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [currentImageSrc, setCurrentImageSrc] = useState<string | null>(null);
  const [originalImageSrc, setOriginalImageSrc] = useState<string | null>(null);
  const [initialImageSrc, setInitialImageSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>();
  const [isLoadingImage, setIsLoadingImage] = useState(false);
  const [imageLoadError, setImageLoadError] = useState<string | null>(null);

  const [adjustments, setAdjustments] = useState<ImageAdjustments>({ ...DEFAULT_ADJUSTMENTS });
  const [activeFilter, setActiveFilter] = useState('none');
  const [rotation, setRotation] = useState(0);
  const [flipHorizontal, setFlipHorizontal] = useState(false);
  const [flipVertical, setFlipVertical] = useState(false);

  const [showAdjustPanel, setShowAdjustPanel] = useState(false);
  const [activeAdjustTab, setActiveAdjustTab] = useState<'adjust' | 'filter'>('adjust');

  const [history, setHistory] = useState<ImageState[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  const [isSaving, setIsSaving] = useState(false);
  const [showSaveSuccess, setShowSaveSuccess] = useState(false);

  const isInitializedRef = useRef(false);
  const hasAuthCheckedRef = useRef(false);

  const saveToHistory = useCallback(() => {
    if (!currentImageSrc) return;

    const newState: ImageState = {
      imageSrc: currentImageSrc,
      adjustments: { ...adjustments },
      filter: activeFilter,
      rotation,
      flipHorizontal,
      flipVertical,
    };

    setHistory(prev => {
      const newHistory = prev.slice(0, historyIndex + 1);
      newHistory.push(newState);
      if (newHistory.length > MAX_HISTORY) {
        newHistory.shift();
        return newHistory;
      }
      return newHistory;
    });
    setHistoryIndex(prev => Math.min(prev + 1, MAX_HISTORY - 1));
  }, [currentImageSrc, adjustments, activeFilter, rotation, flipHorizontal, flipVertical, historyIndex]);

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;

  const handleUndo = useCallback(() => {
    if (!canUndo) return;
    const prevState = history[historyIndex - 1];
    setCurrentImageSrc(prevState.imageSrc);
    setAdjustments(prevState.adjustments);
    setActiveFilter(prevState.filter);
    setRotation(prevState.rotation);
    setFlipHorizontal(prevState.flipHorizontal);
    setFlipVertical(prevState.flipVertical);
    setHistoryIndex(prev => prev - 1);
    setCrop(undefined);
  }, [canUndo, history, historyIndex]);

  const handleRedo = useCallback(() => {
    if (!canRedo) return;
    const nextState = history[historyIndex + 1];
    setCurrentImageSrc(nextState.imageSrc);
    setAdjustments(nextState.adjustments);
    setActiveFilter(nextState.filter);
    setRotation(nextState.rotation);
    setFlipHorizontal(nextState.flipHorizontal);
    setFlipVertical(nextState.flipVertical);
    setHistoryIndex(prev => prev + 1);
    setCrop(undefined);
  }, [canRedo, history, historyIndex]);

  useEffect(() => {
    if (hasAuthCheckedRef.current) return;
    hasAuthCheckedRef.current = true;

    if (!isAuthLoading && !user) {
      router.push('/login');
    }
  }, [user, isAuthLoading, router]);

  const loadImage = useCallback(async (imageUrl: string) => {
    setIsLoadingImage(true);
    setImageLoadError(null);

    try {
      const proxiedUrl = getProxiedImageUrl(imageUrl);
      console.log('[ImageEditor] 加载图片 URL:', proxiedUrl);
      console.log('[ImageEditor] 原始图片 URL:', imageUrl);

      const blob = await urlToBlob(proxiedUrl);
      const fileName = imageUrl.split('/').pop() || 'image.png';
      const file = new File([blob], fileName, { type: blob.type });

      const reader = new FileReader();
      reader.onload = () => {
        const src = reader.result as string;
        setCurrentImageSrc(src);
        setOriginalImageSrc(src);
        setInitialImageSrc(src);
        setAdjustments({ ...DEFAULT_ADJUSTMENTS });
        setActiveFilter('none');
        setRotation(0);
        setFlipHorizontal(false);
        setFlipVertical(false);
        setCrop(undefined);
        setHistory([{
          imageSrc: src,
          adjustments: { ...DEFAULT_ADJUSTMENTS },
          filter: 'none',
          rotation: 0,
          flipHorizontal: false,
          flipVertical: false,
        }]);
        setHistoryIndex(0);
      };
      reader.readAsDataURL(blob);

      console.log('[ImageEditor] 图片已加载:', file.name, file.type, file.size);
    } catch (error) {
      console.error('[ImageEditor] 图片加载失败:', error);
      const errorMessage = error instanceof Error ? error.message : '未知错误';
      if (errorMessage.includes('403')) {
        setImageLoadError('无法访问该图片，请确认图片链接是否有效或尝试下载后重新上传');
      } else if (errorMessage.includes('404')) {
        setImageLoadError('图片不存在或链接已失效');
      } else {
        setImageLoadError(`图片加载失败: ${errorMessage}`);
      }
    } finally {
      setIsLoadingImage(false);
    }
  }, []);

  useEffect(() => {
    if (isInitializedRef.current) return;

    const initialUrl = searchParams.get('imageUrl');
    if (initialUrl) {
      isInitializedRef.current = true;
      loadImage(initialUrl);
    }
  }, [searchParams, loadImage]);

  const uploadEditedImage = async (file: File): Promise<string> => {
    setIsUploading(true);
    setUploadProgress(0);

    const progressInterval = setInterval(() => {
      setUploadProgress(prev => {
        if (prev >= 90) {
          clearInterval(progressInterval);
          return prev;
        }
        return prev + Math.random() * 15;
      });
    }, 200);

    try {
      const result = await api.upload.uploadImage(file);
      clearInterval(progressInterval);
      setUploadProgress(100);
      return result.url;
    } catch (error) {
      clearInterval(progressInterval);
      console.error('Upload failed:', error);
      throw error;
    } finally {
      setTimeout(() => {
        setIsUploading(false);
        setUploadProgress(0);
      }, 500);
    }
  };

  const getProcessedCanvas = useCallback(async (): Promise<HTMLCanvasElement | null> => {
    if (!imgRef.current || !currentImageSrc) return null;

    return new Promise((resolve) => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }

      const image = imgRef.current;
      if (!image) {
        resolve(null);
        return;
      }

      const filterPreset = FILTER_PRESETS.find(f => f.id === activeFilter);
      const filterStr = filterPreset?.filter || 'none';

      const brightnessFilter = `brightness(${adjustments.brightness}%)`;
      const contrastFilter = `contrast(${adjustments.contrast}%)`;
      const saturationFilter = `saturate(${adjustments.saturation}%)`;
      const hueRotateFilter = `hue-rotate(${adjustments.hue}deg)`;

      let combinedFilter = filterStr;
      if (filterStr === 'none') {
        combinedFilter = [brightnessFilter, contrastFilter, saturationFilter, hueRotateFilter].join(' ');
      } else {
        combinedFilter = `${filterStr} ${brightnessFilter} ${contrastFilter}`;
      }

      const imageWidth = image.naturalWidth;
      const imageHeight = image.naturalHeight;

      let drawWidth = imageWidth;
      let drawHeight = imageHeight;
      let drawX = 0;
      let drawY = 0;

      if (rotation !== 0) {
        const rad = (rotation * Math.PI) / 180;
        const cos = Math.abs(Math.cos(rad));
        const sin = Math.abs(Math.sin(rad));
        drawWidth = imageWidth * cos + imageHeight * sin;
        drawHeight = imageWidth * sin + imageHeight * cos;
      }

      if (completedCrop) {
        drawX = completedCrop.x;
        drawY = completedCrop.y;
        drawWidth = completedCrop.width;
        drawHeight = completedCrop.height;
        canvas.width = completedCrop.width;
        canvas.height = completedCrop.height;
      } else {
        canvas.width = drawWidth;
        canvas.height = drawHeight;
      }

      ctx.save();

      if (flipHorizontal || flipVertical) {
        ctx.translate(flipHorizontal ? canvas.width : 0, flipVertical ? canvas.height : 0);
        ctx.scale(flipHorizontal ? -1 : 1, flipVertical ? -1 : 1);
      }

      if (rotation !== 0 && !completedCrop) {
        const rad = (rotation * Math.PI) / 180;
        ctx.translate(drawWidth / 2, drawHeight / 2);
        ctx.rotate(rad);
        ctx.translate(-imageWidth / 2, -imageHeight / 2);
      } else if (completedCrop) {
        if (flipHorizontal || flipVertical) {
          ctx.translate(0, 0);
        } else {
          ctx.translate(0, 0);
        }
      }

      ctx.filter = combinedFilter;
      ctx.drawImage(image, drawX, drawY, drawWidth, drawHeight);
      ctx.restore();

      resolve(canvas);
    });
  }, [currentImageSrc, activeFilter, adjustments, rotation, flipHorizontal, flipVertical, completedCrop]);

  const getCroppedImage = useCallback(async (): Promise<File | null> => {
    try {
      const canvas = await getProcessedCanvas();
      if (!canvas) return null;

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Canvas to Blob failed'))),
          'image/png',
          1
        );
      });

      const fileName = originalImageSrc?.split('/').pop() || 'edited-image.png';
      return new File([blob], `edited_${fileName}`, { type: 'image/png' });
    } catch (error) {
      console.error('Error getting cropped image:', error);
      return null;
    }
  }, [getProcessedCanvas, originalImageSrc]);

  const getFullProcessedCanvas = useCallback((): HTMLCanvasElement | null => {
    if (!imgRef.current) return null;

    const image = imgRef.current;
    const imageWidth = image.naturalWidth;
    const imageHeight = image.naturalHeight;

    let canvasWidth = imageWidth;
    let canvasHeight = imageHeight;

    if (rotation !== 0) {
      const rad = (rotation * Math.PI) / 180;
      const cos = Math.abs(Math.cos(rad));
      const sin = Math.abs(Math.sin(rad));
      canvasWidth = imageWidth * cos + imageHeight * sin;
      canvasHeight = imageWidth * sin + imageHeight * cos;
    }

    const canvas = document.createElement('canvas');
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const centerX = canvasWidth / 2;
    const centerY = canvasHeight / 2;

    ctx.translate(centerX, centerY);
    ctx.rotate((rotation * Math.PI) / 180);
    if (flipHorizontal) ctx.scale(-1, 1);
    if (flipVertical) ctx.scale(1, -1);
    ctx.translate(-imageWidth / 2, -imageHeight / 2);

    const filterPreset = FILTER_PRESETS.find(f => f.id === activeFilter);
    const filterStr = filterPreset?.filter || 'none';
    const brightnessFilter = `brightness(${adjustments.brightness}%)`;
    const contrastFilter = `contrast(${adjustments.contrast}%)`;
    const saturationFilter = `saturate(${adjustments.saturation}%)`;
    const hueRotateFilter = `hue-rotate(${adjustments.hue}deg)`;

    let combinedFilter = filterStr;
    if (filterStr === 'none') {
      combinedFilter = [brightnessFilter, contrastFilter, saturationFilter, hueRotateFilter].join(' ');
    } else {
      combinedFilter = `${filterStr} ${brightnessFilter} ${contrastFilter}`;
    }
    ctx.filter = combinedFilter;

    ctx.drawImage(image, 0, 0);

    return canvas;
  }, [rotation, flipHorizontal, flipVertical, activeFilter, adjustments]);

  const getCroppedCanvas = useCallback((): HTMLCanvasElement | null => {
    if (!imgRef.current || !completedCrop) return null;

    const image = imgRef.current;
    const sx = completedCrop.x;
    const sy = completedCrop.y;
    const sw = completedCrop.width;
    const sh = completedCrop.height;

    const displayedWidth = image.offsetWidth;
    const displayedHeight = image.offsetHeight;
    const scaleX = image.naturalWidth / displayedWidth;
    const scaleY = image.naturalHeight / displayedHeight;

    const cropX = sx * scaleX;
    const cropY = sy * scaleY;
    const cropW = sw * scaleX;
    const cropH = sh * scaleY;

    const filterPreset = FILTER_PRESETS.find(f => f.id === activeFilter);
    const filterStr = filterPreset?.filter || 'none';
    const brightnessFilter = `brightness(${adjustments.brightness}%)`;
    const contrastFilter = `contrast(${adjustments.contrast}%)`;
    const saturationFilter = `saturate(${adjustments.saturation}%)`;
    const hueRotateFilter = `hue-rotate(${adjustments.hue}deg)`;

    let combinedFilter = filterStr;
    if (filterStr === 'none') {
      combinedFilter = [brightnessFilter, contrastFilter, saturationFilter, hueRotateFilter].join(' ');
    } else {
      combinedFilter = `${filterStr} ${brightnessFilter} ${contrastFilter}`;
    }

    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = image.naturalWidth;
    tempCanvas.height = image.naturalHeight;
    const tempCtx = tempCanvas.getContext('2d');
    if (!tempCtx) return null;

    tempCtx.filter = combinedFilter;

    tempCtx.save();
    tempCtx.translate(tempCanvas.width / 2, tempCanvas.height / 2);
    tempCtx.rotate((rotation * Math.PI) / 180);
    if (flipHorizontal) tempCtx.scale(-1, 1);
    if (flipVertical) tempCtx.scale(1, -1);
    tempCtx.translate(-image.naturalWidth / 2, -image.naturalHeight / 2);
    tempCtx.drawImage(image, 0, 0);
    tempCtx.restore();

    const canvas = document.createElement('canvas');
    canvas.width = cropW;
    canvas.height = cropH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(
      tempCanvas,
      cropX, cropY, cropW, cropH,
      0, 0, cropW, cropH
    );

    return canvas;
  }, [completedCrop, rotation, flipHorizontal, flipVertical, activeFilter, adjustments]);

  const handleApplyCrop = useCallback(() => {
    if (!completedCrop || !imgRef.current) return;

    const canvas = getCroppedCanvas();
    if (!canvas) {
      alert('裁剪处理失败，请重试');
      return;
    }

    const croppedDataUrl = canvas.toDataURL('image/png');

    const currentState: ImageState = {
      imageSrc: currentImageSrc!,
      adjustments: { ...adjustments },
      filter: activeFilter,
      rotation,
      flipHorizontal,
      flipVertical,
    };

    setCurrentImageSrc(croppedDataUrl);
    setOriginalImageSrc(croppedDataUrl);
    setCrop(undefined);
    setCompletedCrop(undefined);
    setRotation(0);
    setFlipHorizontal(false);
    setFlipVertical(false);
    setAdjustments({ ...DEFAULT_ADJUSTMENTS });
    setActiveFilter('none');

    setHistory(prev => {
      const newHistory = prev.slice(0, historyIndex + 1);
      newHistory.push(currentState);
      newHistory.push({
        imageSrc: croppedDataUrl,
        adjustments: { ...DEFAULT_ADJUSTMENTS },
        filter: 'none',
        rotation: 0,
        flipHorizontal: false,
        flipVertical: false,
      });
      return newHistory;
    });
    setHistoryIndex(prev => Math.min(prev + 2, MAX_HISTORY - 1));
  }, [completedCrop, getCroppedCanvas, currentImageSrc, adjustments, activeFilter, rotation, flipHorizontal, flipVertical, historyIndex]);

  const handleSaveAsBaseline = useCallback(() => {
    if (!currentImageSrc) return;

    setIsSaving(true);

    try {
      const canvas = getFullProcessedCanvas();
      if (!canvas) {
        setIsSaving(false);
        return;
      }

      const dataUrl = canvas.toDataURL('image/png');

      setInitialImageSrc(dataUrl);
      setOriginalImageSrc(dataUrl);
      setCurrentImageSrc(dataUrl);

      setHistory([{
        imageSrc: dataUrl,
        adjustments: { ...adjustments },
        filter: activeFilter,
        rotation,
        flipHorizontal,
        flipVertical,
      }]);
      setHistoryIndex(0);

      setShowSaveSuccess(true);
      setTimeout(() => setShowSaveSuccess(false), 2000);
    } catch (error) {
      console.error('Save baseline failed:', error);
    } finally {
      setIsSaving(false);
    }
  }, [currentImageSrc, getFullProcessedCanvas, adjustments, activeFilter, rotation, flipHorizontal, flipVertical]);

  const handleSave = useCallback(async () => {
    const returnPath = searchParams.get('returnUrl') || '';

    setIsSaving(true);

    try {
      const croppedFile = await getCroppedImage();
      if (!croppedFile) {
        alert('图片处理失败，请重试');
        return;
      }

      const uploadedUrl = await uploadEditedImage(croppedFile);

      setInitialImageSrc(uploadedUrl);
      setOriginalImageSrc(uploadedUrl);

      if (returnPath) {
        const url = new URL(returnPath, window.location.origin);
        url.searchParams.set('imageUrl', uploadedUrl);
        router.push(url.toString());
      } else {
        router.push('/');
      }
    } catch (error) {
      console.error('Save failed:', error);
      alert('图片保存失败，请重试');
    } finally {
      setIsSaving(false);
    }
  }, [searchParams, getCroppedImage, uploadEditedImage, router]);

  const handleDownload = useCallback(async () => {
    if (!currentImageSrc) return;

    try {
      const canvas = getFullProcessedCanvas();
      if (!canvas) {
        alert('图片处理失败，请重试');
        return;
      }

      canvas.toBlob((blob) => {
        if (!blob) {
          alert('图片处理失败，请重试');
          return;
        }

        const timestamp = new Date().toISOString().slice(0, 19).replace(/[:-]/g, '');
        const fileName = `canvas-image-${timestamp}.png`;

        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }, 'image/png');
    } catch (error) {
      console.error('Download failed:', error);
      alert('图片下载失败，请重试');
    }
  }, [currentImageSrc, getFullProcessedCanvas]);

  const handleClose = useCallback(() => {
    const returnPath = searchParams.get('returnUrl') || '';
    if (returnPath) {
      router.push(returnPath);
    } else {
      router.back();
    }
  }, [router, searchParams]);

  const handleSelectLocalImage = useCallback(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) {
        if (!file.type.startsWith('image/')) {
          alert('请选择图片文件');
          return;
        }
        const maxSize = 10 * 1024 * 1024;
        if (file.size > maxSize) {
          alert('图片大小不能超过10MB');
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const src = reader.result as string;
          setCurrentImageSrc(src);
          setOriginalImageSrc(src);
          setInitialImageSrc(src);
          setAdjustments({ ...DEFAULT_ADJUSTMENTS });
          setActiveFilter('none');
          setRotation(0);
          setFlipHorizontal(false);
          setFlipVertical(false);
          setCrop(undefined);
          setHistory([{
            imageSrc: src,
            adjustments: { ...DEFAULT_ADJUSTMENTS },
            filter: 'none',
            rotation: 0,
            flipHorizontal: false,
            flipVertical: false,
          }]);
          setHistoryIndex(0);
        };
        reader.readAsDataURL(file);
      }
    };
    input.click();
  }, []);

  const handleRotate = useCallback((degrees: number) => {
    saveToHistory();
    setRotation(prev => (prev + degrees) % 360);
  }, [saveToHistory]);

  const handleFlipH = useCallback(() => {
    saveToHistory();
    setFlipHorizontal(prev => !prev);
  }, [saveToHistory]);

  const handleFlipV = useCallback(() => {
    saveToHistory();
    setFlipVertical(prev => !prev);
  }, [saveToHistory]);

  const handleReset = useCallback(() => {
    if (!initialImageSrc) return;
    saveToHistory();
    setAdjustments({ ...DEFAULT_ADJUSTMENTS });
    setActiveFilter('none');
    setRotation(0);
    setFlipHorizontal(false);
    setFlipVertical(false);
    setCurrentImageSrc(initialImageSrc);
    setOriginalImageSrc(initialImageSrc);
    setCrop(undefined);
    setHistory([]);
    setHistoryIndex(-1);
  }, [initialImageSrc, saveToHistory]);

  const handleApplyAdjustments = useCallback(() => {
    saveToHistory();
  }, [saveToHistory]);

  const handleFilterChange = useCallback((filterId: string) => {
    saveToHistory();
    setActiveFilter(filterId);
  }, [saveToHistory]);

  const handleAdjustmentChange = (key: keyof ImageAdjustments, value: number) => {
    setAdjustments(prev => ({ ...prev, [key]: value }));
  };

  const getFilterStyle = useCallback(() => {
    const filterPreset = FILTER_PRESETS.find(f => f.id === activeFilter);
    const filterStr = filterPreset?.filter || 'none';

    if (filterStr === 'none') {
      return `brightness(${adjustments.brightness}%) contrast(${adjustments.contrast}%) saturate(${adjustments.saturation}%) hue-rotate(${adjustments.hue}deg)`;
    }
    return filterStr;
  }, [activeFilter, adjustments]);

  const onImageLoad = useCallback((e: React.SyntheticEvent<HTMLImageElement>) => {
    const { width, height } = e.currentTarget;
    const centerOffset = Math.min(width, height) / 2;
    setCrop({
      unit: 'px',
      width: centerOffset,
      height: centerOffset,
      x: (width - centerOffset) / 2,
      y: (height - centerOffset) / 2,
    });
  }, []);

  const isAdjustChanged = adjustments.brightness !== 100 || adjustments.contrast !== 100 || adjustments.saturation !== 100 || adjustments.hue !== 0;

  if (isAuthLoading || !user) {
    return (
      <div className='flex h-screen items-center justify-center bg-[#f8fafc]'>
        <div className='text-center'>
          <div className='h-8 w-8 animate-spin rounded-full border-4 border-[#e2e8f0] border-t-[#f59e0b] mx-auto mb-4'></div>
          <p className='text-[#64748b]'>加载中...</p>
        </div>
      </div>
    );
  }

  return (
    <div className='min-h-screen bg-[#f8fafc] overflow-hidden'>
      <AppHeader />

      <div className='pt-[80px] h-[calc(100vh-80px)] flex flex-col'>
        <div className='bg-white border-b px-6 py-4 flex items-center justify-between shrink-0'>
          <div className='flex items-center gap-4'>
            <Button
              variant='ghost'
              onClick={handleClose}
              className='gap-2 text-[#64748b] hover:text-[#1e293b] hover:bg-[#f1f5f9]'
            >
              <ArrowLeft className='h-4 w-4' />
              返回
            </Button>
            <h1 className='text-lg font-semibold text-[#1e293b]'>图像编辑器</h1>
          </div>

          <div className='flex items-center gap-3'>
            {currentImageSrc && (
              <>
                <Button
                  variant='outline'
                  onClick={handleUndo}
                  disabled={!canUndo}
                  className='gap-2 border-[#e2e8f0] text-[#475569] hover:bg-[#f8fafc] hover:text-[#1e293b] disabled:opacity-40'
                  title='撤销 (Ctrl+Z)'
                >
                  <Undo className='h-4 w-4' />
                </Button>
                <Button
                  variant='outline'
                  onClick={handleRedo}
                  disabled={!canRedo}
                  className='gap-2 border-[#e2e8f0] text-[#475569] hover:bg-[#f8fafc] hover:text-[#1e293b] disabled:opacity-40'
                  title='重做 (Ctrl+Y)'
                >
                  <Redo className='h-4 w-4' />
                </Button>
                <Button
                  variant='outline'
                  onClick={handleReset}
                  className='gap-2 border-[#e2e8f0] text-[#475569] hover:bg-[#f8fafc] hover:text-[#1e293b]'
                >
                  重置
                </Button>
                <Button
                  variant='outline'
                  onClick={handleDownload}
                  className='gap-2 border-[#e2e8f0] text-[#475569] hover:bg-[#f8fafc] hover:text-[#1e293b]'
                >
                  <Download className='h-4 w-4' />
                  下载
                </Button>
                <Button
                  onClick={handleSaveAsBaseline}
                  disabled={isSaving}
                  className={`gap-2 bg-[#1e293b] hover:bg-[#334155] text-white min-w-[100px] ${showSaveSuccess ? 'bg-green-600 hover:bg-green-700' : ''}`}
                >
                  {isSaving ? (
                    <Loader2 className='h-4 w-4 animate-spin' />
                  ) : showSaveSuccess ? (
                    <Check className='h-4 w-4' />
                  ) : (
                    <Check className='h-4 w-4' />
                  )}
                  {showSaveSuccess ? '已保存' : '保存'}
                </Button>
              </>
            )}
          </div>
        </div>

        <div className='container mx-auto py-6 overflow-y-auto scrollbar-thin scrollbar-thumb-[#cbd5e1] scrollbar-track-transparent flex-1'>
          {isLoadingImage ? (
            <div className='flex flex-col items-center justify-center h-[60vh] bg-white rounded-xl border border-[#e2e8f0]'>
              <Loader2 className='h-10 w-10 animate-spin text-[#f59e0b] mb-4' />
              <p className='text-[#64748b]'>正在加载图片...</p>
            </div>
          ) : imageLoadError ? (
            <div className='flex flex-col items-center justify-center h-[60vh] bg-white rounded-xl border border-[#e2e8f0]'>
              <div className='h-20 w-20 rounded-2xl bg-red-50 flex items-center justify-center mb-4'>
                <ImageIcon className='h-10 w-10 text-red-400' />
              </div>
              <p className='text-red-500 mb-4'>{imageLoadError}</p>
              <Button
                onClick={() => {
                  const initialUrl = searchParams.get('imageUrl');
                  if (initialUrl) loadImage(initialUrl);
                }}
                className='gap-2 bg-[#1e293b] hover:bg-[#334155] text-white'
              >
                重试
              </Button>
            </div>
          ) : currentImageSrc ? (
            <div className='bg-white rounded-xl border border-[#e2e8f0] overflow-hidden shadow-sm'>
              <div className='p-4 border-b border-[#e2e8f0] flex items-center gap-4 flex-wrap'>
                <div className='flex items-center gap-2'>
                  <span className='text-sm text-[#64748b]'>旋转:</span>
                  <Button
                    variant='outline'
                    size='sm'
                    onClick={() => handleRotate(-90)}
                    className='gap-1 border-[#e2e8f0] text-[#475569] hover:bg-[#f8fafc]'
                  >
                    <RotateCw className='h-4 w-4 -scale-x-100' />
                    -90°
                  </Button>
                  <Button
                    variant='outline'
                    size='sm'
                    onClick={() => handleRotate(90)}
                    className='gap-1 border-[#e2e8f0] text-[#475569] hover:bg-[#f8fafc]'
                  >
                    <RotateCw className='h-4 w-4' />
                    +90°
                  </Button>
                </div>

                <div className='h-6 w-px bg-[#e2e8f0]' />

                <div className='flex items-center gap-2'>
                  <span className='text-sm text-[#64748b]'>翻转:</span>
                  <Button
                    variant={flipHorizontal ? 'secondary' : 'outline'}
                    size='sm'
                    onClick={handleFlipH}
                    className='gap-1 border-[#e2e8f0] text-[#475569] hover:bg-[#f8fafc]'
                  >
                    <FlipHorizontal className='h-4 w-4' />
                    水平
                  </Button>
                  <Button
                    variant={flipVertical ? 'secondary' : 'outline'}
                    size='sm'
                    onClick={handleFlipV}
                    className='gap-1 border-[#e2e8f0] text-[#475569] hover:bg-[#f8fafc]'
                  >
                    <FlipVertical className='h-4 w-4' />
                    垂直
                  </Button>
                </div>

                <div className='h-6 w-px bg-[#e2e8f0]' />

                <Button
                  variant={showAdjustPanel && activeAdjustTab === 'adjust' ? 'secondary' : 'outline'}
                  onClick={() => { setShowAdjustPanel(true); setActiveAdjustTab('adjust'); }}
                  className='gap-2 border-[#e2e8f0] text-[#475569] hover:bg-[#f8fafc]'
                >
                  <SlidersHorizontal className='h-4 w-4' />
                  调整 {isAdjustChanged && <span className='w-2 h-2 rounded-full bg-[#f59e0b]' />}
                </Button>

                <Button
                  variant={showAdjustPanel && activeAdjustTab === 'filter' ? 'secondary' : 'outline'}
                  onClick={() => { setShowAdjustPanel(true); setActiveAdjustTab('filter'); }}
                  className='gap-2 border-[#e2e8f0] text-[#475569] hover:bg-[#f8fafc]'
                >
                  <Sparkles className='h-4 w-4' />
                  滤镜 {activeFilter !== 'none' && <span className='w-2 h-2 rounded-full bg-[#f59e0b]' />}
                </Button>

                <div className='h-6 w-px bg-[#e2e8f0]' />

                <div className='flex items-center gap-2'>
                  <span className='text-sm text-[#64748b]'>裁剪:</span>
                  <Button
                    variant='outline'
                    size='sm'
                    onClick={() => {
                      if (imgRef.current) {
                        const { width, height } = imgRef.current;
                        const size = Math.min(width, height) * 0.8;
                        setCrop({
                          unit: 'px',
                          width: size,
                          height: size,
                          x: (width - size) / 2,
                          y: (height - size) / 2,
                        });
                      }
                    }}
                    className='border-[#e2e8f0] text-[#475569] hover:bg-[#f8fafc]'
                  >
                    1:1
                  </Button>
                  <Button
                    variant='outline'
                    size='sm'
                    onClick={() => {
                      if (imgRef.current) {
                        const { width, height } = imgRef.current;
                        setCrop({
                          unit: 'px',
                          width: width,
                          height: width * (9 / 16),
                          x: 0,
                          y: (height - width * (9 / 16)) / 2,
                        });
                      }
                    }}
                    className='border-[#e2e8f0] text-[#475569] hover:bg-[#f8fafc]'
                  >
                    9:16
                  </Button>
                  <Button
                    variant='outline'
                    size='sm'
                    onClick={() => {
                      if (imgRef.current) {
                        const { width, height } = imgRef.current;
                        setCrop({
                          unit: 'px',
                          width: width * (16 / 9),
                          height: height,
                          x: (width - width * (16 / 9)) / 2,
                          y: 0,
                        });
                      }
                    }}
                    className='border-[#e2e8f0] text-[#475569] hover:bg-[#f8fafc]'
                  >
                    16:9
                  </Button>
                  <Button
                    variant='outline'
                    size='sm'
                    onClick={() => setCrop(undefined)}
                    className='border-[#e2e8f0] text-[#475569] hover:bg-[#f8fafc]'
                  >
                    原始
                  </Button>
                </div>

                <div className='ml-auto'>
                  <Button
                    variant='outline'
                    onClick={handleSelectLocalImage}
                    className='gap-2 border-[#e2e8f0] text-[#475569] hover:bg-[#f8fafc] hover:text-[#1e293b]'
                  >
                    <Upload className='h-4 w-4' />
                    更换图片
                  </Button>
                </div>
              </div>

              {showAdjustPanel && (
                <div className='p-4 border-b border-[#e2e8f0] bg-[#f8fafc]'>
                  <div className='flex items-center justify-between mb-3'>
                    <div className='flex gap-1'>
                      <Button
                        variant={activeAdjustTab === 'adjust' ? 'secondary' : 'ghost'}
                        size='sm'
                        onClick={() => setActiveAdjustTab('adjust')}
                        className='gap-1'
                      >
                        <SlidersHorizontal className='h-3 w-3' />
                        调整
                      </Button>
                      <Button
                        variant={activeAdjustTab === 'filter' ? 'secondary' : 'ghost'}
                        size='sm'
                        onClick={() => setActiveAdjustTab('filter')}
                        className='gap-1'
                      >
                        <Sparkles className='h-3 w-3' />
                        滤镜
                      </Button>
                    </div>
                    <Button
                      variant='ghost'
                      size='sm'
                      onClick={() => setShowAdjustPanel(false)}
                      className='h-6 w-6 p-0'
                    >
                      <X className='h-4 w-4' />
                    </Button>
                  </div>

                  {activeAdjustTab === 'adjust' && (
                    <div className='grid grid-cols-2 md:grid-cols-4 gap-4'>
                      <div className='space-y-2'>
                        <div className='flex justify-between text-xs'>
                          <span className='text-[#64748b]'>亮度</span>
                          <span className='text-[#475569] font-medium'>{adjustments.brightness}%</span>
                        </div>
                        <input
                          type='range'
                          min='0'
                          max='200'
                          value={adjustments.brightness}
                          onChange={(e) => handleAdjustmentChange('brightness', Number(e.target.value))}
                          onMouseUp={handleApplyAdjustments}
                          onTouchEnd={handleApplyAdjustments}
                          className='w-full h-2 bg-[#e2e8f0] rounded-lg appearance-none cursor-pointer accent-[#f59e0b]'
                        />
                      </div>
                      <div className='space-y-2'>
                        <div className='flex justify-between text-xs'>
                          <span className='text-[#64748b]'>对比度</span>
                          <span className='text-[#475569] font-medium'>{adjustments.contrast}%</span>
                        </div>
                        <input
                          type='range'
                          min='0'
                          max='200'
                          value={adjustments.contrast}
                          onChange={(e) => handleAdjustmentChange('contrast', Number(e.target.value))}
                          onMouseUp={handleApplyAdjustments}
                          onTouchEnd={handleApplyAdjustments}
                          className='w-full h-2 bg-[#e2e8f0] rounded-lg appearance-none cursor-pointer accent-[#f59e0b]'
                        />
                      </div>
                      <div className='space-y-2'>
                        <div className='flex justify-between text-xs'>
                          <span className='text-[#64748b]'>饱和度</span>
                          <span className='text-[#475569] font-medium'>{adjustments.saturation}%</span>
                        </div>
                        <input
                          type='range'
                          min='0'
                          max='200'
                          value={adjustments.saturation}
                          onChange={(e) => handleAdjustmentChange('saturation', Number(e.target.value))}
                          onMouseUp={handleApplyAdjustments}
                          onTouchEnd={handleApplyAdjustments}
                          className='w-full h-2 bg-[#e2e8f0] rounded-lg appearance-none cursor-pointer accent-[#f59e0b]'
                        />
                      </div>
                      <div className='space-y-2'>
                        <div className='flex justify-between text-xs'>
                          <span className='text-[#64748b]'>色相</span>
                          <span className='text-[#475569] font-medium'>{adjustments.hue}°</span>
                        </div>
                        <input
                          type='range'
                          min='-180'
                          max='180'
                          value={adjustments.hue}
                          onChange={(e) => handleAdjustmentChange('hue', Number(e.target.value))}
                          onMouseUp={handleApplyAdjustments}
                          onTouchEnd={handleApplyAdjustments}
                          className='w-full h-2 bg-[#e2e8f0] rounded-lg appearance-none cursor-pointer accent-[#f59e0b]'
                        />
                      </div>
                    </div>
                  )}

                  {activeAdjustTab === 'filter' && (
                    <div className='flex gap-3 overflow-x-auto pb-2'>
                      {FILTER_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          onClick={() => handleFilterChange(preset.id)}
                          className={`flex flex-col items-center gap-1 p-2 rounded-lg transition-colors ${activeFilter === preset.id
                            ? 'bg-[#f59e0b]/10 border border-[#f59e0b]'
                            : 'bg-white border border-[#e2e8f0] hover:border-[#f59e0b]/50'
                            }`}
                        >
                          <div
                            className='w-12 h-12 rounded-lg bg-[#f1f5f9] overflow-hidden'
                            style={{
                              filter: preset.filter,
                              background: 'linear-gradient(135deg, #ff6b6b 0%, #ffd93d 50%, #6bcb77 50%, #4d96ff 100%)',
                            }}
                          />
                          <span className='text-xs text-[#475569]'>{preset.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className='p-8 overflow-auto max-h-[70vh] flex items-center justify-center bg-[#f8fafc]'>
                <div className='relative'>
                  <ReactCrop
                    crop={crop}
                    onChange={(_, percentCrop) => setCrop(percentCrop)}
                    onComplete={(c) => setCompletedCrop(c)}
                    keepSelection
                  >
                    <img
                      ref={imgRef}
                      src={currentImageSrc}
                      alt='待编辑图片'
                      onLoad={onImageLoad}
                      style={{
                        maxWidth: '100%',
                        maxHeight: '60vh',
                        transform: `rotate(${rotation}deg) scale(${flipHorizontal ? -1 : 1}, ${flipVertical ? -1 : 1})`,
                        transformOrigin: 'center center',
                        filter: getFilterStyle(),
                      }}
                    />
                  </ReactCrop>
                </div>
              </div>

              {completedCrop && (
                <div className='p-4 border-t border-[#e2e8f0] bg-[#f8fafc]'>
                  <div className='flex items-center justify-between'>
                    <div className='text-sm text-[#64748b]'>
                      裁剪尺寸: {completedCrop.width} x {completedCrop.height} 像素
                    </div>
                    <div className='flex gap-2'>
                      <Button
                        variant='outline'
                        size='sm'
                        onClick={() => setCrop(undefined)}
                        className='border-[#e2e8f0] text-[#475569] hover:bg-[#f8fafc]'
                      >
                        取消裁剪
                      </Button>
                      <Button
                        size='sm'
                        onClick={handleApplyCrop}
                        className='gap-2 bg-[#1e293b] hover:bg-[#334155] text-white'
                      >
                        <Check className='h-4 w-4' />
                        应用裁剪
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className='flex flex-col items-center justify-center h-[60vh] bg-white rounded-xl border border-[#e2e8f0]'>
              <div className='h-20 w-20 rounded-2xl bg-[#f1f5f9] flex items-center justify-center mb-4'>
                <ImageIcon className='h-10 w-10 text-[#94a3b8]' />
              </div>
              <p className='text-[#64748b] mb-4'>请选择一个图片开始编辑</p>
              <Button
                onClick={handleSelectLocalImage}
                className='gap-2 bg-[#1e293b] hover:bg-[#334155] text-white'
              >
                <Upload className='h-4 w-4' />
                选择图片
              </Button>
            </div>
          )}
        </div>

        {isUploading && (
          <div className='fixed inset-0 bg-black/50 flex items-center justify-center z-50'>
            <div className='bg-white rounded-xl p-8 flex flex-col items-center shadow-xl'>
              <Loader2 className='h-10 w-10 animate-spin text-[#f59e0b] mb-4' />
              <p className='text-[#1e293b] font-medium mb-3'>正在上传图片...</p>
              <div className='w-48 h-2 bg-[#f1f5f9] rounded-full overflow-hidden'>
                <div
                  className='h-full bg-gradient-to-r from-[#f59e0b] to-[#f97316] transition-all duration-200'
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              <p className='text-sm text-[#94a3b8] mt-2'>{Math.round(uploadProgress)}%</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ImageEditorSkeleton() {
  return (
    <div className='min-h-screen bg-[#f8fafc]'>
      <AppHeader />
      <div className='pt-[80px]'>
        <div className='bg-white border-b px-6 py-4'>
          <div className='flex items-center gap-4'>
            <div className='h-9 w-20 bg-[#f1f5f9] rounded-lg animate-pulse' />
            <div className='h-6 w-24 bg-[#f1f5f9] rounded animate-pulse' />
          </div>
        </div>
        <div className='container mx-auto py-6'>
          <div className='flex flex-col items-center justify-center h-[60vh] bg-white rounded-xl border border-[#e2e8f0]'>
            <div className='h-20 w-20 rounded-2xl bg-[#f1f5f9] flex items-center justify-center mb-4 animate-pulse'>
              <ImageIcon className='h-10 w-10 text-[#94a3b8]' />
            </div>
            <div className='h-4 w-32 bg-[#f1f5f9] rounded animate-pulse mb-4' />
            <div className='h-10 w-28 bg-[#f1f5f9] rounded-lg animate-pulse' />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ImageEditorPage() {
  return (
    <Suspense fallback={<ImageEditorSkeleton />}>
      <ImageEditorContent />
    </Suspense>
  );
}
