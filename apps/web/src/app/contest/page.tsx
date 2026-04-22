'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Send, ChevronDown, Upload, CheckCircle2, Download, ZoomIn, X, ZoomOut, RotateCcw, Image as ImageIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AppHeader, Sidebar } from '@/components/layout';
import ReactMarkdown from 'react-markdown';
import { api } from '@/lib/api';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  images?: string[];
  timestamp: Date;
  duration?: string;
  submissionId?: string;
}

// 图片预览组件
interface ImagePreviewProps {
  src: string;
  alt: string;
  isOpen: boolean;
  onClose: () => void;
}

function ImagePreview({ src, alt, isOpen, onClose }: ImagePreviewProps) {
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const wheelHandlerRef = useRef<((e: WheelEvent) => void) | null>(null);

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

    wheelHandlerRef.current = handleWheel;
    const container = containerRef.current;
    container.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      container.removeEventListener('wheel', handleWheel);
    };
  }, [isOpen]);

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

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90"
      onClick={onClose}
    >
      {/* 工具栏 */}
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

      {/* 图片容器 */}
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

      {/* 提示文字 */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 text-white/60 text-sm">
        滚轮缩放 · 拖拽移动 · ESC关闭
      </div>
    </div>
  );
}

// 图片下载函数
async function downloadImage(imageUrl: string, filename?: string) {
  try {
    const response = await fetch(imageUrl);
    if (!response.ok) throw new Error('下载失败');

    const blob = await response.blob();
    const blobUrl = window.URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = blobUrl;

    // 生成文件名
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
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [messages, setMessages] = useState<Message[]>([]);
  const [previewImage, setPreviewImage] = useState<{ src: string; alt: string } | null>(null);
  const [downloadingImages, setDownloadingImages] = useState<Set<string>>(new Set());
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const progressIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  // 自动调整输入框高度
  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
      inputRef.current.style.height = Math.min(inputRef.current.scrollHeight, 200) + 'px';
    }
  }, [prompt]);

  useEffect(() => {
    return () => {
      if (progressIntervalRef.current) {
        clearInterval(progressIntervalRef.current);
      }
    };
  }, []);

  // 新建对话
  const handleNewChat = useCallback(() => {
    setMessages([]);
    setPrompt('');
    setCurrentConversationId(null);
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (progressIntervalRef.current) {
      clearInterval(progressIntervalRef.current);
      progressIntervalRef.current = null;
    }
    setIsGenerating(false);
    setProgress(0);
  }, []);

  // 选择历史对话
  const handleSelectConversation = useCallback(async (conversationId: string) => {
    try {
      setIsGenerating(true);
      setMessages([]);
      const result = await api.conversations.getById(conversationId);
      setMessages(result.conversation.messages.map((msg) => ({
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
    if (!prompt.trim() || isGenerating) return;

    let currentConvId = currentConversationId;
    let isNewConversation = false;
    if (!currentConvId) {
      try {
        const result = await api.conversations.create();
        currentConvId = result.conversation.id;
        setCurrentConversationId(currentConvId);
        isNewConversation = true;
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
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setPrompt('');
    setIsGenerating(true);
    setProgress(0);

    const assistantId = (Date.now() + 1).toString();
    const startTime = Date.now();

    setMessages((prev) => [
      ...prev,
      { id: assistantId, role: 'assistant', content: '', timestamp: new Date() },
    ]);

    progressIntervalRef.current = setInterval(() => {
      setProgress((prev) => (prev >= 90 ? prev : prev + Math.random() * 10));
    }, 400);

    abortControllerRef.current = new AbortController();

    // 更新对话标题（如果是新对话，使用第一条用户消息的前50字符作为标题）
    if (isNewConversation) {
      const title = userMessage.content.slice(0, 50) + (userMessage.content.length > 50 ? '...' : '');
      api.conversations.update(currentConvId, { title }).catch(err => {
        console.error('[Contest] Failed to update conversation title:', err);
      });
    }

    try {
      await api.conversations.addMessage(currentConvId, {
        role: 'user',
        content: userMessage.content,
      });

      let finalContent = '';
      let finalImages: string[] = [];
      let finalConvId = '';

      await api.chat.sendMessage(
        userMessage.content,
        null,
        (chunk) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: m.content + (chunk.content || ''), images: chunk.images?.length ? chunk.images : m.images }
                : m
            )
          );
        },
        async (result) => {
          if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
          setProgress(100);
          finalContent = result.content;
          finalImages = result.images;
          finalConvId = result.conversationId || currentConvId;

          const duration = ((Date.now() - startTime) / 1000).toFixed(1) + 's';
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: result.content, images: result.images, duration, submissionId: 'sub_' + result.messageId }
                : m
            )
          );

          try {
            await api.conversations.addMessage(currentConvId, {
              role: 'assistant',
              content: result.content,
              images: result.images,
              duration,
            });
          } catch (saveError) {
            console.error('[Contest] Failed to save assistant message:', saveError);
          }

          setIsGenerating(false);
          setProgress(0);
          if (finalConvId && finalConvId !== currentConvId) {
            setCurrentConversationId(finalConvId);
          }
          setRefreshTrigger(prev => prev + 1);
        },
        (error) => {
          if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: `生成失败：${error}` } : m))
          );
          setIsGenerating(false);
          setProgress(0);
        },
        abortControllerRef.current.signal
      );
    } catch (e) {
      if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
      if (e instanceof Error && e.name !== 'AbortError') {
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, content: `生成失败：${e.message}` } : m))
        );
      }
      setIsGenerating(false);
      setProgress(0);
    }
  }, [prompt, isGenerating, currentConversationId]);

  // 处理发布到社区 - 跳转到发布表单页面
  const handlePublishToCommunity = useCallback(
    (imageUrl: string, messagePrompt?: string) => {
      // 查找对应图片的用户提示词（从消息历史中找到对应的用户消息）
      let userPrompt = messagePrompt || '';

      if (!userPrompt && messages.length > 0) {
        // 查找包含该图片的AI回复，然后找到对应的用户消息
        for (let i = messages.length - 1; i >= 0; i--) {
          const msg = messages[i];
          if (msg.role === 'assistant' && msg.images?.includes(imageUrl)) {
            // 找到对应的用户消息（应该在AI回复之前）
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

      // 跳转到发布页面，携带图片URL和提示词
      const params = new URLSearchParams();
      params.set('imageUrl', imageUrl);
      if (userPrompt) {
        params.set('prompt', userPrompt);
      }

      router.push(`/community/publish?${params.toString()}`);
    },
    [messages, router]
  );

  // 处理图片下载
  const handleDownloadImage = useCallback(async (imageUrl: string) => {
    setDownloadingImages(prev => new Set([...prev, imageUrl]));
    const success = await downloadImage(imageUrl);
    setDownloadingImages(prev => {
      const newSet = new Set(prev);
      newSet.delete(imageUrl);
      return newSet;
    });

    if (success) {
      // 可以添加成功提示
      console.log('图片下载成功');
    } else {
      alert('图片下载失败，请稍后重试');
    }
  }, []);

  // 处理图片预览
  const handlePreviewImage = useCallback((imageUrl: string, index: number) => {
    setPreviewImage({ src: imageUrl, alt: `AI生成的图片 ${index + 1}` });
  }, []);

  // 关闭预览
  const handleClosePreview = useCallback(() => {
    setPreviewImage(null);
  }, []);

  return (
    <div className='flex h-screen flex-col bg-[#f8fafc] overflow-hidden'>
      <AppHeader />

      {/* 图片预览弹窗 */}
      <ImagePreview
        src={previewImage?.src || ''}
        alt={previewImage?.alt || ''}
        isOpen={!!previewImage}
        onClose={handleClosePreview}
      />

      <div className='flex flex-1 pt-[80px] overflow-hidden'>
        <Sidebar onNewChat={handleNewChat} onSelectConversation={handleSelectConversation} currentConversationId={currentConversationId} refreshTrigger={refreshTrigger} />

        <main className='flex-1 flex flex-col overflow-hidden ml-[280px]'>
          <div className='flex-1 overflow-y-auto p-6 scrollbar-thin scrollbar-thumb-[#cbd5e1] scrollbar-track-transparent'>
            <div className='mx-auto flex max-w-3xl flex-col gap-6'>
              {messages.length === 0 && !isGenerating && (
                <div className='flex flex-col items-center justify-center py-16 text-center'>
                  <div className='mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#B9FF66]'>
                    <span className='text-3xl'>✨</span>
                  </div>
                  <h2 className='mb-2 text-xl font-semibold text-[#1e293b]'>AI 创作助手</h2>
                  <p className='text-sm text-[#64748b] max-w-md'>输入你的创意描述，AI 将为你生成独特的图片作品</p>
                </div>
              )}

              {messages.filter(message => !(message.role === 'assistant' && !message.content && isGenerating)).map((message) => (
                <div key={message.id} className='flex flex-col gap-4'>
                  {message.role === 'user' ? (
                    <div className='flex justify-end'>
                      <div className='max-w-[80%] rounded-2xl rounded-br-sm bg-white px-5 py-3 text-sm font-medium text-[#1e293b] shadow-sm border border-[#e2e8f0]'>
                        {message.content}
                      </div>
                    </div>
                  ) : (
                    <div className='flex flex-col gap-3'>
                      <div className='flex items-center gap-3'>
                        <div className='flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#f59e0b] to-[#f97316]'>
                          <span className='text-sm font-semibold text-white'>A</span>
                        </div>
                        <div className='flex flex-col'>
                          <span className='text-sm font-medium text-[#1e293b]'>我是Agent001</span>
                          {message.duration && (
                            <span className='text-xs text-[#94a3b8]'>总共用时 ({message.duration})</span>
                          )}
                        </div>
                        <button className='ml-auto' aria-label='更多选项'>
                          <ChevronDown className='h-4 w-4 text-[#94a3b8]' />
                        </button>
                      </div>

                      <div className='pl-12'>
                        <div className='mb-3 text-sm text-[#475569] prose prose-sm max-w-none'>
                          <ReactMarkdown>{message.content}</ReactMarkdown>
                        </div>

                        {message.images && (
                          <div className='grid grid-cols-2 gap-3'>
                            {message.images.map((img, idx) => (
                              <div key={idx} className='relative overflow-hidden rounded-3xl bg-[#f1f5f9] group'>
                                {/* 图片预览层 */}
                                <div
                                  className='cursor-zoom-in'
                                  onClick={() => handlePreviewImage(img, idx)}
                                >
                                  <img
                                    src={img}
                                    alt={`AI生成的图片 ${idx + 1}`}
                                    className='h-auto w-full object-cover transition-transform duration-300 group-hover:scale-105'
                                    loading='lazy'
                                    onError={(e) => {
                                      (e.target as HTMLImageElement).src =
                                        'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="400" height="400"%3E%3Crect width="400" height="400" fill="%23f1f5f9"/%3E%3Ctext x="50%25" y="50%25" text-anchor="middle" dy=".3em" fill="%2394a3b8" font-size="16"%3E图片加载失败%3C/text%3E%3C/svg%3E';
                                    }}
                                  />
                                  {/* 悬停遮罩 */}
                                  <div className='absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors duration-300 flex items-center justify-center opacity-0 group-hover:opacity-100'>
                                    <div className='bg-white/90 rounded-full p-2 shadow-lg transform scale-90 group-hover:scale-100 transition-transform duration-300'>
                                      <ZoomIn className='h-5 w-5 text-[#1e293b]' />
                                    </div>
                                  </div>
                                </div>

                                {/* 操作按钮栏 */}
                                <div className='absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-3 flex gap-2'>
                                  {/* 下载按钮 */}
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

                                  {/* 编辑按钮 */}
                                  <Button
                                    size='sm'
                                    variant='secondary'
                                    className='flex-1 gap-1.5 rounded-full text-xs bg-white/90 text-[#1e293b] hover:bg-white'
                                    onClick={(e) => { e.stopPropagation(); router.push(`/image-editor?imageUrl=${encodeURIComponent(img)}&returnUrl=${encodeURIComponent('/contest')}`); }}
                                  >
                                    <ImageIcon className='h-3 w-3' />
                                    编辑
                                  </Button>

                                  {/* 发布按钮 */}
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
                      <span className='text-sm font-semibold text-white'>A</span>
                    </div>
                    <div className='flex flex-col'>
                      <span className='text-sm font-medium text-[#1e293b]'>我是Agent001</span>
                      <span className='text-xs text-[#94a3b8]'>生成中...</span>
                    </div>
                  </div>
                  <div className='pl-12'>
                    <div className='flex items-center gap-3'>
                      <div className='h-2 flex-1 overflow-hidden rounded-full bg-[#e2e8f0]'>
                        <div
                          className='h-full rounded-full bg-gradient-to-r from-[#f59e0b] to-[#f97316] transition-all duration-300'
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                      <span className='text-xs font-medium text-[#64748b]'>{Math.round(progress)}%</span>
                    </div>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          </div>

          <div className='border-t border-[#e2e8f0] bg-white p-4'>
            <div className='relative flex items-end gap-3'>
              <div className='relative flex-1'>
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
                  placeholder='输入你的创作提示词...'
                  className='flex min-h-[48px] max-h-[200px] w-full resize-none rounded-2xl border border-[#e2e8f0] bg-[#f8fafc] pl-4 pr-14 py-3 text-sm text-[#1e293b] placeholder:text-[#94a3b8] focus:border-[#f59e0b] focus:outline-none focus:ring-2 focus:ring-[#f59e0b]/20'
                  rows={1}
                  aria-label='输入创作提示词'
                />
                <div className='absolute right-2 top-1/2 -translate-y-1/2'>
                  <Button
                    onClick={handleGenerate}
                    disabled={!prompt.trim() || isGenerating}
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
            <p className='mx-auto mt-2 max-w-3xl text-center text-xs text-[#94a3b8]'>AI生成内容，仅供参考</p>
          </div>
        </main>
      </div>
    </div>
  );
}
