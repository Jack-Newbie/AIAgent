'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Send, ChevronDown, Upload, CheckCircle2, Plus, Mic, User, AlertCircle, Image as ImageIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AppHeader, Sidebar } from '@/components/layout';
import { safeLocalStorage } from '@/lib/error-handler';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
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

// 从 localStorage 加载已发布图片
const loadPublishedImages = (): Set<string> => {
  if (typeof window === 'undefined') return new Set();
  const stored = safeLocalStorage.getJSON<string[]>('publishedImages', []);
  return new Set(stored);
};

// 保存已发布图片到 localStorage
const savePublishedImages = (images: Set<string>) => {
  if (typeof window === 'undefined') return;
  safeLocalStorage.setJSON('publishedImages', [...images]);
};

// 转换图片 URL 为代理 URL（解决跨域问题）
const getProxiedImageUrl = (url: string): string => {
  if (!url) return '';
  // 如果已经是代理 URL 或 data URL，直接返回
  if (url.startsWith('/api/proxy-image') || url.startsWith('data:')) {
    return url;
  }
  // 如果是 Dify 图片 URL，使用代理
  if (url.includes('dify.ai')) {
    return `/api/proxy-image?url=${encodeURIComponent(url)}`;
  }
  return url;
};

export default function HomePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading: isAuthLoading } = useAuth();
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [messages, setMessages] = useState<Message[]>([]);
  const [publishedImages, setPublishedImages] = useState<Set<string>>(new Set());
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [dbConversationId, setDbConversationId] = useState<string | null>(null);
  const [difyConversationId, setDifyConversationId] = useState<string | null>(null);
  const [streamingContent, setStreamingContent] = useState('');
  const [streamingImages, setStreamingImages] = useState<string[]>([]);
  const [showTokenDialog, setShowTokenDialog] = useState(false);
  const [isLoadingConversation, setIsLoadingConversation] = useState(false);
  const [sidebarRefreshTrigger, setSidebarRefreshTrigger] = useState(0);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const progressIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const startTimeRef = useRef<number>(0);

  // 登录检查
  useEffect(() => {
    if (!isAuthLoading && !user) {
      router.push('/login');
    }
  }, [user, isAuthLoading, router]);

  // 初始化时从 localStorage 加载已发布图片
  useEffect(() => {
    setPublishedImages(loadPublishedImages());
  }, []);

  // 监听 showTokenDialog 变化

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, streamingContent, scrollToBottom]);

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
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  // 创建新对话
  const createNewConversation = useCallback(async () => {
    try {
      const result = await api.conversations.create();
      setDbConversationId(result.conversation.id);
      setDifyConversationId(null);
      setMessages([]);
      return result.conversation.id;
    } catch (error) {
      console.error('[Page] Failed to create conversation:', error);
      return null;
    }
  }, []);

  // 加载对话
  const loadConversation = useCallback(async (conversationId: string) => {
    try {
      setIsLoadingConversation(true);
      const result = await api.conversations.getById(conversationId);
      setDbConversationId(result.conversation.id);
      setMessages(result.conversation.messages.map(msg => ({
        id: msg.id,
        role: msg.role as 'user' | 'assistant',
        content: msg.content,
        images: msg.images,
        timestamp: new Date(msg.timestamp),
        duration: msg.duration,
      })));
    } catch (error) {
      console.error('[Page] Failed to load conversation:', error);
    } finally {
      setIsLoadingConversation(false);
    }
  }, []);

  // 从 URL 参数加载对话
  useEffect(() => {
    if (user && searchParams) {
      const conversationId = searchParams.get('conversation');
      if (conversationId) {
        loadConversation(conversationId);
        router.replace('/');
      }
    }
  }, [user, searchParams, loadConversation, router]);

  const handleGenerate = useCallback(async () => {
    if (!prompt.trim() || isGenerating) return;

    // 如果没有当前对话，先创建一个
    let currentConversationId = dbConversationId;
    let isNewConversation = false;
    if (!currentConversationId) {
      currentConversationId = await createNewConversation();
      if (!currentConversationId) {
        alert('创建对话失败，请稍后重试');
        return;
      }
      isNewConversation = true;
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
    setStreamingContent('');
    setStreamingImages([]);
    startTimeRef.current = Date.now();

    // 模拟进度条
    progressIntervalRef.current = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 90) {
          return prev;
        }
        return prev + Math.random() * 10;
      });
    }, 500);

    // 创建 AbortController
    abortControllerRef.current = new AbortController();

    // 更新对话标题（如果是新对话，使用第一条用户消息的前50字符作为标题）
    if (isNewConversation) {
      const title = userMessage.content.slice(0, 50) + (userMessage.content.length > 50 ? '...' : '');
      api.conversations.update(currentConversationId, { title }).catch(err => {
        console.error('[Page] Failed to update conversation title:', err);
      });
    }

    try {
      // 先保存用户消息到数据库
      await api.conversations.addMessage(currentConversationId, {
        role: 'user',
        content: userMessage.content,
      });

      let assistantMessageId = '';
      let finalContent = '';
      let finalImages: string[] = [];
      let finalConversationId = '';

      await api.chat.sendMessage(
        userMessage.content,
        difyConversationId,
        (chunk) => {
          if (chunk.content) {
            setStreamingContent((prev) => prev + chunk.content);
            finalContent += chunk.content;
          }
          if (chunk.images && chunk.images.length > 0) {
            setStreamingImages(chunk.images);
            finalImages = chunk.images;
          }
          if (chunk.conversationId) {
            finalConversationId = chunk.conversationId;
          }
        },
        (result) => {
          finalContent = result.content;
          finalImages = result.images;
          finalConversationId = result.conversationId;
          assistantMessageId = result.messageId;
        },
        (error) => {
          console.error('Chat error:', error);
        },
        abortControllerRef.current.signal
      );

      // 更新 Dify 对话 ID
      if (finalConversationId) {
        setDifyConversationId(finalConversationId);
      }

      // 计算生成用时
      const duration = ((Date.now() - startTimeRef.current) / 1000).toFixed(1) + 's';

      // 清空流式响应状态，防止与最终消息重复显示
      setStreamingContent('');
      setStreamingImages([]);

      // 添加助手消息到列表
      const assistantMessage: Message = {
        id: assistantMessageId || Date.now().toString(),
        role: 'assistant',
        content: finalContent || '图片生成完成',
        images: finalImages,
        timestamp: new Date(),
        duration,
        submissionId: 'sub_' + Date.now(),
      };

      setMessages((prev) => [...prev, assistantMessage]);

      // 注意：助手消息已由后端 chat API 自动保存，前端无需重复保存
      // 后端在 apps/web/src/app/api/chat/route.ts 中处理保存逻辑

      // 刷新Sidebar对话列表
      setSidebarRefreshTrigger(Date.now());

      // 注意：文生图数据已由后端 chat API 自动保存，前端无需重复保存
      // 后端在 apps/web/src/app/api/chat/route.ts 中处理保存逻辑
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        const cancelMessage: Message = {
          id: Date.now().toString(),
          role: 'assistant',
          content: '生成已取消',
          timestamp: new Date(),
        };
        setMessages((prev) => [...prev, cancelMessage]);
      } else if (error instanceof Error && ((error as Error & { code?: string }).code === 'API_TOKEN_REQUIRED' || error.message?.includes('API Token'))) {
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
      if (progressIntervalRef.current) {
        clearInterval(progressIntervalRef.current);
      }
      setIsGenerating(false);
      setProgress(0);
      setStreamingContent('');
      setStreamingImages([]);
      abortControllerRef.current = null;
    }
  }, [prompt, isGenerating, dbConversationId, difyConversationId, createNewConversation]);

  const handleCancel = useCallback(() => {
    if (abortControllerRef.current) {
      try {
        abortControllerRef.current.abort();
      } catch {
        // 忽略 AbortError，这是正常行为
      }
    }
  }, []);

  const handlePublishToCommunity = useCallback(
    (imageUrl: string) => {
      setPublishedImages((prev) => {
        const newSet = new Set([...prev, imageUrl]);
        savePublishedImages(newSet);
        return newSet;
      });
    },
    [setPublishedImages]
  );

  const handleNewChat = useCallback(() => {
    setMessages([]);
    setDbConversationId(null);
    setDifyConversationId(null);
    createNewConversation();
  }, [createNewConversation]);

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
    <div className='flex h-screen flex-col bg-[#f8fafc]'>
      <AppHeader />

      <div className='flex flex-1 pt-[80px]'>
        <div onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}>
          <Sidebar
            onNewChat={handleNewChat}
            onSelectConversation={loadConversation}
            currentConversationId={dbConversationId}
            refreshTrigger={sidebarRefreshTrigger}
          />
        </div>

        <main
          className={cn(
            'flex-1 flex flex-col transition-all duration-300',
            isSidebarCollapsed ? 'ml-[60px]' : 'ml-[280px]'
          )}
        >
          <div className='flex-1 overflow-y-auto p-6'>
            <div className='mx-auto flex max-w-3xl flex-col gap-6'>
              {isLoadingConversation && (
                <div className='flex items-center justify-center py-8'>
                  <div className='h-6 w-6 animate-spin rounded-full border-2 border-[#e2e8f0] border-t-[#f59e0b]'></div>
                  <span className='ml-2 text-sm text-[#64748b]'>加载对话中...</span>
                </div>
              )}

              {messages.length === 0 && !isGenerating && !isLoadingConversation && (
                <div className='flex flex-col items-center justify-center py-16 text-center'>
                  <div className='mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#B9FF66]'>
                    <span className='text-3xl'>✨</span>
                  </div>
                  <h2 className='mb-2 text-xl font-semibold text-[#1e293b]'>AI 创作助手</h2>
                  <p className='text-sm text-[#64748b] max-w-md'>输入你的创意描述，AI 将为你生成独特的图片作品</p>
                </div>
              )}

              {messages.map((message) => (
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
                        {message.content && (
                          <div className='mb-3 text-sm text-[#475569] prose prose-sm max-w-none'>
                            <ReactMarkdown>{message.content}</ReactMarkdown>
                          </div>
                        )}

                        {message.images && message.images.length > 0 && (
                          <div className='grid grid-cols-2 gap-3'>
                            {message.images.map((img, idx) => (
                              <div key={idx} className='relative overflow-hidden rounded-3xl bg-[#f1f5f9]'>
                                <img
                                  src={getProxiedImageUrl(img)}
                                  alt={`AI生成的图片 ${idx + 1}`}
                                  className='h-auto w-full object-cover'
                                  loading='lazy'
                                  crossOrigin='anonymous'
                                  onError={(e) => {
                                    console.error('Image load error:', img);
                                    (e.target as HTMLImageElement).src =
                                      'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="400" height="400"%3E%3Crect width="400" height="400" fill="%23f1f5f9"/%3E%3Ctext x="50%25" y="50%25" text-anchor="middle" dy=".3em" fill="%2394a3b8" font-size="16"%3E图片加载失败%3C/text%3E%3C/svg%3E';
                                  }}
                                />
                                <div className='absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/40 to-transparent p-3'>
                                  <div className='flex gap-2'>
                                    <Button
                                      size='sm'
                                      className='flex-1 gap-2 rounded-full text-xs bg-white/90 text-[#1e293b] hover:bg-white'
                                      onClick={() => router.push(`/image-editor?imageUrl=${encodeURIComponent(img)}&returnUrl=${encodeURIComponent('/')}`)}
                                    >
                                      <ImageIcon className='h-3 w-3' />
                                      编辑
                                    </Button>
                                    <Button
                                      size='sm'
                                      className={cn(
                                        'flex-1 gap-2 rounded-full text-xs',
                                        publishedImages.has(img)
                                          ? 'bg-green-500 hover:bg-green-600 text-white'
                                          : 'bg-white/90 text-[#1e293b] hover:bg-white'
                                      )}
                                      onClick={() => handlePublishToCommunity(img)}
                                      disabled={publishedImages.has(img)}
                                    >
                                      {publishedImages.has(img) ? (
                                        <>
                                          <CheckCircle2 className='h-3 w-3' />
                                          已发布
                                        </>
                                      ) : (
                                        <>
                                          <Upload className='h-3 w-3' />
                                          发布
                                        </>
                                      )}
                                    </Button>
                                  </div>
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

              {/* 流式响应显示 */}
              {isGenerating && (streamingContent || streamingImages.length > 0) && (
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
                    {streamingContent && (
                      <div className='mb-3 text-sm text-[#475569] prose prose-sm max-w-none'>
                        <ReactMarkdown>{streamingContent}</ReactMarkdown>
                      </div>
                    )}
                    {streamingImages.length > 0 && (
                      <div className='grid grid-cols-2 gap-3'>
                        {streamingImages.map((img, idx) => (
                          <div key={idx} className='relative overflow-hidden rounded-3xl bg-[#f1f5f9]'>
                            <img
                              src={getProxiedImageUrl(img)}
                              alt={`AI生成的图片 ${idx + 1}`}
                              className='h-auto w-full object-cover'
                              loading='lazy'
                              crossOrigin='anonymous'
                              onError={(e) => {
                                console.error('Streaming image load error:', img);
                                (e.target as HTMLImageElement).src =
                                  'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="400" height="400"%3E%3Crect width="400" height="400" fill="%23f1f5f9"/%3E%3Ctext x="50%25" y="50%25" text-anchor="middle" dy=".3em" fill="%2394a3b8" font-size="16"%3E图片加载失败%3C/text%3E%3C/svg%3E';
                              }}
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 生成中进度显示 */}
              {isGenerating && !streamingContent && streamingImages.length === 0 && (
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
                          style={{ width: `${Math.min(progress, 90)}%` }}
                        />
                      </div>
                      <span className='text-xs font-medium text-[#64748b]'>{Math.round(Math.min(progress, 90))}%</span>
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
                <Button
                  variant='ghost'
                  className='absolute left-2 top-1/2 -translate-y-1/2 h-8 w-8 shrink-0 rounded-lg text-[#64748b] hover:bg-[#e2e8f0] hover:text-[#1e293b]'
                  aria-label='添加附件'
                >
                  <Plus className='h-4 w-4' />
                </Button>
                <textarea
                  ref={inputRef}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      if (isGenerating) {
                        handleCancel();
                      } else {
                        handleGenerate();
                      }
                    }
                  }}
                  placeholder='输入你的创作提示词...'
                  disabled={isGenerating}
                  className='flex min-h-[48px] max-h-[200px] w-full resize-none rounded-2xl border border-[#e2e8f0] bg-[#f8fafc] pl-10 pr-24 py-3 text-sm text-[#1e293b] placeholder:text-[#94a3b8] focus:border-[#f59e0b] focus:outline-none focus:ring-2 focus:ring-[#f59e0b]/20 disabled:opacity-50'
                  rows={1}
                  aria-label='输入创作提示词'
                />
                <div className='absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1'>
                  <Button
                    variant='ghost'
                    className='h-8 w-8 shrink-0 rounded-lg text-[#64748b] hover:bg-[#e2e8f0] hover:text-[#1e293b]'
                    aria-label='语音输入'
                    disabled={isGenerating}
                  >
                    <Mic className='h-4 w-4' />
                  </Button>
                  <Button
                    onClick={isGenerating ? handleCancel : handleGenerate}
                    disabled={!isGenerating && (!prompt.trim())}
                    className={cn(
                      'h-8 w-8 shrink-0 rounded-lg text-white hover:opacity-90 disabled:opacity-50',
                      isGenerating
                        ? 'bg-red-500 hover:bg-red-600'
                        : 'bg-gradient-to-r from-[#f59e0b] to-[#f97316]'
                    )}
                    aria-label={isGenerating ? '取消' : '发送'}
                  >
                    {isGenerating ? (
                      <div className='h-4 w-4 rounded-full border-2 border-white border-t-transparent' />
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

      {/* API Token 未配置提示对话框 */}
      <Dialog open={showTokenDialog} onOpenChange={(open) => {
        setShowTokenDialog(open);
      }}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle className='flex items-center gap-2 text-[#1e293b]'>
              <AlertCircle className='h-5 w-5 text-amber-500' />
              需要配置 API Token
            </DialogTitle>
            <DialogDescription className='text-[#64748b]'>
              您需要先在个人主页中配置中转站 API Token 才能使用 AI 功能。
              <br />
              <br />
              配置后，您的 Token 将被安全存储并用于 Dify 工作流调用中转服务。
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
