'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Send, ChevronDown, Upload, Download, ZoomIn, X, ZoomOut, RotateCcw, User, AlertCircle, Sparkles, Image as ImageIcon, Wand2, Cpu, Type, Pencil, Grid3X3 } from 'lucide-react';
import { cn, storePendingImage } from '@/lib/utils';
import { AppHeader, Sidebar } from '@/components/layout';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useTrack } from '@/lib/track-context';
import { ImageEditorCard } from '@/components/chat/ImageEditorCard';
import ReactMarkdown from 'react-markdown';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  images?: string[];
  timestamp: Date;
  duration?: string;
  submissionId?: string;
}

function ImagePreview({ src, alt, isOpen, onClose }: {
  src: string;
  alt: string;
  isOpen: boolean;
  onClose: () => void;
}) {
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setScale(1);
      setPosition({ x: 0, y: 0 });
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleZoomIn = () => setScale(prev => Math.min(prev * 1.2, 5));
  const handleZoomOut = () => setScale(prev => Math.max(prev / 1.2, 0.5));
  const handleReset = () => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (scale > 1) {
      setIsDragging(true);
      setDragStart({ x: e.clientX - position.x, y: e.clientY - position.y });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging && scale > 1) {
      setPosition({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y
      });
    }
  };

  const handleMouseUp = () => setIsDragging(false);

  useEffect(() => {
    if (!isOpen || !containerRef.current) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.deltaY < 0) {
        setScale(prev => Math.min(prev * 1.2, 5));
      } else {
        setScale(prev => Math.max(prev / 1.2, 0.5));
      }
    };

    const container = containerRef.current;
    container.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      container.removeEventListener('wheel', handleWheel);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90"
      onClick={onClose}
    >
      <div className="absolute top-4 right-4 flex items-center gap-2 z-10">
        <div className="flex items-center gap-1 bg-white/10 backdrop-blur-sm rounded-lg p-1">
          <button
            onClick={(e) => { e.stopPropagation(); handleZoomOut(); }}
            className="p-2 rounded-md hover:bg-white/20 text-white transition-colors"
            title="缩小"
          >
            <ZoomOut className="h-5 w-5" />
          </button>
          <span className="text-white text-sm px-2 min-w-[60px] text-center">
            {Math.round(scale * 100)}%
          </span>
          <button
            onClick={(e) => { e.stopPropagation(); handleZoomIn(); }}
            className="p-2 rounded-md hover:bg-white/20 text-white transition-colors"
            title="放大"
          >
            <ZoomIn className="h-5 w-5" />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); handleReset(); }}
            className="p-2 rounded-md hover:bg-white/20 text-white transition-colors"
            title="重置"
          >
            <RotateCcw className="h-5 w-5" />
          </button>
        </div>
        <button
          onClick={(e) => { e.stopPropagation(); onClose(); }}
          className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
          title="关闭"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div
        ref={containerRef}
        className={cn(
          "relative max-w-[90vw] max-h-[90vh] overflow-hidden",
          scale > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in"
        )}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        <img
          src={src}
          alt={alt}
          className="max-w-full max-h-[90vh] object-contain transition-transform duration-150"
          style={{
            transform: `translate(${position.x}px, ${position.y}px) scale(${scale})`,
          }}
          draggable={false}
        />
      </div>

      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 text-white/60 text-sm">
        滚轮缩放 · 拖拽移动 · ESC关闭
      </div>
    </div>
  );
}

async function downloadImage(imageUrl: string, filename?: string) {
  try {
    const response = await fetch(imageUrl);
    if (!response.ok) throw new Error('下载失败');

    const blob = await response.blob();
    const blobUrl = window.URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = blobUrl;

    const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
    const extension = blob.type === 'image/png' ? 'png' :
      blob.type === 'image/jpeg' ? 'jpg' :
        blob.type === 'image/webp' ? 'webp' : 'png';
    link.download = filename || `AI生成图片_${timestamp}.${extension}`;

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    window.URL.revokeObjectURL(blobUrl);
    return true;
  } catch (error) {
    console.error('下载图片失败:', error);
    return false;
  }
}

export default function ContestPage() {
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();
  const { selectedTrackId } = useTrack();
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [previewImage, setPreviewImage] = useState<{ src: string; alt: string } | null>(null);
  const [editingImage, setEditingImage] = useState<{ src: string; alt: string } | null>(null);
  const [downloadingImages, setDownloadingImages] = useState<Set<string>>(new Set());
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [showTokenDialog, setShowTokenDialog] = useState(false);
  const [uploadedImages, setUploadedImages] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // 处理赛道变化
  const handleTrackChange = useCallback((trackId: string | null) => {
    console.log('[ContestPage] Track changed:', trackId);
    // 如果选择了赛道，跳转到首页进行对话
    if (trackId) {
      router.push('/');
    }
  }, [router]);

  useEffect(() => {
    if (!isAuthLoading && !user) {
      router.push('/login');
    }
  }, [user, isAuthLoading, router]);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
      inputRef.current.style.height = Math.min(inputRef.current.scrollHeight, 200) + 'px';
    }
  }, [prompt]);

  const handleNewChat = useCallback(() => {
    setMessages([]);
    setCurrentConversationId(null);
  }, []);

  const handleSelectConversation = useCallback(async (conversationId: string) => {
    try {
      setIsGenerating(true);
      setMessages([]);
      const result = await api.conversations.getById(conversationId);
      setMessages(result.conversation.messages.map((msg: {
        id: string;
        role: string;
        content: string;
        images?: string[];
        timestamp: string;
        duration?: string;
      }) => ({
        id: msg.id,
        role: msg.role as 'user' | 'assistant',
        content: msg.content,
        images: msg.images || [],
        timestamp: new Date(msg.timestamp),
        duration: msg.duration,
      })));
      setCurrentConversationId(conversationId);
    } catch (error) {
      console.error('[Contest] Failed to load conversation:', error);
      alert('加载对话失败，请重试');
    } finally {
      setIsGenerating(false);
    }
  }, []);

  const handleGenerate = useCallback(async () => {
    if ((!prompt.trim() && uploadedImages.length === 0) || isGenerating) return;

    let currentConvId = currentConversationId;
    const isNewConversation = !currentConvId;

    if (!currentConvId) {
      try {
        const result = await api.conversations.create();
        currentConvId = result.conversation.id;
        setCurrentConversationId(result.conversation.id);
      } catch (error) {
        console.error('[Contest] Failed to create conversation:', error);
        alert('创建对话失败，请重试');
        return;
      }
    }

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: prompt,
      images: uploadedImages.length > 0 ? uploadedImages : undefined,
      timestamp: new Date(),
    };

    // 先添加用户消息到界面显示
    setMessages((prev) => [...prev, userMessage]);

    // 构建历史消息，包含当前消息的图片
    const historyMessages = [
      ...messages.map(m => ({
        role: m.role,
        content: m.content,
        images: m.images || [],
      })),
      // 添加当前用户消息到历史，包含图片
      {
        role: 'user' as const,
        content: userMessage.content,
        images: userMessage.images || [],
      }
    ];
    setPrompt('');
    setUploadedImages([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setIsGenerating(true);
    const startTime = Date.now();

    try {
      const result = await api.gemini.sendMessage(
        userMessage.content,
        currentConvId,
        historyMessages,
        undefined,
        120000,
        selectedTrackId
      );

      const duration = ((Date.now() - startTime) / 1000).toFixed(1) + 's';

      const assistantMessage: Message = {
        id: result.message_id,
        role: 'assistant',
        content: result.content || '图片生成完成',
        images: result.images || [],
        timestamp: new Date(),
        duration,
        submissionId: 'sub_' + Date.now(),
      };

      setMessages((prev) => [...prev, assistantMessage]);

      // 如果是新对话，使用用户第一句提示词的前20个字符作为标题
      if (isNewConversation) {
        const title = userMessage.content.slice(0, 20) + (userMessage.content.length > 20 ? '...' : '');
        try {
          await api.conversations.update(currentConvId, { title });
        } catch (err) {
          console.error('[Contest] Failed to update conversation title:', err);
        }
      }
      setRefreshTrigger(Date.now());

    } catch (error) {
      if (error instanceof Error && (error as Error & { code?: string }).code === 'API_TOKEN_REQUIRED') {
        setShowTokenDialog(true);
        setMessages((prev) => prev.slice(0, -1));
      } else {
        console.error('Generation error:', error);
        const errorMessage: Message = {
          id: Date.now().toString(),
          role: 'assistant',
          content: '生成失败，请稍后重试',
          timestamp: new Date(),
        };
        setMessages((prev) => [...prev, errorMessage]);
      }
    } finally {
      setIsGenerating(false);
    }
  }, [prompt, isGenerating, currentConversationId, messages, uploadedImages]);

  const handlePublishToCommunity = useCallback(
    (imageUrl: string, messagePrompt?: string) => {
      let userPrompt = messagePrompt || '';

      if (!userPrompt && messages.length > 0) {
        for (let i = messages.length - 1; i >= 0; i--) {
          const msg = messages[i];
          if (msg.role === 'assistant' && msg.images?.includes(imageUrl)) {
            for (let j = i - 1; j >= 0; j--) {
              if (messages[j].role === 'user') {
                userPrompt = messages[j].content;
                break;
              }
            }
            break;
          }
        }
      }

      const imageKey = storePendingImage(imageUrl, userPrompt || undefined);
      router.push(`/community/publish?imageKey=${imageKey}`);
    },
    [messages, router]
  );

  const handleDownloadImage = useCallback(async (imageUrl: string) => {
    setDownloadingImages(prev => new Set([...prev, imageUrl]));
    const success = await downloadImage(imageUrl);
    setDownloadingImages(prev => {
      const newSet = new Set(prev);
      newSet.delete(imageUrl);
      return newSet;
    });

    if (!success) {
      alert('图片下载失败，请稍后重试');
    }
  }, []);

  const handlePreviewImage = useCallback((imageUrl: string, index: number) => {
    setPreviewImage({ src: imageUrl, alt: `AI生成的图片 ${index + 1}` });
  }, []);

  const handleEditImage = useCallback((imageUrl: string, index: number) => {
    setEditingImage({ src: imageUrl, alt: `AI生成的图片 ${index + 1}` });
  }, []);

  const handleImageUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    // 限制最多上传 5 张图片
    const remainingSlots = 5 - uploadedImages.length;
    if (remainingSlots <= 0) {
      alert('最多只能上传 5 张图片');
      return;
    }

    const filesToProcess = Math.min(files.length, remainingSlots);

    for (let i = 0; i < filesToProcess; i++) {
      const file = files[i];

      if (!file.type.startsWith('image/')) {
        alert(`"${file.name}" 不是图片文件，已跳过`);
        continue;
      }

      if (file.size > 10 * 1024 * 1024) {
        alert(`"${file.name}" 超过 10MB 限制，已跳过`);
        continue;
      }

      const reader = new FileReader();
      reader.onload = (event) => {
        const base64 = event.target?.result as string;
        setUploadedImages((prev) => [...prev, base64]);
      };
      reader.readAsDataURL(file);
    }

    // 清空 input 以便可以再次选择相同文件
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [uploadedImages.length]);

  const handleRemoveUploadedImage = useCallback((index: number) => {
    setUploadedImages((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const handleUploadClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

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

      <ImagePreview
        src={previewImage?.src || ''}
        alt={previewImage?.alt || ''}
        isOpen={!!previewImage}
        onClose={() => setPreviewImage(null)}
      />

      {editingImage && (
        <ImageEditorCard
          imageUrl={editingImage.src}
          onClose={() => setEditingImage(null)}
          onSave={(dataUrl) => {
            setEditingImage(null);
            setUploadedImages(prev => [...prev, dataUrl]);
          }}
        />
      )}

      <div className='flex flex-1 pt-[80px]'>
        <Sidebar
          onNewChat={handleNewChat}
          onSelectConversation={handleSelectConversation}
          currentConversationId={currentConversationId}
          refreshTrigger={refreshTrigger}
          selectedTrack={selectedTrackId}
          onTrackChange={handleTrackChange}
        />

        <main className='flex-1 flex flex-col ml-[280px] h-[calc(100vh-80px)] main-content bg-white'>
          {/* 响应式调整 */}
          <style jsx>{`
            @media (max-width: 768px) {
              .main-content {
                margin-left: 0 !important;
              }
              /* 直接选择 Sidebar 组件 */
              :global(> div > div:first-child) {
                display: none;
              }
              .message-images {
                grid-template-columns: 1fr !important;
              }
              .top-bar {
                padding: 0.75rem 1rem;
              }
              .top-bar-content {
                flex-direction: column;
                gap: 0.5rem;
                align-items: flex-start;
              }
              .input-container {
                padding: 0.75rem 1rem;
              }
            }
            @media (min-width: 769px) and (max-width: 1024px) {
              .main-content {
                margin-left: 240px !important;
              }
              .message-images {
                grid-template-columns: 1fr !important;
              }
            }
          `}</style>
          <div className='border-b border-[#e2e8f0] bg-gray-100 px-6 py-3 flex items-center justify-between top-bar shrink-0'>
            <div className='flex items-center gap-2 top-bar-content'>
              <span className='text-sm font-medium text-[#1e293b]'>当前助手：gemini-2.5-flash-image</span>
            </div>
          </div>
          <div className='flex-1 overflow-y-auto p-6 scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-transparent min-h-0'>
            <div className='mx-auto flex max-w-3xl flex-col gap-6'>
              {messages.length === 0 && !isGenerating && (
                <div className='flex flex-col items-center justify-center py-16 text-center'>
                  <div className='h-16 w-16 rounded-2xl bg-gradient-to-br from-[#f59e0b] to-[#f97316] flex items-center justify-center mb-4'>
                    <Sparkles className='h-8 w-8 text-white' />
                  </div>
                  <h2 className='mb-2 text-xl font-semibold text-[#1e293b]'>Gemini AI 创作助手</h2>
                  <p className='text-sm text-[#64748b] max-w-md'>
                    输入你的创意描述，AI 将为你生成独特的图片作品。支持图片编辑和修改。
                  </p>
                </div>
              )}

              {messages.map((message) => (
                <div key={message.id} className='flex flex-col gap-4'>
                  {message.role === 'user' ? (
                    <div className='flex justify-end'>
                      <div className='max-w-[80%] flex flex-col gap-2 items-end'>
                        {message.images && message.images.length > 0 && (
                          <div className='flex flex-wrap gap-2 justify-end'>
                            {message.images.map((img, idx) => (
                              <div
                                key={idx}
                                className='relative overflow-hidden rounded-xl bg-[#f1f5f9] cursor-zoom-in'
                                onClick={() => handlePreviewImage(img, idx)}
                              >
                                <img
                                  src={img}
                                  alt={`用户上传的图片 ${idx + 1}`}
                                  className='h-32 w-auto object-cover'
                                  loading='lazy'
                                />
                              </div>
                            ))}
                          </div>
                        )}
                        {message.content && (
                          <div className='rounded-2xl rounded-br-sm bg-[#1e293b] px-5 py-3 text-sm font-medium text-white shadow-sm'>
                            {message.content}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className='flex flex-col gap-3'>
                      <div className='flex items-center gap-3'>
                        <div className='flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#f59e0b] to-[#f97316]'>
                          <span className='text-sm font-semibold text-white'>G</span>
                        </div>
                        <div className='flex flex-col'>
                          <span className='text-sm font-medium text-[#1e293b]'>Gemini</span>
                          {message.duration && (
                            <span className='text-xs text-[#94a3b8]'>用时 {message.duration}</span>
                          )}
                        </div>
                      </div>

                      <div className='pl-12'>
                        {message.content && (
                          <div className='mb-3 text-sm text-[#475569] prose prose-sm max-w-none'>
                            <ReactMarkdown>{message.content}</ReactMarkdown>
                          </div>
                        )}

                        {message.images && message.images.length > 0 && (
                          <div className='grid grid-cols-2 gap-3 message-images'>
                            {message.images.map((img, idx) => (
                              <div key={idx} className='relative overflow-hidden rounded-3xl bg-[#f1f5f9] group'>
                                <div
                                  className='cursor-pointer'
                                  onClick={() => handleEditImage(img, idx)}
                                >
                                  <img
                                    src={img}
                                    alt={`AI生成的图片 ${idx + 1}`}
                                    className='h-auto w-full object-cover transition-transform duration-300 group-hover:scale-105'
                                    loading='lazy'
                                    crossOrigin='anonymous'
                                    onError={(e) => {
                                      (e.target as HTMLImageElement).src =
                                        'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="400" height="400"%3E%3Crect width="400" height="400" fill="%23f1f5f9"/%3E%3Ctext x="50%25" y="50%25" text-anchor="middle" dy=".3em" fill="%2394a3b8" font-size="16"%3E图片加载失败%3C/text%3E%3C/svg%3E';
                                    }}
                                  />
                                  <div className='absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors duration-300 flex items-center justify-center opacity-0 group-hover:opacity-100'>
                                    <div className='bg-white/90 rounded-full p-2 shadow-lg transform scale-90 group-hover:scale-100 transition-transform duration-300'>
                                      <Pencil className='h-5 w-5 text-[#1e293b]' />
                                    </div>
                                  </div>
                                </div>

                                <div className='absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-3 flex gap-2'>
                                  <Button
                                    size='sm'
                                    variant='secondary'
                                    className='flex-1 gap-1.5 rounded-full text-xs bg-white/90 text-[#1e293b] hover:bg-white'
                                    onClick={(e) => { e.stopPropagation(); handleDownloadImage(img); }}
                                    disabled={downloadingImages.has(img)}
                                  >
                                    {downloadingImages.has(img) ? (
                                      <div className='h-3 w-3 animate-spin rounded-full border-2 border-[#1e293b] border-t-transparent' />
                                    ) : (
                                      <Download className='h-3 w-3' />
                                    )}
                                    下载
                                  </Button>

                                  <Button
                                    size='sm'
                                    className='flex-1 gap-1.5 rounded-full text-xs bg-white/90 text-[#1e293b] hover:bg-white'
                                    onClick={(e) => { e.stopPropagation(); handlePublishToCommunity(img); }}
                                  >
                                    <Upload className='h-3 w-3' />
                                    发布
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {isGenerating && (
                <div className='flex flex-col gap-3'>
                  <div className='flex items-center gap-3'>
                    <div className='flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#f59e0b] to-[#f97316]'>
                      <span className='text-sm font-semibold text-white'>G</span>
                    </div>
                    <div className='flex flex-col'>
                      <span className='text-sm font-medium text-[#1e293b]'>Gemini</span>
                      <span className='text-xs text-[#94a3b8]'>生成中...</span>
                    </div>
                  </div>
                  <div className='pl-12'>
                    <div className='flex items-center gap-3'>
                      <div className='h-2 w-20 rounded-full bg-[#e2e8f0] animate-pulse'></div>
                      <span className='text-xs font-medium text-[#64748b]'>思考中...</span>
                    </div>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          </div>

          <div className='border-t border-[#e2e8f0] bg-white p-4 input-container shrink-0'>
            <div className='w-full'>
              {uploadedImages.length > 0 && (
                <div className='flex gap-2 mb-3 flex-wrap max-h-[100px] overflow-y-auto scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-transparent'>
                  {uploadedImages.map((img, index) => (
                    <div key={index} className='relative group shrink-0'>
                      <img
                        src={img}
                        alt={`Uploaded preview ${index + 1}`}
                        className='h-16 w-16 object-cover rounded-lg border border-[#e2e8f0]'
                      />
                      <button
                        onClick={() => handleRemoveUploadedImage(index)}
                        className='absolute -top-2 -right-2 h-5 w-5 bg-red-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity'
                      >
                        <X className='h-3 w-3' />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className='relative flex items-center gap-2'>
                <div className='flex items-center gap-1'>
                  <input
                    type='file'
                    ref={fileInputRef}
                    onChange={handleImageUpload}
                    accept='image/*'
                    className='hidden'
                  />
                  <button
                    onClick={handleUploadClick}
                    className='p-2 rounded-lg hover:bg-[#f1f5f9] transition-colors'
                    title='上传图片'
                  >
                    <ImageIcon className='h-4 w-4 text-[#64748b]' />
                  </button>
                  <button
                    className='p-2 rounded-lg hover:bg-[#f1f5f9] transition-colors'
                    title='选择模型'
                  >
                    <Cpu className='h-4 w-4 text-[#64748b]' />
                  </button>
                  <button
                    className='p-2 rounded-lg hover:bg-[#f1f5f9] transition-colors'
                    title='润色提示词'
                  >
                    <Wand2 className='h-4 w-4 text-[#10b981]' />
                  </button>
                </div>
                <div className='flex-1'>
                  <textarea
                    ref={inputRef}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleGenerate();
                      }
                    }}
                    placeholder='你好，我是默认助手，你可以立刻开始跟我聊天'
                    disabled={isGenerating}
                    className='flex min-h-[48px] max-h-[200px] w-full resize-none rounded-2xl border border-[#e2e8f0] bg-[#f8fafc] pl-4 pr-14 py-3 text-sm text-[#1e293b] placeholder:text-[#94a3b8] focus:border-[#f59e0b] focus:outline-none focus:ring-2 focus:ring-[#f59e0b]/20 disabled:opacity-50'
                    rows={1}
                    aria-label='输入创作提示词'
                  />
                  <div className='absolute right-2 top-1/2 -translate-y-1/2'>
                    <Button
                      onClick={handleGenerate}
                      disabled={(!prompt.trim() && uploadedImages.length === 0) || isGenerating}
                      className='h-8 w-8 shrink-0 rounded-lg bg-gradient-to-r from-[#f59e0b] to-[#f97316] text-white hover:opacity-90 disabled:opacity-50'
                      aria-label={isGenerating ? '生成中' : '发送'}
                    >
                      {isGenerating ? (
                        <div className='h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent' />
                      ) : (
                        <Send className='h-4 w-4' />
                      )}
                    </Button>
                  </div>
                </div>
              </div>
              <p className='mt-2 text-center text-xs text-[#94a3b8]'>AI生成内容，仅供参考</p>
            </div>
          </div>
        </main>
      </div>

      <Dialog open={showTokenDialog} onOpenChange={(open) => setShowTokenDialog(open)}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle className='flex items-center gap-2 text-[#1e293b]'>
              <AlertCircle className='h-5 w-5 text-amber-500' />
              需要配置 API Token
            </DialogTitle>
            <DialogDescription className='text-[#64748b]'>
              您需要先在个人主页中配置中转站 API Token 才能使用 AI 功能。
            </DialogDescription>
          </DialogHeader>
          <div className='flex gap-3 mt-4'>
            <Button
              variant='outline'
              className='flex-1'
              onClick={() => setShowTokenDialog(false)}
            >
              稍后再说
            </Button>
            <Button
              className='flex-1 gap-2 bg-[#1e293b] hover:bg-[#334155]'
              onClick={() => {
                setShowTokenDialog(false);
                router.push('/profile');
              }}
            >
              <User className='h-4 w-4' />
              去配置
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}