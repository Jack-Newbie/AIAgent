'use client';

import { useState, useRef, useEffect, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Send, Upload, X, ImageIcon, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn, getPendingImage, clearPendingImage } from '@/lib/utils';
import { AppHeader, Sidebar } from '@/components/layout';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

interface FormData {
  imageUrl: string;
  prompt: string;
  trackId: string;
  content: string;
}

interface FormErrors {
  imageUrl?: string;
  prompt?: string;
  content?: string;
  trackId?: string;
}

interface Track {
  id: string;
  title: string;
  description: string;
}

// 图片压缩函数
async function compressImage(file: File, maxSizeMB: number = 5): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        
        // 如果图片尺寸过大，先缩小尺寸
        const maxDimension = 2048;
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('无法创建canvas上下文'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        
        // 压缩图片
        let quality = 0.9;
        const minQuality = 0.1;
        
        const tryCompress = () => {
          canvas.toBlob(
            (blob) => {
              if (!blob) {
                reject(new Error('图片压缩失败'));
                return;
              }
              
              // 检查文件大小
              const sizeMB = blob.size / (1024 * 1024);
              if (sizeMB > maxSizeMB && quality > minQuality) {
                quality -= 0.1;
                tryCompress();
              } else {
                resolve(blob);
              }
            },
            'image/jpeg',
            quality
          );
        };
        
        tryCompress();
      };
      img.onerror = () => reject(new Error('图片加载失败'));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsDataURL(file);
  });
}

// 验证图片文件
function validateImageFile(file: File): { valid: boolean; error?: string } {
  // 检查文件类型
  const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg'];
  if (!allowedTypes.includes(file.type)) {
    return { valid: false, error: '仅支持 JPG、PNG 格式的图片' };
  }
  
  // 检查文件大小（原始大小）
  const maxSizeMB = 10;
  if (file.size > maxSizeMB * 1024 * 1024) {
    return { valid: false, error: `图片大小不能超过 ${maxSizeMB}MB` };
  }
  
  return { valid: true };
}

// 内容安全过滤（简单的敏感词过滤示例）
function contentSecurityCheck(text: string): { safe: boolean; reason?: string } {
  // 这里可以实现更复杂的内容安全检测
  // 例如：调用第三方内容审核API
  const sensitiveWords = ['暴力', '色情', '赌博', '毒品']; // 示例敏感词
  const found = sensitiveWords.filter(word => text.includes(word));
  
  if (found.length > 0) {
    return { safe: false, reason: '内容包含敏感词汇' };
  }
  
  return { safe: true };
}

// 发布表单组件
function PublishForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading: isAuthLoading } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 从URL参数获取图片key
  const imageKey = searchParams.get('imageKey') || '';

  // 固定赛道数据
  const FIXED_TRACKS: Track[] = [
    { id: 'meme', title: '表情包', description: '分享有趣的表情包作品' },
    { id: 'poster', title: '活动海报', description: '展示精美的活动海报设计' },
  ];
  const [tracks, setTracks] = useState<Track[]>(FIXED_TRACKS);
  const [isLoadingTracks, setIsLoadingTracks] = useState(false);

  // 表单状态
  const [formData, setFormData] = useState<FormData>({
    imageUrl: '',
    prompt: '',
    trackId: '',
    content: '',
  });

  const [errors, setErrors] = useState<FormErrors>({});
  const [isPublishing, setIsPublishing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [publishSuccess, setPublishSuccess] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);

  // 从sessionStorage加载图片和提示词
  useEffect(() => {
    if (imageKey) {
      const { imageUrl, prompt } = getPendingImage(imageKey);
      if (imageUrl) {
        setFormData(prev => ({ ...prev, imageUrl, prompt: prompt || prev.prompt }));
      }
    }
  }, [imageKey]);

  // 使用固定赛道，不需要从API加载
  // 如果需要从API加载，可以取消注释下面的代码
  /*
  useEffect(() => {
    const loadTracks = async () => {
      try {
        const data = await api.contest.getList();
        const allTracks: Track[] = [];
        data.contests?.forEach(contest => {
          if (contest.tracks && Array.isArray(contest.tracks)) {
            allTracks.push(...contest.tracks);
          }
        });
        setTracks(allTracks.length > 0 ? allTracks : FIXED_TRACKS);
      } catch (error) {
        console.error('加载赛道列表失败，使用默认赛道:', error);
        setTracks(FIXED_TRACKS);
      } finally {
        setIsLoadingTracks(false);
      }
    };
    loadTracks();
  }, []);
  */

  // 登录检查
  useEffect(() => {
    if (!isAuthLoading && !user) {
      router.push('/login');
    }
  }, [user, isAuthLoading, router]);

  // 表单验证
  const validateForm = (): boolean => {
    const newErrors: FormErrors = {};

    if (!formData.imageUrl.trim()) {
      newErrors.imageUrl = '请上传或输入图片';
    }

    if (!formData.prompt.trim()) {
      newErrors.prompt = '请输入提示词';
    }

    if (!formData.content.trim()) {
      newErrors.content = '请输入文字内容';
    } else if (formData.content.length > 500) {
      newErrors.content = '文字内容不能超过500字';
    } else if (formData.content.length < 1) {
      newErrors.content = '文字内容至少需要1个字';
    }

    if (!formData.trackId) {
      newErrors.trackId = '请选择赛道';
    }

    // 内容安全检测
    const contentCheck = contentSecurityCheck(formData.content);
    if (!contentCheck.safe) {
      newErrors.content = contentCheck.reason;
    }

    const promptCheck = contentSecurityCheck(formData.prompt);
    if (!promptCheck.safe) {
      newErrors.prompt = promptCheck.reason;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };
  
  // 处理图片上传
  const handleImageUpload = useCallback(async (file: File) => {
    const validation = validateImageFile(file);
    if (!validation.valid) {
      setErrors(prev => ({ ...prev, imageUrl: validation.error }));
      return;
    }

    setIsUploading(true);
    setUploadProgress(0);
    setErrors(prev => ({ ...prev, imageUrl: undefined }));

    try {
      // 压缩图片
      const compressedBlob = await compressImage(file, 5);

      // 创建 File 对象用于上传
      const compressedFile = new File([compressedBlob], file.name, {
        type: 'image/jpeg',
      });

      // 模拟上传进度
      const progressInterval = setInterval(() => {
        setUploadProgress(prev => {
          if (prev >= 90) {
            clearInterval(progressInterval);
            return 90;
          }
          return prev + 10;
        });
      }, 100);

      // 上传到对象存储
      const result = await api.upload.uploadImage(compressedFile);

      clearInterval(progressInterval);
      setUploadProgress(100);
      setFormData(prev => ({ ...prev, imageUrl: result.url }));

      setTimeout(() => {
        setIsUploading(false);
        setUploadProgress(0);
      }, 300);
    } catch (error: any) {
      setErrors(prev => ({ ...prev, imageUrl: error.message || '图片上传失败，请重试' }));
      setIsUploading(false);
    }
  }, []);
  
  // 处理文件选择
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleImageUpload(file);
    }
  };
  
  // 处理拖拽上传
  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleImageUpload(file);
    }
  }, [handleImageUpload]);
  
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };
  
  // 清除图片
  const handleClearImage = () => {
    setFormData(prev => ({ ...prev, imageUrl: '' }));
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };
  
  // 处理表单提交
  const handleSubmit = async () => {
    if (!validateForm()) {
      return;
    }

    // 检查用户是否已登录
    if (!user) {
      setPublishError('请先登录后再发布作品');
      setTimeout(() => {
        router.push('/login');
      }, 1500);
      return;
    }

    setIsPublishing(true);
    setPublishError(null);

    try {
      await api.community.publish({
        trackId: formData.trackId,
        prompt: formData.prompt,
        imageUrl: formData.imageUrl,
        content: formData.content,
      });

      setPublishSuccess(true);
      if (imageKey) {
        clearPendingImage(imageKey);
      }

      // 延迟跳转到社区首页
      setTimeout(() => {
        router.push('/community');
      }, 1500);
    } catch (error: any) {
      // 处理特定的错误类型
      if (error.message?.includes('Unauthorized') || error.message?.includes('未授权')) {
        setPublishError('登录已过期，请重新登录');
        setTimeout(() => {
          router.push('/login');
        }, 2000);
      } else {
        setPublishError(error.message || '发布失败，请稍后重试');
      }
    } finally {
      setIsPublishing(false);
    }
  };
  
  // 处理输入变化
  const handleInputChange = (field: keyof FormData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    // 清除对应字段的错误
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: undefined }));
    }
  };

  // 如果正在加载认证状态或未登录，显示加载状态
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
    <div className='flex h-screen flex-col bg-[#f8fafc] overflow-hidden'>
      <AppHeader />
      <div className='flex flex-1 pt-[80px] overflow-hidden'>
        <Sidebar />
        <main className='flex-1 overflow-y-auto ml-[280px] scrollbar-thin scrollbar-thumb-[#cbd5e1] scrollbar-track-transparent'>
          <div className='min-h-full p-6'>
            <div className='mx-auto max-w-2xl pb-12'>
              {/* 页面标题 */}
              <div className='mb-6'>
                <h1 className='text-2xl font-bold text-[#1e293b]'>发布作品</h1>
                <p className='text-sm text-[#64748b] mt-1'>分享你的创作到社区</p>
              </div>
              
              {/* 成功提示 */}
              {publishSuccess && (
                <div className='mb-6 p-4 bg-green-50 border border-green-200 rounded-xl flex items-center gap-3'>
                  <CheckCircle2 className='h-5 w-5 text-green-500' />
                  <span className='text-green-700'>发布成功！正在跳转到社区...</span>
                </div>
              )}
              
              {/* 错误提示 */}
              {publishError && (
                <div className='mb-6 p-4 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3'>
                  <AlertCircle className='h-5 w-5 text-red-500' />
                  <span className='text-red-700'>{publishError}</span>
                </div>
              )}
              
              {/* 发布表单 */}
              <div className='bg-white rounded-xl border border-[#e2e8f0] p-6 space-y-6 shadow-sm'>
                {/* 图片上传区域 */}
                <div className='space-y-2'>
                  <label className='text-sm font-medium text-[#1e293b]'>
                    图片 <span className='text-red-500'>*</span>
                  </label>
                  
                  {formData.imageUrl ? (
                    <div className='relative rounded-xl overflow-hidden'>
                      <img
                        src={formData.imageUrl}
                        alt='预览'
                        className='w-full h-auto object-contain'
                      />
                      <button
                        onClick={handleClearImage}
                        className='absolute top-2 right-2 p-2 bg-black/50 hover:bg-black/70 text-white rounded-full transition-colors'
                      >
                        <X className='h-4 w-4' />
                      </button>
                    </div>
                  ) : (
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      onDrop={handleDrop}
                      onDragOver={handleDragOver}
                      className={cn(
                        'relative border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors',
                        errors.imageUrl 
                          ? 'border-red-300 bg-red-50' 
                          : 'border-[#e2e8f0] bg-[#f8fafc] hover:border-[#f59e0b] hover:bg-[#f59e0b]/5'
                      )}
                    >
                      <input
                        ref={fileInputRef}
                        type='file'
                        accept='image/jpeg,image/png,image/jpg'
                        onChange={handleFileSelect}
                        className='hidden'
                      />
                      
                      {isUploading ? (
                        <div className='space-y-3'>
                          <div className='h-12 w-12 mx-auto rounded-full bg-[#f59e0b]/10 flex items-center justify-center'>
                            <div className='h-6 w-6 animate-spin rounded-full border-2 border-[#f59e0b] border-t-transparent' />
                          </div>
                          <p className='text-sm text-[#64748b]'>上传中... {uploadProgress}%</p>
                          <div className='w-full max-w-[200px] mx-auto h-2 bg-[#e2e8f0] rounded-full overflow-hidden'>
                            <div 
                              className='h-full bg-[#f59e0b] transition-all duration-300'
                              style={{ width: `${uploadProgress}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className='h-12 w-12 mx-auto rounded-full bg-[#f59e0b]/10 flex items-center justify-center mb-3'>
                            <ImageIcon className='h-6 w-6 text-[#f59e0b]' />
                          </div>
                          <p className='text-sm font-medium text-[#1e293b] mb-1'>
                            点击或拖拽上传图片
                          </p>
                          <p className='text-xs text-[#94a3b8]'>
                            支持 JPG、PNG 格式，最大 5MB
                          </p>
                        </>
                      )}
                    </div>
                  )}
                  
                  {errors.imageUrl && (
                    <p className='text-sm text-red-500 flex items-center gap-1'>
                      <AlertCircle className='h-3 w-3' />
                      {errors.imageUrl}
                    </p>
                  )}
                </div>
                
                {/* 提示词输入 */}
                <div className='space-y-2'>
                  <label className='text-sm font-medium text-[#1e293b]'>
                    提示词 <span className='text-red-500'>*</span>
                  </label>
                  <textarea
                    value={formData.prompt}
                    onChange={(e) => handleInputChange('prompt', e.target.value)}
                    placeholder='描述生成这张图片所使用的提示词...'
                    rows={3}
                    className={cn(
                      'w-full px-4 py-3 rounded-xl border bg-[#f8fafc] text-sm text-[#1e293b] resize-none focus:outline-none focus:ring-2 focus:ring-[#f59e0b]/20 transition-colors placeholder:text-[#94a3b8]',
                      errors.prompt 
                        ? 'border-red-300 focus:border-red-500' 
                        : 'border-[#e2e8f0] focus:border-[#f59e0b]'
                    )}
                  />
                  {errors.prompt && (
                    <p className='text-sm text-red-500 flex items-center gap-1'>
                      <AlertCircle className='h-3 w-3' />
                      {errors.prompt}
                    </p>
                  )}
                </div>
                
                {/* 赛道选择 */}
                <div className='space-y-2'>
                  <label className='text-sm font-medium text-[#1e293b]'>
                    选择赛道 <span className='text-red-500'>*</span>
                  </label>
                  {isLoadingTracks ? (
                    <div className='w-full px-4 py-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] text-sm text-[#94a3b8]'>
                      加载赛道列表中...
                    </div>
                  ) : tracks.length === 0 ? (
                    <div className='w-full px-4 py-3 rounded-xl border border-red-300 bg-red-50 text-sm text-red-500'>
                      暂无可用赛道，请稍后再试
                    </div>
                  ) : (
                    <select
                      value={formData.trackId}
                      onChange={(e) => handleInputChange('trackId', e.target.value)}
                      className={cn(
                        'w-full px-4 py-3 rounded-xl border bg-[#f8fafc] text-sm text-[#1e293b] focus:outline-none focus:ring-2 focus:ring-[#f59e0b]/20 transition-colors',
                        errors.trackId
                          ? 'border-red-300 focus:border-red-500'
                          : 'border-[#e2e8f0] focus:border-[#f59e0b]'
                      )}
                    >
                      <option value=''>请选择赛道</option>
                      {tracks.map(track => (
                        <option key={track.id} value={track.id}>{track.title}</option>
                      ))}
                    </select>
                  )}
                  {errors.trackId && (
                    <p className='text-sm text-red-500 flex items-center gap-1'>
                      <AlertCircle className='h-3 w-3' />
                      {errors.trackId}
                    </p>
                  )}
                </div>
                
                {/* 文字内容 */}
                <div className='space-y-2'>
                  <div className='flex items-center justify-between'>
                    <label className='text-sm font-medium text-[#1e293b]'>
                      文字内容 <span className='text-red-500'>*</span>
                    </label>
                    <span className={cn(
                      'text-xs',
                      formData.content.length > 500 ? 'text-red-500' : 'text-[#94a3b8]'
                    )}>
                      {formData.content.length}/500
                    </span>
                  </div>
                  <textarea
                    value={formData.content}
                    onChange={(e) => handleInputChange('content', e.target.value)}
                    placeholder='分享你的创作想法、灵感来源或作品背后的故事...'
                    rows={5}
                    className={cn(
                      'w-full px-4 py-3 rounded-xl border bg-[#f8fafc] text-sm text-[#1e293b] resize-none focus:outline-none focus:ring-2 focus:ring-[#f59e0b]/20 transition-colors placeholder:text-[#94a3b8]',
                      errors.content 
                        ? 'border-red-300 focus:border-red-500' 
                        : 'border-[#e2e8f0] focus:border-[#f59e0b]'
                    )}
                  />
                  {errors.content && (
                    <p className='text-sm text-red-500 flex items-center gap-1'>
                      <AlertCircle className='h-3 w-3' />
                      {errors.content}
                    </p>
                  )}
                </div>
                
                {/* 发布按钮 */}
                <div className='pt-4 border-t border-[#e2e8f0]'>
                  <Button
                    onClick={handleSubmit}
                    disabled={isPublishing || publishSuccess}
                    className='w-full py-3 h-12 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#f97316] text-white font-medium flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-all'
                  >
                    {isPublishing ? (
                      <>
                        <div className='h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent' />
                        <span>发布中...</span>
                      </>
                    ) : publishSuccess ? (
                      <>
                        <CheckCircle2 className='h-4 w-4' />
                        <span>发布成功</span>
                      </>
                    ) : (
                      <>
                        <Send className='h-4 w-4' />
                        <span>发布作品</span>
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

// 加载状态组件
function PublishFormSkeleton() {
  return (
    <div className='flex h-screen flex-col bg-[#f8fafc]'>
      <AppHeader />
      <div className='flex flex-1 pt-[80px]'>
        <Sidebar />
        <main className='flex-1 flex flex-col transition-all duration-300 overflow-y-auto ml-[280px]'>
          <div className='flex-1 p-6'>
            <div className='mx-auto max-w-2xl'>
              <div className='mb-6'>
                <div className='h-8 w-32 bg-[#f1f5f9] rounded-lg animate-pulse' />
                <div className='h-4 w-48 bg-[#f1f5f9] rounded mt-2 animate-pulse' />
              </div>
              <div className='bg-white rounded-xl border border-[#e2e8f0] p-6 space-y-6 shadow-sm animate-pulse'>
                <div className='h-64 bg-[#f1f5f9] rounded-xl' />
                <div className='h-24 bg-[#f1f5f9] rounded-xl' />
                <div className='h-12 bg-[#f1f5f9] rounded-xl' />
                <div className='h-32 bg-[#f1f5f9] rounded-xl' />
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

// 主页面组件
export default function PublishPage() {
  return (
    <Suspense fallback={<PublishFormSkeleton />}>
      <PublishForm />
    </Suspense>
  );
}
