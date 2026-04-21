'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Send, Plus, Heart, MessageCircle, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { AppHeader, Sidebar } from '@/components/layout';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

interface Track {
  id: string;
  title: string;
}

interface Contest {
  id: string;
  title: string;
  tracks: Track[];
}

interface Submission {
  id: string;
  prompt: string;
  imageUrl: string;
  content?: string;
  createdAt: string;
  user: { id: string; username: string; avatar: string | null };
  track: { id: string; title: string; contest: { id: string; title: string } };
  _count: { likes: number; comments: number };
}

interface Comment {
  id: string;
  content: string;
  createdAt: string;
  user: { id: string; username: string; avatar: string | null };
  replies?: Reply[];
  _count?: { replies: number };
}

interface Reply {
  id: string;
  content: string;
  createdAt: string;
  user: { id: string; username: string; avatar: string | null };
}

export default function CommunityPage() {
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [likedPosts, setLikedPosts] = useState<Set<string>>(new Set());
  const [likeCounts, setLikeCounts] = useState<Record<string, number>>({});
  const [expandedComments, setExpandedComments] = useState<Set<string>>(new Set());
  const [comments, setComments] = useState<Record<string, Comment[]>>({});
  const [commentInput, setCommentInput] = useState<Record<string, string>>({});
  const [submittingComment, setSubmittingComment] = useState<Set<string>>(new Set());
  const [replyingTo, setReplyingTo] = useState<Record<string, { id: string; username: string } | null>>({});
  const [expandedReplies, setExpandedReplies] = useState<Set<string>>(new Set());

  // 登录检查
  useEffect(() => {
    if (!isAuthLoading && !user) {
      router.push('/login');
    }
  }, [user, isAuthLoading, router]);

  useEffect(() => {
    if (user) {
      loadFeed();
      loadUserLikes();
    }
  }, [user]);

  const loadUserLikes = async () => {
    try {
      const data = await api.community.getLikes();
      setLikedPosts(new Set(data.likedSubmissionIds));
    } catch (e) {
      console.error('[Community] Failed to load user likes:', e);
    }
  };

  const loadFeed = async () => {
    setIsLoading(true);
    try {
      const data = await api.community.getFeed(1, 20);
      setSubmissions(data.submissions);
      const counts: Record<string, number> = {};
      data.submissions.forEach((s: Submission) => { counts[s.id] = s._count.likes; });
      setLikeCounts(counts);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLike = useCallback(async (id: string) => {
    // 乐观更新
    const wasLiked = likedPosts.has(id);
    setLikedPosts(prev => {
      const next = new Set(prev);
      wasLiked ? next.delete(id) : next.add(id);
      return next;
    });
    setLikeCounts(prev => ({ ...prev, [id]: (prev[id] || 0) + (wasLiked ? -1 : 1) }));
    try {
      await api.community.like(id);
    } catch (e) {
      // 回滚
      setLikedPosts(prev => {
        const next = new Set(prev);
        wasLiked ? next.add(id) : next.delete(id);
        return next;
      });
      setLikeCounts(prev => ({ ...prev, [id]: (prev[id] || 0) + (wasLiked ? 1 : -1) }));
    }
  }, [likedPosts]);

  const toggleComments = useCallback(async (id: string) => {
    setExpandedComments(prev => {
      const next = new Set(prev);
      if (next.has(id)) { next.delete(id); return next; }
      next.add(id);
      return next;
    });
    if (!comments[id]) {
      try {
        const data = await api.community.getComments(id);
        setComments(prev => ({ ...prev, [id]: data.comments }));
      } catch (e) {
        console.error(e);
      }
    }
  }, [comments]);

  const handleAddComment = useCallback(async (submissionId: string, parentId?: string) => {
    const content = commentInput[`${submissionId}${parentId ? `_${parentId}` : ''}`]?.trim();
    if (!content) return;
    setSubmittingComment(prev => new Set(prev).add(submissionId));
    try {
      const data = await api.community.addComment(submissionId, content, parentId);
      if (parentId) {
        setComments(prev => {
          const existing = prev[submissionId] || [];
          return {
            ...prev,
            [submissionId]: existing.map(c =>
              c.id === parentId
                ? { ...c, replies: [data.comment, ...(c.replies || [])] }
                : c
            )
          };
        });
      } else {
        setComments(prev => ({ ...prev, [submissionId]: [data.comment, ...(prev[submissionId] || [])] }));
      }
      setCommentInput(prev => ({ ...prev, [`${submissionId}${parentId ? `_${parentId}` : ''}`]: '' }));
      setReplyingTo(prev => ({ ...prev, [submissionId]: null }));
      if (!parentId) {
        setSubmissions(prev => prev.map(s => s.id === submissionId
          ? { ...s, _count: { ...s._count, comments: s._count.comments + 1 } }
          : s
        ));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setSubmittingComment(prev => { const next = new Set(prev); next.delete(submissionId); return next; });
    }
  }, [commentInput]);

  // 跳转到发布页面
  const handlePublishClick = () => {
    router.push('/community/publish');
  };

  // 新建对话 - 跳转到 contest 页面
  const handleNewChat = () => {
    router.push('/contest');
  };

  // 选择历史对话 - 跳转到主页加载对话
  const handleSelectConversation = useCallback((conversationId: string) => {
    router.push(`/?conversation=${conversationId}`);
  }, [router]);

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
        <Sidebar onNewChat={handleNewChat} onSelectConversation={handleSelectConversation} />
        <main className='flex-1 overflow-y-auto ml-[280px] scrollbar-thin scrollbar-thumb-[#cbd5e1] scrollbar-track-transparent'>
          <div className='min-h-full p-6 pb-12'>
            <div className='mx-auto max-w-3xl space-y-6'>

              {/* 页面头部 - 标题和发布按钮 */}
              <div className='flex items-center justify-between bg-white rounded-xl border border-[#e2e8f0] p-6 shadow-sm'>
                <div>
                  <h1 className='text-xl font-bold text-[#1e293b] flex items-center gap-2'>
                    <Sparkles className='h-5 w-5 text-[#f59e0b]' />
                    创作者社区
                  </h1>
                  <p className='text-sm text-[#64748b] mt-1'>发现灵感，分享创作</p>
                </div>
                <Button
                  onClick={handlePublishClick}
                  className='px-6 py-2 h-11 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#f97316] text-white font-medium flex items-center gap-2 hover:opacity-90 transition-all shadow-lg shadow-orange-500/20'
                >
                  <Plus className='h-4 w-4' />
                  <span>发布作品</span>
                </Button>
              </div>

              {/* 帖子列表 */}
              {isLoading ? (
                <div className='space-y-4'>
                  {[1, 2, 3].map(i => (
                    <div key={i} className='bg-white rounded-xl border border-[#e2e8f0] p-5 shadow-sm animate-pulse'>
                      <div className='flex items-start gap-4'>
                        <div className='w-12 h-12 rounded-full bg-[#f1f5f9]' />
                        <div className='flex-1 space-y-3'>
                          <div className='h-4 bg-[#f1f5f9] rounded w-1/4' />
                          <div className='h-3 bg-[#f1f5f9] rounded w-1/6' />
                          <div className='h-64 bg-[#f1f5f9] rounded-xl' />
                          <div className='h-20 bg-[#f1f5f9] rounded-xl' />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : submissions.length === 0 ? (
                <div className='bg-white rounded-xl border border-[#e2e8f0] p-12 shadow-sm text-center'>
                  <div className='h-16 w-16 mx-auto rounded-full bg-[#f1f5f9] flex items-center justify-center mb-4'>
                    <Sparkles className='h-8 w-8 text-[#94a3b8]' />
                  </div>
                  <h3 className='text-lg font-medium text-[#1e293b] mb-2'>还没有作品</h3>
                  <p className='text-sm text-[#64748b] mb-6'>成为第一个分享创作的人吧！</p>
                  <Button
                    onClick={handlePublishClick}
                    className='px-6 py-2 h-11 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#f97316] text-white font-medium flex items-center gap-2 hover:opacity-90 transition-all mx-auto'
                  >
                    <Plus className='h-4 w-4' />
                    <span>发布作品</span>
                  </Button>
                </div>
              ) : (
                <div className='space-y-4'>
                  {submissions.map(post => (
                    <div key={post.id} className='bg-white rounded-xl border border-[#e2e8f0] p-5 shadow-sm hover:shadow-md transition-shadow'>
                      <div className='flex items-start gap-4'>
                        <div className='w-12 h-12 rounded-full bg-gradient-to-br from-[#f59e0b] to-[#f97316] flex items-center justify-center flex-shrink-0'>
                          <span className='text-sm font-semibold text-white'>
                            {post.user.username.charAt(0).toUpperCase()}
                          </span>
                        </div>
                        <div className='flex-1 min-w-0'>
                          <div className='flex items-center gap-2 mb-1'>
                            <span className='font-medium text-[#1e293b] text-sm'>{post.user.username}</span>
                            <span className='text-xs text-[#94a3b8]'>·</span>
                            <span className='text-xs text-[#94a3b8]'>{post.track.title}</span>
                          </div>
                          <div className='text-xs text-[#94a3b8] mb-3'>
                            {new Date(post.createdAt).toLocaleDateString('zh-CN')}
                          </div>

                          {/* 用户文字内容 */}
                          {post.content && (
                            <div className='mb-3 text-sm text-[#1e293b] leading-relaxed'>
                              {post.content}
                            </div>
                          )}

                          {/* 图片 */}
                          {post.imageUrl && (
                            <div className='rounded-xl overflow-hidden mb-3 bg-[#f8fafc]'>
                              <img
                                src={post.imageUrl}
                                alt=''
                                className='w-full object-cover max-h-[500px]'
                                loading='lazy'
                                onError={(e) => {
                                  (e.target as HTMLImageElement).style.display = 'none';
                                }}
                              />
                            </div>
                          )}

                          {/* 提示词 */}
                          <div className='p-4 bg-[#f8fafc] rounded-xl text-sm text-[#64748b] border border-[#e2e8f0]'>
                            <span className='text-xs font-medium text-[#94a3b8] uppercase tracking-wider'>提示词</span>
                            <p className='mt-1'>{post.prompt}</p>
                          </div>

                          {/* 互动按钮 */}
                          <div className='mt-4 flex items-center gap-6'>
                            <button
                              onClick={() => handleLike(post.id)}
                              className={cn(
                                'flex items-center gap-2 text-sm transition-colors group',
                                likedPosts.has(post.id) ? 'text-red-500' : 'text-[#64748b] hover:text-red-500'
                              )}
                            >
                              <div className={cn(
                                'p-2 rounded-full transition-colors',
                                likedPosts.has(post.id) ? 'bg-red-50' : 'group-hover:bg-red-50'
                              )}>
                                <Heart className={cn(
                                  'h-4 w-4 transition-transform',
                                  likedPosts.has(post.id) && 'fill-current scale-110'
                                )} />
                              </div>
                              <span>{likeCounts[post.id] ?? post._count.likes}</span>
                            </button>
                            <button
                              onClick={() => toggleComments(post.id)}
                              className='flex items-center gap-2 text-sm text-[#64748b] hover:text-[#1e293b] transition-colors group'
                            >
                              <div className='p-2 rounded-full group-hover:bg-[#f1f5f9] transition-colors'>
                                <MessageCircle className='h-4 w-4' />
                              </div>
                              <span>{post._count.comments}</span>
                            </button>
                          </div>

                          {/* 评论区 */}
                          {expandedComments.has(post.id) && (
                            <div className='mt-4 pt-4 border-t border-[#e2e8f0] space-y-3'>
                              <div className='flex gap-3'>
                                <div className='w-8 h-8 rounded-full bg-gradient-to-br from-[#f59e0b] to-[#f97316] flex items-center justify-center flex-shrink-0'>
                                  <span className='text-xs font-semibold text-white'>
                                    {user.username.charAt(0).toUpperCase()}
                                  </span>
                                </div>
                                <div className='flex-1 flex gap-2'>
                                  <input
                                    value={commentInput[post.id] || ''}
                                    onChange={e => setCommentInput(prev => ({ ...prev, [post.id]: e.target.value }))}
                                    onKeyDown={e => e.key === 'Enter' && !e.shiftKey && handleAddComment(post.id)}
                                    placeholder='写下你的评论...'
                                    className='flex-1 px-4 py-2 rounded-full border border-[#e2e8f0] bg-[#f8fafc] text-sm focus:outline-none focus:border-[#f59e0b] focus:ring-2 focus:ring-[#f59e0b]/20 transition-all'
                                  />
                                  <button
                                    onClick={() => handleAddComment(post.id)}
                                    disabled={submittingComment.has(post.id) || !commentInput[post.id]?.trim()}
                                    className='px-4 py-2 rounded-full bg-[#1e293b] text-white text-sm hover:bg-[#334155] disabled:opacity-50 disabled:cursor-not-allowed transition-colors'
                                  >
                                    {submittingComment.has(post.id) ? (
                                      <div className='h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent' />
                                    ) : (
                                      <Send className='h-4 w-4' />
                                    )}
                                  </button>
                                </div>
                              </div>

                              {/* 评论列表 */}
                              <div className='space-y-3 pl-11'>
                                {(comments[post.id] || []).map(c => (
                                  <div key={c.id} className='space-y-2'>
                                    <div className='flex gap-3'>
                                      <div className='w-8 h-8 rounded-full bg-gradient-to-br from-[#64748b] to-[#94a3b8] flex items-center justify-center flex-shrink-0'>
                                        <span className='text-xs font-semibold text-white'>
                                          {c.user.username.charAt(0).toUpperCase()}
                                        </span>
                                      </div>
                                      <div className='flex-1'>
                                        <div className='bg-[#f8fafc] rounded-2xl rounded-tl-sm px-4 py-2'>
                                          <span className='text-xs font-medium text-[#1e293b] block mb-0.5'>{c.user.username}</span>
                                          <span className='text-sm text-[#475569]'>{c.content}</span>
                                        </div>
                                        <div className='flex items-center gap-3 mt-1 ml-2'>
                                          <span className='text-xs text-[#94a3b8]'>
                                            {new Date(c.createdAt).toLocaleDateString('zh-CN')}
                                          </span>
                                          <button
                                            onClick={() => setReplyingTo(prev => ({ ...prev, [post.id]: { id: c.id, username: c.user.username } }))}
                                            className='text-xs text-[#f59e0b] hover:text-[#f97316] font-medium'
                                          >
                                            回复
                                          </button>
                                        </div>

                                        {/* 回复输入框 */}
                                        {replyingTo[post.id]?.id === c.id && (
                                          <div className='flex gap-2 mt-2'>
                                            <input
                                              value={commentInput[`${post.id}_${c.id}`] || ''}
                                              onChange={e => setCommentInput(prev => ({ ...prev, [`${post.id}_${c.id}`]: e.target.value }))}
                                              onKeyDown={e => e.key === 'Enter' && !e.shiftKey && handleAddComment(post.id, c.id)}
                                              placeholder={`回复 @${replyingTo[post.id]?.username}...`}
                                              className='flex-1 px-3 py-1.5 rounded-full border border-[#e2e8f0] bg-white text-sm focus:outline-none focus:border-[#f59e0b] focus:ring-2 focus:ring-[#f59e0b]/20 transition-all'
                                              autoFocus
                                            />
                                            <button
                                              onClick={() => handleAddComment(post.id, c.id)}
                                              disabled={submittingComment.has(post.id) || !commentInput[`${post.id}_${c.id}`]?.trim()}
                                              className='px-3 py-1.5 rounded-full bg-[#f59e0b] text-white text-xs hover:bg-[#f97316] disabled:opacity-50 disabled:cursor-not-allowed transition-colors'
                                            >
                                              发送
                                            </button>
                                            <button
                                              onClick={() => setReplyingTo(prev => ({ ...prev, [post.id]: null }))}
                                              className='px-3 py-1.5 rounded-full bg-[#e2e8f0] text-[#64748b] text-xs hover:bg-[#cbd5e1] transition-colors'
                                            >
                                              取消
                                            </button>
                                          </div>
                                        )}

                                        {/* 回复列表 */}
                                        {c.replies && c.replies.length > 0 && (
                                          <div className='mt-2 space-y-2 pl-4 border-l-2 border-[#e2e8f0]'>
                                            {c.replies.map(r => (
                                              <div key={r.id} className='flex gap-2'>
                                                <div className='w-6 h-6 rounded-full bg-gradient-to-br from-[#94a3b8] to-[#cbd5e1] flex items-center justify-center flex-shrink-0'>
                                                  <span className='text-[10px] font-semibold text-white'>
                                                    {r.user.username.charAt(0).toUpperCase()}
                                                  </span>
                                                </div>
                                                <div className='flex-1'>
                                                  <div className='bg-[#f8fafc] rounded-xl rounded-tl-sm px-3 py-1.5'>
                                                    <span className='text-xs font-medium text-[#1e293b] block mb-0.5'>{r.user.username}</span>
                                                    <span className='text-xs text-[#475569]'>{r.content}</span>
                                                  </div>
                                                  <span className='text-[10px] text-[#94a3b8] ml-1.5'>
                                                    {new Date(r.createdAt).toLocaleDateString('zh-CN')}
                                                  </span>
                                                </div>
                                              </div>
                                            ))}
                                          </div>
                                        )}

                                        {/* 展开/收起回复 */}
                                        {c._count && c._count.replies > 0 && (
                                          <button
                                            onClick={() => {
                                              setExpandedReplies(prev => {
                                                const next = new Set(prev);
                                                if (next.has(c.id)) {
                                                  next.delete(c.id);
                                                } else {
                                                  next.add(c.id);
                                                }
                                                return next;
                                              });
                                            }}
                                            className='text-xs text-[#f59e0b] hover:text-[#f97316] font-medium mt-1'
                                          >
                                            {expandedReplies.has(c.id) ? '收起回复' : `查看${c._count.replies}条回复`}
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
