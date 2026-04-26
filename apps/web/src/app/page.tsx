'use client';

import { useState, useRef, useEffect, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Send, ChevronDown, Upload, CheckCircle2, Plus, Mic, User, AlertCircle, Sparkles, Pencil, ImageIcon, Cpu, Wand2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AppHeader, Sidebar } from '@/components/layout';
import { safeLocalStorage } from '@/lib/error-handler';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useTrack } from '@/lib/track-context';
import ReactMarkdown from 'react-markdown';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ImageEditorCard } from '@/components/chat/ImageEditorCard';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  images?: string[];
  timestamp: Date;
  duration?: string;
  submissionId?: string;
}

const loadPublishedImages = (): Set<string> => {
  if (typeof window === 'undefined') return new Set();
  const stored = safeLocalStorage.getJSON<string[]>('publishedImages', []);
  return new Set(stored);
};

const savePublishedImages = (images: Set<string>) => {
  if (typeof window === 'undefined') return;
  safeLocalStorage.setJSON('publishedImages', [...images]);
};

function HomePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading: isAuthLoading } = useAuth();
  const { selectedTrackId, setSelectedTrackId } = useTrack();
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [publishedImages, setPublishedImages] = useState<Set<string>>(new Set());
  const [dbConversationId, setDbConversationId] = useState<string | null>(null);
  const [showTokenDialog, setShowTokenDialog] = useState(false);
  const [isLoadingConversation, setIsLoadingConversation] = useState(false);
  const [sidebarRefreshTrigger, setSidebarRefreshTrigger] = useState(0);

  // 赛道列表
  const [availableTracks, setAvailableTracks] = useState<Array<{ id: string; title: string }>>([]);

  // 图片编辑器状态
  const [editingImage, setEditingImage] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);

  // 加载赛道列表
  const [isLoadingTracks, setIsLoadingTracks] = useState(false);
  useEffect(() => {
    setIsLoadingTracks(true);
    api.tracks.getList()
      .then(result => {
        console.log('[Page] Loaded tracks:', result.tracks.map(t => t.id));
        setAvailableTracks(result.tracks.map(t => ({ id: t.id, title: t.title })));
      })
      .catch(err => {
        console.error('[Page] Failed to load tracks:', err);
      })
      .finally(() => {
        setIsLoadingTracks(false);
      });
  }, []);

  // 获取当前赛道名称
  const currentTrackName = selectedTrackId
    ? availableTracks.find(t => t.id === selectedTrackId)?.title || (isLoadingTracks ? '加载中...' : '未知赛道')
    : '通用对话';

  // 监听赛道变化
  useEffect(() => {
    console.log('[Page] Selected track changed:', selectedTrackId, 'Available tracks:', availableTracks.map(t => t.id));
  }, [selectedTrackId, availableTracks]);

  // 包装 setSelectedTrackId 以添加日志
  const handleTrackChange = useCallback((trackId: string | null) => {
    console.log('[Page] handleTrackChange called with:', trackId);
    setSelectedTrackId(trackId);
  }, [setSelectedTrackId]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!isAuthLoading && !user) {
      router.push('/login');
    }
  }, [user, isAuthLoading, router]);

  useEffect(() => {
    setPublishedImages(loadPublishedImages());
  }, []);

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

  const loadConversation = useCallback(async (conversationId: string) => {
    try {
      setIsLoadingConversation(true);
      const result = await api.conversations.getById(conversationId);
      setDbConversationId(result.conversation.id);
      // 恢复对话的赛道信息（仅在用户未主动选择赛道时）
      if (result.conversation.trackId && !selectedTrackId) {
        console.log('[Page] Restoring conversation track:', result.conversation.trackId);
        setSelectedTrackId(result.conversation.trackId);
      }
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
    } catch (error) {
      console.error('[Page] Failed to load conversation:', error);
    } finally {
      setIsLoadingConversation(false);
    }
  }, [setSelectedTrackId, selectedTrackId]);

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
    if (!selectedTrackId) {
      alert('请先在左侧选择赛道');
      return;
    }

    let currentConversationId = dbConversationId;
    const isNewConversation = !currentConversationId;

    if (!currentConversationId) {
      try {
        const result = await api.conversations.create();
        currentConversationId = result.conversation.id;
        setDbConversationId(result.conversation.id);
      } catch (error) {
        console.error('[Page] Failed to create conversation:', error);
        alert('创建对话失败，请稍后重试');
        return;
      }
    }

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: prompt,
      timestamp: new Date(),
    };

    const historyMessages = messages.map(m => ({
      role: m.role,
      content: m.content,
      images: m.images || [],
    }));

    setMessages((prev) => [...prev, userMessage]);
    setPrompt('');
    setIsGenerating(true);
    const startTime = Date.now();

    try {
      console.log('[Page] Sending message with track:', selectedTrackId);
      const result = await api.gemini.sendMessage(
        userMessage.content,
        currentConversationId,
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
      console.log('[Page] Checking isNewConversation:', isNewConversation, 'currentConversationId:', currentConversationId);
      if (isNewConversation) {
        const title = userMessage.content.slice(0, 20) + (userMessage.content.length > 20 ? '...' : '');
        console.log('[Page] Updating conversation title:', { conversationId: currentConversationId, title });
        try {
          const updateResult = await api.conversations.update(currentConversationId, { title });
          console.log('[Page] Title updated successfully:', updateResult);
        } catch (err) {
          console.error('[Page] Failed to update conversation title:', err);
        }
      }
      // 延迟刷新 Sidebar，确保数据库更新完成
      setTimeout(() => {
        console.log('[Page] Triggering sidebar refresh');
        setSidebarRefreshTrigger(Date.now());
      }, 500);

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
  }, [prompt, isGenerating, dbConversationId, messages, selectedTrackId]);

  const handlePublishToCommunity = useCallback(
    (imageUrl: string) => {
      setPublishedImages((prev) => {
        const newSet = new Set([...prev, imageUrl]);
        savePublishedImages(newSet);
        return newSet;
      });
    },
    []
  );

  const handleNewChat = useCallback(() => {
    setMessages([]);
    setDbConversationId(null);
    // 保持当前赛道选择，不重置
    // setSelectedTrackId(null);
  }, []);

  // 处理图片编辑
  const handleImageClick = useCallback((imageUrl: string) => {
    setEditingImage(imageUrl);
  }, []);

  // 处理编辑提交
  const handleEditSubmit = useCallback(async (editPrompt: string, annotatedImage?: string) => {
    if (!editingImage || !dbConversationId) return;

    setIsEditing(true);
    setEditingImage(null);

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: `编辑图片：${editPrompt}`,
      timestamp: new Date(),
    };

    const historyMessages = messages.map(m => ({
      role: m.role,
      content: m.content,
      images: m.images || [],
    }));

    // 如果有标记的图片，添加到历史消息中
    if (annotatedImage) {
      historyMessages.push({
        role: 'user',
        content: '请参考这张标记了编辑区域的图片',
        images: [annotatedImage],
      });
    }

    setMessages((prev) => [...prev, userMessage]);

    const startTime = Date.now();

    try {
      const result = await api.gemini.sendMessage(
        editPrompt,
        dbConversationId,
        historyMessages,
        undefined,
        120000,
        selectedTrackId
      );

      const duration = ((Date.now() - startTime) / 1000).toFixed(1) + 's';

      const assistantMessage: Message = {
        id: result.message_id,
        role: 'assistant',
        content: result.content || '图片编辑完成',
        images: result.images || [],
        timestamp: new Date(),
        duration,
        submissionId: 'sub_' + Date.now(),
      };

      setMessages((prev) => [...prev, assistantMessage]);
      setSidebarRefreshTrigger(Date.now());

    } catch (error) {
      if (error instanceof Error && (error as Error & { code?: string }).code === 'API_TOKEN_REQUIRED') {
        setShowTokenDialog(true);
        setMessages((prev) => prev.slice(0, -1));
      } else {
        console.error('Edit error:', error);
        const errorMessage: Message = {
          id: Date.now().toString(),
          role: 'assistant',
          content: '编辑失败，请稍后重试',
          timestamp: new Date(),
        };
        setMessages((prev) => [...prev, errorMessage]);
      }
    } finally {
      setIsEditing(false);
    }
  }, [editingImage, dbConversationId, messages]);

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
        <Sidebar
          onNewChat={handleNewChat}
          onSelectConversation={loadConversation}
          currentConversationId={dbConversationId}
          refreshTrigger={sidebarRefreshTrigger}
          selectedTrack={selectedTrackId}
          onTrackChange={handleTrackChange}
        />

        <main className='flex-1 flex flex-col ml-[280px] transition-all duration-300'>
          {/* 当前助手和赛道指示器 */}
          <div className='px-6 py-3 border-b border-[#e2e8f0] bg-white'>
            <div className='flex items-center gap-6'>
              {/* 当前助手 */}
              <div className='flex items-center gap-2'>
                <span className='text-sm text-[#64748b]'>当前助手:</span>
                <span className='text-sm text-[#1e293b]'>Gemini AI</span>
              </div>
              {/* 当前赛道 */}
              <div className='flex items-center gap-2'>
                <span className='text-sm text-[#64748b]'>当前赛道:</span>
                <span className='text-sm text-[#1e293b]'>
                  {selectedTrackId
                    ? (availableTracks.find(t => t.id === selectedTrackId)?.title || '加载中...')
                    : '未选择'}
                </span>
              </div>
            </div>
          </div>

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
                  <div className='h-16 w-16 rounded-2xl bg-gradient-to-br from-[#f59e0b] to-[#f97316] flex items-center justify-center mb-4'>
                    <Sparkles className='h-8 w-8 text-white' />
                  </div>
                  <h2 className='mb-2 text-xl font-semibold text-[#1e293b]'>Gemini AI 助手</h2>
                  <p className='text-sm text-[#64748b] max-w-md'>
                    {selectedTrackId
                      ? `您正在使用「${currentTrackName}」赛道，AI 将针对该赛道进行优化生成。`
                      : '我可以帮你生成图片、编辑图片，或者进行普通对话。试着发送"画一只可爱的猫"吧！'}
                  </p>
                </div>
              )}

              {messages.map((message) => (
                <div key={message.id} className='flex flex-col gap-4'>
                  {message.role === 'user' ? (
                    <div className='flex justify-end'>
                      <div className='max-w-[80%] rounded-2xl rounded-br-sm bg-[#1e293b] px-5 py-3 text-sm font-medium text-white'>
                        {message.content}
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
                          <div className='grid grid-cols-2 gap-3'>
                            {message.images.map((img, idx) => (
                              <div key={idx} className='relative overflow-hidden rounded-3xl bg-[#f1f5f9] group'>
                                <img
                                  src={img}
                                  alt={`AI生成的图片 ${idx + 1}`}
                                  className='h-auto w-full object-cover cursor-pointer transition-transform duration-300 group-hover:scale-105'
                                  loading='lazy'
                                  crossOrigin='anonymous'
                                  onClick={() => handleImageClick(img)}
                                  onError={(e) => {
                                    console.error('Image load error:', img);
                                    (e.target as HTMLImageElement).src =
                                      'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="400" height="400"%3E%3Crect width="400" height="400" fill="%23f1f5f9"/%3E%3Ctext x="50%25" y="50%25" text-anchor="middle" dy=".3em" fill="%2394a3b8" font-size="16"%3E图片加载失败%3C/text%3E%3C/svg%3E';
                                  }}
                                />
                                {/* 编辑按钮 - 悬停显示 */}
                                <button
                                  onClick={() => handleImageClick(img)}
                                  className='absolute top-3 right-3 p-2 rounded-full bg-white/90 text-gray-700 opacity-0 group-hover:opacity-100 transition-opacity duration-200 shadow-lg hover:bg-white'
                                  title='编辑图片'
                                >
                                  <Pencil className='h-4 w-4' />
                                </button>
                                <div className='absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/40 to-transparent p-3'>
                                  <Button
                                    size='sm'
                                    className={cn(
                                      'w-full gap-2 rounded-full text-xs',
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
                                        发布到社区
                                      </>
                                    )}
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

          <div className='border-t border-[#e2e8f0] bg-white p-4'>
            <div className='relative flex items-center gap-2'>
              <div className='flex items-center gap-1'>
                <button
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
              <div className='flex-1 relative'>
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
                    disabled={!isGenerating && (!prompt.trim())}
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
        </main>
      </div>

      {/* 图片编辑器 */}
      {editingImage && (
        <ImageEditorCard
          imageUrl={editingImage}
          onClose={() => setEditingImage(null)}
        />
      )}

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
              配置后，您的 Token 将被安全存储并用于 Gemini 调用中转服务。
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

// 包装组件以处理 Suspense
export default function HomePageWrapper() {
  return (
    <Suspense fallback={
      <div className='flex h-screen items-center justify-center bg-[#f8fafc]'>
        <div className='text-center'>
          <div className='h-8 w-8 animate-spin rounded-full border-4 border-[#e2e8f0] border-t-[#f59e0b] mx-auto mb-4'></div>
          <p className='text-[#64748b]'>加载中...</p>
        </div>
      </div>
    }>
      <HomePage />
    </Suspense>
  );
}