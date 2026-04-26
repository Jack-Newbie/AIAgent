'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  Send,
  Image as ImageIcon,
  Sparkles,
  Loader2,
  X,
  Edit3,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { AppHeader, Sidebar } from '@/components/layout';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useTrack } from '@/lib/track-context';
import { ChatMessage, ImageUploader, ImageEditorCard } from '@/components/chat';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  images: string[];
  timestamp: Date;
}

interface Conversation {
  id: string;
  title: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export default function ChatPage() {
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();
  const { selectedTrackId } = useTrack();
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [showImageUploader, setShowImageUploader] = useState(false);
  const [selectedImages, setSelectedImages] = useState<string[]>([]);
  const [editingImage, setEditingImage] = useState<{ url: string; index: number } | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!isAuthLoading && !user) {
      router.push('/login');
    }
  }, [user, isAuthLoading, router]);

  useEffect(() => {
    if (user) {
      loadConversations();
    }
  }, [user]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const loadConversations = async () => {
    try {
      const result = await api.conversations.getList({ limit: 20 });
      setConversations(result.conversations);
    } catch (error) {
      console.error('[Chat] Failed to load conversations:', error);
    }
  };

  const loadConversationMessages = async (convId: string) => {
    try {
      const result = await api.conversations.getById(convId);
      const msgs: Message[] = result.conversation.messages.map((m: {
        id: string;
        role: string;
        content: string;
        images: string[];
        timestamp: string;
      }) => ({
        id: m.id,
        role: m.role as 'user' | 'assistant',
        content: m.content,
        images: m.images || [],
        timestamp: new Date(m.timestamp),
      }));
      setMessages(msgs);
      setConversationId(convId);
    } catch (error) {
      console.error('[Chat] Failed to load conversation:', error);
    }
  };

  const handleNewChat = useCallback(() => {
    setMessages([]);
    setConversationId(null);
    setSelectedImages([]);
  }, []);

  const handleSelectConversation = useCallback((convId: string) => {
    loadConversationMessages(convId);
  }, []);

  const handleSendMessage = async () => {
    if ((!inputValue.trim() && selectedImages.length === 0) || isLoading) return;
    if (!selectedTrackId) {
      alert('请先选择赛道');
      return;
    }

    const userMessage: Message = {
      id: `user_${Date.now()}`,
      role: 'user',
      content: inputValue.trim(),
      images: selectedImages,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInputValue('');
    setSelectedImages([]);
    setIsLoading(true);

    const historyMessages = messages.map(m => ({
      role: m.role,
      content: m.content,
      images: m.images,
    }));

    try {
      const result = await api.gemini.sendMessage(
        userMessage.content,
        conversationId,
        historyMessages,
        undefined,
        120000,
        selectedTrackId
      );

      const assistantMessage: Message = {
        id: result.message_id,
        role: 'assistant',
        content: result.content,
        images: result.images || [],
        timestamp: new Date(),
      };

      setMessages(prev => [...prev, assistantMessage]);
      setConversationId(result.conversation_id);

    } catch (error) {
      console.error('[Chat] Send message error:', error);
      const errorMessage: Message = {
        id: `error_${Date.now()}`,
        role: 'assistant',
        content: error instanceof Error ? error.message : '发送消息失败，请重试',
        images: [],
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleImageUpload = (base64Image: string) => {
    setSelectedImages(prev => [...prev, base64Image]);
    setShowImageUploader(false);
  };

  const handleImageEdit = (imageUrl: string, index: number) => {
    setEditingImage({ url: imageUrl, index });
  };

  const handleEditSubmit = async (editPrompt: string) => {
    if (!editingImage || !editPrompt.trim()) return;

    const originalImage = editingImage.url;
    setEditingImage(null);
    setIsLoading(true);

    const historyMessages = messages
      .filter(m => m.images.length === 0)
      .map(m => ({
        role: m.role,
        content: m.content,
        images: [],
      }));

    try {
      const result = await api.gemini.sendMessage(
        editPrompt,
        conversationId,
        [...historyMessages, {
          role: 'user',
          content: editPrompt,
          images: [originalImage],
        }],
        undefined,
        120000,
        selectedTrackId
      );

      const assistantMessage: Message = {
        id: result.message_id,
        role: 'assistant',
        content: result.content,
        images: result.images || [],
        timestamp: new Date(),
      };

      setMessages(prev => [...prev, assistantMessage]);

    } catch (error) {
      console.error('[Chat] Edit image error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const removeSelectedImage = (index: number) => {
    setSelectedImages(prev => prev.filter((_, i) => i !== index));
  };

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
        <Sidebar
          onNewChat={handleNewChat}
          onSelectConversation={handleSelectConversation}
          currentConversationId={conversationId}
          refreshTrigger={messages.length}
        />
        <main className='flex-1 flex flex-col ml-[280px] overflow-hidden'>
          <div className='flex-1 overflow-y-auto p-6'>
            <div className='max-w-3xl mx-auto space-y-6'>
              {messages.length === 0 && !isLoading && (
                <div className='text-center py-12'>
                  <div className='h-16 w-16 mx-auto rounded-full bg-gradient-to-br from-[#f59e0b] to-[#f97316] flex items-center justify-center mb-4'>
                    <Sparkles className='h-8 w-8 text-white' />
                  </div>
                  <h2 className='text-xl font-bold text-[#1e293b] mb-2'>Gemini AI 助手</h2>
                  <p className='text-sm text-[#64748b] max-w-md mx-auto'>
                    我可以帮你生成图片、编辑图片，或者进行普通对话。
                    试着发送&quot;画一只可爱的猫&quot;或&quot;将这张图的背景换成海边&quot;吧！
                  </p>
                </div>
              )}

              {messages.map(message => (
                <ChatMessage
                  key={message.id}
                  message={message}
                  onEditImage={message.images.length > 0 ? (url, index) => handleImageEdit(url, index) : undefined}
                />
              ))}

              {isLoading && (
                <div className='flex items-start gap-4'>
                  <div className='w-10 h-10 rounded-full bg-gradient-to-br from-[#f59e0b] to-[#f97316] flex items-center justify-center flex-shrink-0'>
                    <Sparkles className='h-5 w-5 text-white' />
                  </div>
                  <div className='bg-white rounded-2xl rounded-tl-sm border border-[#e2e8f0] px-4 py-3 shadow-sm'>
                    <div className='flex items-center gap-2 text-[#64748b]'>
                      <Loader2 className='h-4 w-4 animate-spin' />
                      <span className='text-sm'>思考中...</span>
                    </div>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          </div>

          <div className='bg-[#f8fafc] p-4'>
            <div className='w-full'>
              {selectedImages.length > 0 && (
                <div className='flex gap-2 mb-3 flex-wrap px-1'>
                  {selectedImages.map((img, index) => (
                    <div key={index} className='relative group'>
                      <img
                        src={img}
                        alt={`Selected ${index + 1}`}
                        className='h-16 w-16 object-cover rounded-lg border border-[#e2e8f0]'
                      />
                      <button
                        onClick={() => removeSelectedImage(index)}
                        className='absolute -top-2 -right-2 h-5 w-5 bg-red-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity'
                      >
                        <X className='h-3 w-3' />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className='bg-white rounded-2xl shadow-sm border border-[#e2e8f0] p-3'>
                <textarea
                  ref={inputRef}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder='这里输入消息，按 Enter 发送'
                  className='w-full px-2 py-2 text-sm resize-none focus:outline-none bg-transparent'
                  rows={1}
                  style={{ minHeight: '24px', maxHeight: '200px' }}
                />

                <div className='flex items-center justify-between mt-2 pt-2 border-t border-[#f1f5f9]'>
                  <div className='flex items-center gap-1'>
                    <Button
                      variant='ghost'
                      size='icon'
                      onClick={() => setShowImageUploader(true)}
                      className='h-8 w-8 rounded-lg hover:bg-[#f1f5f9] text-[#64748b]'
                    >
                      <ImageIcon className='h-4 w-4' />
                    </Button>
                    <Button
                      variant='ghost'
                      size='icon'
                      className='h-8 w-8 rounded-lg hover:bg-[#f1f5f9] text-[#64748b]'
                    >
                      <svg className='h-4 w-4' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2'>
                        <path d='M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48' />
                      </svg>
                    </Button>
                    <Button
                      variant='ghost'
                      size='icon'
                      className='h-8 w-8 rounded-lg hover:bg-[#f1f5f9] text-[#10b981]'
                    >
                      <Sparkles className='h-4 w-4' />
                    </Button>
                    <Button
                      variant='ghost'
                      size='icon'
                      className='h-8 w-8 rounded-lg hover:bg-[#f1f5f9] text-[#64748b]'
                    >
                      <svg className='h-4 w-4' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2'>
                        <rect x='3' y='3' width='18' height='18' rx='2' ry='2' />
                        <line x1='9' y1='9' x2='15' y2='15' />
                        <line x1='15' y1='9' x2='9' y2='15' />
                      </svg>
                    </Button>
                    <Button
                      variant='ghost'
                      size='icon'
                      className='h-8 w-8 rounded-lg hover:bg-[#f1f5f9] text-[#64748b]'
                    >
                      <svg className='h-4 w-4' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2'>
                        <circle cx='12' cy='12' r='10' />
                        <path d='M12 16v-4M12 8h.01' />
                      </svg>
                    </Button>
                    <Button
                      variant='ghost'
                      size='icon'
                      className='h-8 w-8 rounded-lg hover:bg-[#f1f5f9] text-[#64748b]'
                    >
                      <svg className='h-4 w-4' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2'>
                        <circle cx='12' cy='12' r='10' />
                        <polyline points='12 6 12 12 16 14' />
                      </svg>
                    </Button>
                  </div>

                  <div className='flex items-center gap-2'>
                    <Button
                      variant='ghost'
                      size='icon'
                      className='h-8 w-8 rounded-lg hover:bg-[#f1f5f9] text-[#64748b]'
                    >
                      <svg className='h-4 w-4' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2'>
                        <path d='M12 20h9M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z' />
                      </svg>
                    </Button>
                    <Button
                      onClick={handleSendMessage}
                      disabled={!inputValue.trim() && selectedImages.length === 0 || isLoading}
                      className='h-8 w-8 rounded-full bg-gradient-to-r from-[#f59e0b] to-[#f97316] text-white hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-all p-0'
                    >
                      {isLoading ? (
                        <Loader2 className='h-4 w-4 animate-spin' />
                      ) : (
                        <Send className='h-4 w-4' />
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      {showImageUploader && (
        <ImageUploader
          onUpload={handleImageUpload}
          onClose={() => setShowImageUploader(false)}
        />
      )}

      {editingImage && (
        <ImageEditorCard
          imageUrl={editingImage.url}
          onClose={() => setEditingImage(null)}
        />
      )}
    </div>
  );
}