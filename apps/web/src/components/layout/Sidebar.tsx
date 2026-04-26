'use client';

import { useState, useCallback, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import {
  ChevronDown,
  ChevronLeft,
  MoreHorizontal,
  Sparkles,
  Smile,
  Image as ImageIcon,
  Users,
  CreditCard,
  Plus,
  MessageSquare,
  Trash2,
  Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface Track {
  id: string;
  title: string;
  description: string;
  contestId: string;
  contest: {
    id: string;
    title: string;
  };
  channelKey: string | null;
  baseUrl: string | null;
  model: string | null;
  hasDedicatedToken: boolean;
}

interface Conversation {
  id: string;
  title: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

interface SidebarProps {
  onNewChat?: () => void;
  onSelectConversation?: (conversationId: string) => void;
  currentConversationId?: string | null;
  refreshTrigger?: number;
  selectedTrack?: string | null;
  onTrackChange?: (trackId: string | null) => void;
}

export function Sidebar({
  onNewChat,
  onSelectConversation,
  currentConversationId,
  refreshTrigger,
  selectedTrack,
  onTrackChange,
}: SidebarProps) {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(selectedTrack || 'all');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [isLoadingConversations, setIsLoadingConversations] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // 动态赛道列表
  const [availableTracks, setAvailableTracks] = useState<Track[]>([]);
  const [isLoadingTracks, setIsLoadingTracks] = useState(false);

  const router = useRouter();
  const pathname = usePathname();

  const isCommunityPage = pathname === '/community';

  // 加载赛道列表
  const loadTracks = useCallback(async () => {
    try {
      setIsLoadingTracks(true);
      const result = await api.tracks.getList();
      setAvailableTracks(result.tracks);
    } catch (error) {
      console.error('[Sidebar] Failed to load tracks:', error);
    } finally {
      setIsLoadingTracks(false);
    }
  }, []);

  // 初始加载赛道列表
  useEffect(() => {
    loadTracks();
  }, [loadTracks]);

  const loadConversations = useCallback(async (cursor?: string) => {
    try {
      if (cursor) {
        setIsLoadingMore(true);
      } else {
        setIsLoadingConversations(true);
      }
      const result = await api.conversations.getList({
        cursor: cursor,
        limit: 20,
      });
      console.log('[Sidebar] Loaded conversations:', result.conversations.map(c => ({ id: c.id, title: c.title })));
      if (cursor) {
        setConversations(prev => [...prev, ...result.conversations]);
      } else {
        setConversations(result.conversations);
      }
      setHasMore(result.hasMore);
      setNextCursor(result.nextCursor);
    } catch (error) {
      console.error('[Sidebar] Failed to load conversations:', error);
    } finally {
      setIsLoadingConversations(false);
      setIsLoadingMore(false);
    }
  }, []);

  const loadMore = useCallback(() => {
    if (nextCursor && !isLoadingMore) {
      loadConversations(nextCursor);
    }
  }, [nextCursor, isLoadingMore, loadConversations]);

  useEffect(() => {
    loadConversations();
    const interval = setInterval(() => loadConversations(), 30000);
    return () => clearInterval(interval);
  }, [loadConversations]);

  useEffect(() => {
    if (refreshTrigger) {
      console.log('[Sidebar] Refreshing conversations, trigger:', refreshTrigger);
      loadConversations();
    }
  }, [refreshTrigger, loadConversations]);

  const handleDeleteConversation = useCallback(async (conversationId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      setDeletingId(conversationId);
      await api.conversations.delete(conversationId);
      setConversations(prev => prev.filter(c => c.id !== conversationId));
      if (conversationId === currentConversationId && onNewChat) {
        onNewChat();
      }
    } catch (error) {
      console.error('[Sidebar] Failed to delete conversation:', error);
    } finally {
      setDeletingId(null);
    }
  }, [currentConversationId, onNewChat]);

  const handleSelectConversation = useCallback((conversationId: string) => {
    if (onSelectConversation) {
      onSelectConversation(conversationId);
    }
  }, [onSelectConversation]);

  const handleCategoryClick = useCallback(
    (trackId: string) => {
      console.log('[Sidebar] Category clicked:', trackId);
      setSelectedCategory(trackId);
      setIsDropdownOpen(false);

      // 通知父组件赛道变化
      if (onTrackChange) {
        const actualTrackId = trackId === 'all' ? null : trackId;
        console.log('[Sidebar] Calling onTrackChange with:', actualTrackId);
        onTrackChange(actualTrackId);
      } else {
        console.log('[Sidebar] onTrackChange is not provided!');
      }

      // 如果当前不在首页，跳转到首页
      if (pathname !== '/') {
        router.push('/');
      }
    },
    [router, onTrackChange, pathname]
  );

  const handleCommunityClick = useCallback(() => {
    router.push('/community');
  }, [router]);

  const handleImageError = useCallback(() => {
    setImageError(true);
  }, []);

  // 获取赛道图标
  const getTrackIcon = (track: Track) => {
    // 根据赛道标题或描述智能选择图标
    const title = track.title.toLowerCase();
    const desc = track.description.toLowerCase();

    if (title.includes('表情') || title.includes('meme') || desc.includes('表情')) {
      return <Smile className='h-4 w-4 text-[#3b82f6]' />;
    }
    if (title.includes('海报') || title.includes('poster') || desc.includes('海报')) {
      return <ImageIcon className='h-4 w-4 text-[#10b981]' />;
    }
    if (title.includes('艺术') || title.includes('art') || desc.includes('艺术')) {
      return <Sparkles className='h-4 w-4 text-[#f59e0b]' />;
    }
    // 默认图标
    return <Sparkles className='h-4 w-4 text-[#f59e0b]' />;
  };

  return (
    <aside
      className={cn(
        'fixed left-0 top-[80px] z-40 flex h-[calc(100vh-80px)] flex-col bg-white border-r border-black/10 transition-all duration-300 ease-in-out overflow-y-auto overflow-x-hidden',
        isSidebarCollapsed ? 'w-[60px] items-center' : 'w-[280px]'
      )}
    >
      <button
        onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        className={cn(
          'absolute top-3 h-8 w-8 items-center justify-center rounded-lg hover:bg-[#f1f5f9] z-10 flex transition-all duration-200',
          isSidebarCollapsed ? 'left-[calc(50%-16px)]' : 'right-2'
        )}
        aria-label={isSidebarCollapsed ? '展开侧边栏' : '收起侧边栏'}
      >
        <ChevronLeft
          className={cn('h-4 w-4 text-[#64748b] transition-transform duration-300', isSidebarCollapsed && 'rotate-180')}
        />
      </button>

      {!isSidebarCollapsed ? (
        <>
          <div className='flex items-center gap-3 p-4'>
            <div className='relative h-[100px] w-[220px] rounded-xl overflow-hidden bg-[#f1f5f9]'>
              {!imageError ? (
                <img
                  src='https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=340&h=140&fit=crop'
                  alt='Banner'
                  className='h-full w-full object-cover transition-opacity duration-300'
                  loading='lazy'
                  onError={handleImageError}
                />
              ) : (
                <div className='h-full w-full flex items-center justify-center bg-gradient-to-br from-[#f1f5f9] to-[#e2e8f0]'>
                  <Sparkles className='h-8 w-8 text-[#94a3b8]' />
                </div>
              )}
              <button
                className='absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-md hover:shadow-lg transition-shadow'
                aria-label='更多选项'
              >
                <MoreHorizontal className='h-4 w-4 text-[#64748b]' />
              </button>
            </div>
          </div>

          <div className='px-4 mb-3'>
            <Button
              onClick={onNewChat}
              className='w-full justify-start gap-3 h-11 rounded-xl bg-[#1e293b] hover:bg-[#334155] text-white transition-all duration-200'
            >
              <Plus className='h-5 w-5' />
              <span className='text-sm font-medium'>新建对话</span>
            </Button>
          </div>

          <div className='flex flex-col gap-1 px-4 mb-3'>
            <Button
              variant={selectedCategory === 'all' && !isDropdownOpen ? 'secondary' : 'ghost'}
              className={cn(
                'justify-start gap-3 h-11 rounded-xl transition-all duration-200',
                selectedCategory === 'all' && !isDropdownOpen ? 'bg-[#f1f5f9]' : 'hover:bg-[#f8fafc]'
              )}
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            >
              <Sparkles className='h-5 w-5 text-[#f59e0b]' />
              <span className='text-sm font-medium'>All Agents</span>
              {isLoadingTracks ? (
                <Loader2 className='ml-auto h-4 w-4 text-[#94a3b8] animate-spin' />
              ) : (
                <ChevronDown
                  className={cn(
                    'ml-auto h-4 w-4 text-[#94a3b8] transition-transform duration-200',
                    isDropdownOpen && 'rotate-180'
                  )}
                />
              )}
            </Button>

            {isDropdownOpen && (
              <div
                className='flex flex-col gap-1 pl-2 overflow-hidden'
                style={{
                  animation: 'slideDown 200ms ease-out',
                }}
              >
                {isLoadingTracks ? (
                  <div className='flex items-center justify-center py-4'>
                    <Loader2 className='h-5 w-5 animate-spin text-[#94a3b8]' />
                    <span className='ml-2 text-sm text-[#94a3b8]'>加载赛道中...</span>
                  </div>
                ) : availableTracks.length === 0 ? (
                  <div className='px-4 py-3 text-sm text-[#94a3b8] text-center'>
                    暂无可用赛道
                  </div>
                ) : (
                  availableTracks.map((track) => (
                    <Button
                      key={track.id}
                      variant={selectedCategory === track.id ? 'secondary' : 'ghost'}
                      className={cn(
                        'justify-start gap-3 h-11 rounded-xl transition-all duration-200',
                        selectedCategory === track.id ? 'bg-[#f1f5f9]' : 'hover:bg-[#f8fafc]'
                      )}
                      onClick={() => handleCategoryClick(track.id)}
                      title={track.description}
                    >
                      <div className='flex h-8 w-8 items-center justify-center rounded-lg bg-[#f1f5f9]'>
                        {getTrackIcon(track)}
                      </div>
                      <div className='flex flex-col items-start'>
                        <span className='text-sm font-medium text-[#475569]'>{track.title}</span>
                        {track.hasDedicatedToken && (
                          <span className='text-xs text-[#10b981]'>专用渠道</span>
                        )}
                      </div>
                    </Button>
                  ))
                )}
              </div>
            )}
          </div>

          <div className='px-4'>
            <Button
              variant={isCommunityPage ? 'secondary' : 'ghost'}
              className={cn(
                'w-full justify-start gap-3 h-11 rounded-xl transition-all duration-200',
                isCommunityPage ? 'bg-[#f1f5f9]' : 'hover:bg-[#f8fafc]'
              )}
              onClick={handleCommunityClick}
            >
              <div className='flex h-5 w-5 items-center justify-center rounded-md bg-[#1e293b]'>
                <Users className='h-3 w-3 text-white' />
              </div>
              <span className='text-sm font-medium'>创作者社区</span>
            </Button>
          </div>

          <div className='mx-4 my-3 h-px bg-[#e2e8f0]' />

          <div className='flex-1 overflow-hidden flex flex-col min-h-0'>
            <div className='px-4 mb-2 flex items-center justify-between'>
              <span className='text-xs font-medium text-[#94a3b8] uppercase tracking-wider'>历史对话</span>
              {isLoadingConversations && (
                <Loader2 className='h-3 w-3 animate-spin text-[#94a3b8]' />
              )}
            </div>
            <div className='flex-1 overflow-y-auto px-2 space-y-1 custom-scrollbar'>
              {conversations.length === 0 && !isLoadingConversations ? (
                <div className='px-4 py-3 text-sm text-[#94a3b8] text-center'>
                  暂无历史对话
                </div>
              ) : (
                conversations.map((conversation) => (
                  <div
                    key={conversation.id}
                    onClick={() => handleSelectConversation(conversation.id)}
                    className={cn(
                      'group flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-all duration-200',
                      currentConversationId === conversation.id
                        ? 'bg-[#f1f5f9]'
                        : 'hover:bg-[#f8fafc]'
                    )}
                  >
                    <MessageSquare className='h-4 w-4 text-[#94a3b8] shrink-0' />
                    <div className='flex-1 min-w-0'>
                      <p className='text-sm font-medium text-[#1e293b] truncate'>
                        {conversation.title}
                      </p>
                      <p className='text-xs text-[#94a3b8]'>
                        {conversation.messageCount} 条消息
                      </p>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          onClick={(e) => e.stopPropagation()}
                          className='opacity-0 group-hover:opacity-100 p-1 rounded-lg hover:bg-[#e2e8f0] transition-all duration-200'
                        >
                          <MoreHorizontal className='h-3.5 w-3.5 text-[#64748b]' />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align='end' className='w-32'>
                        <DropdownMenuItem
                          onClick={(e) => handleDeleteConversation(conversation.id, e as unknown as React.MouseEvent)}
                          className='text-red-600 focus:text-red-600 cursor-pointer'
                          disabled={deletingId === conversation.id}
                        >
                          {deletingId === conversation.id ? (
                            <Loader2 className='h-4 w-4 mr-2 animate-spin' />
                          ) : (
                            <Trash2 className='h-4 w-4 mr-2' />
                          )}
                          删除
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                ))
              )}
              {hasMore && (
                <button
                  onClick={loadMore}
                  disabled={isLoadingMore}
                  className='w-full py-2 text-xs text-[#64748b] hover:text-[#1e293b] disabled:opacity-50 flex items-center justify-center gap-1'
                >
                  {isLoadingMore ? (
                    <>
                      <Loader2 className='h-3 w-3 animate-spin' />
                      加载中...
                    </>
                  ) : (
                    '加载更多'
                  )}
                </button>
              )}
            </div>
          </div>

          <div className='mx-4 my-3 h-px bg-[#e2e8f0]' />

          <div className='mt-auto px-4 pb-4'>
            <Button className='w-full rounded-full bg-[#B9FF66] text-black hover:bg-[#a8ef55] transition-colors duration-200 flex items-center justify-center gap-2'>
              <CreditCard className='h-4 w-4' />
              <span>积分充值</span>
            </Button>
          </div>
        </>
      ) : (
        <div className='flex flex-col items-center gap-4 pt-4'>
          <button
            className='flex h-10 w-10 items-center justify-center rounded-xl hover:bg-[#f1f5f9] transition-colors'
            onClick={() => setIsSidebarCollapsed(false)}
            aria-label='展开侧边栏'
          >
            <Sparkles className='h-5 w-5 text-[#f59e0b]' />
          </button>
          <button
            className={cn(
              'flex h-10 w-10 items-center justify-center rounded-xl transition-colors',
              isCommunityPage ? 'bg-[#f1f5f9]' : 'hover:bg-[#f1f5f9]'
            )}
            onClick={handleCommunityClick}
            aria-label='创作者社区'
          >
            <Users className='h-5 w-5 text-[#1e293b]' />
          </button>
          <div className='mt-auto pb-4'>
            <button
              className='flex h-10 w-10 items-center justify-center rounded-full bg-[#B9FF66] hover:bg-[#a8ef55] transition-colors'
              aria-label='积分充值'
            >
              <CreditCard className='h-5 w-5 text-black' />
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
