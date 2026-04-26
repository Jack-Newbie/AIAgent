'use client';

import { useState, useCallback } from 'react';
import { X, Upload, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ImageUploaderProps {
  onUpload: (base64Image: string) => void;
  onClose: () => void;
}

export function ImageUploader({ onUpload, onClose }: ImageUploaderProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const handleFileSelect = useCallback(async (file: File) => {
    if (!file.type.startsWith('image/')) {
      alert('请选择图片文件');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      alert('图片大小不能超过 10MB');
      return;
    }

    setIsLoading(true);

    try {
      const reader = new FileReader();
      reader.onload = (e) => {
        const base64 = e.target?.result as string;
        onUpload(base64);
      };
      reader.onerror = () => {
        alert('读取图片失败');
        setIsLoading(false);
      };
      reader.readAsDataURL(file);
    } catch (error) {
      console.error('[ImageUploader] Error:', error);
      alert('上传失败');
      setIsLoading(false);
    }
  }, [onUpload]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);

    const file = e.dataTransfer.files[0];
    if (file) {
      handleFileSelect(file);
    }
  }, [handleFileSelect]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
  }, []);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
  }, [handleFileSelect]);

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm'>
      <div className='bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 overflow-hidden'>
        <div className='flex items-center justify-between px-6 py-4 border-b border-[#e2e8f0]'>
          <h3 className='text-lg font-semibold text-[#1e293b]'>上传图片</h3>
          <button
            onClick={onClose}
            className='p-2 rounded-lg hover:bg-[#f1f5f9] transition-colors'
          >
            <X className='h-5 w-5 text-[#64748b]' />
          </button>
        </div>

        <div className='p-6'>
          <div
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            className={`
              border-2 border-dashed rounded-xl p-8 text-center transition-colors
              ${dragActive
                ? 'border-[#f59e0b] bg-[#fffbeb]'
                : 'border-[#e2e8f0] hover:border-[#f59e0b] hover:bg-[#f8fafc]'
              }
            `}
          >
            {isLoading ? (
              <div className='flex flex-col items-center gap-3'>
                <Loader2 className='h-10 w-10 text-[#f59e0b] animate-spin' />
                <p className='text-sm text-[#64748b]'>处理中...</p>
              </div>
            ) : (
              <>
                <div className='h-14 w-14 mx-auto rounded-full bg-[#f1f5f9] flex items-center justify-center mb-4'>
                  <Upload className='h-7 w-7 text-[#64748b]' />
                </div>
                <p className='text-sm text-[#1e293b] mb-1'>拖拽图片到这里，或点击下方按钮选择</p>
                <p className='text-xs text-[#94a3b8] mb-4'>支持 PNG、JPG、GIF，最大 10MB</p>
                <label className='cursor-pointer'>
                  <Button
                    variant='outline'
                    className='px-4 py-2 rounded-lg border-[#e2e8f0] hover:bg-[#f1f5f9]'
                    asChild
                  >
                    <span>
                      选择图片
                    </span>
                  </Button>
                  <input
                    type='file'
                    accept='image/*'
                    onChange={handleInputChange}
                    className='hidden'
                  />
                </label>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}