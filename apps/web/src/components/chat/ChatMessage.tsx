'use client';

import { cn } from '@/lib/utils';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  images: string[];
  timestamp: Date;
}

interface ChatMessageProps {
  message: Message;
  onEditImage?: (url: string, index: number) => void;
}

export function ChatMessage({ message, onEditImage }: ChatMessageProps) {
  const isUser = message.role === 'user';

  return (
    <div className={cn(
      'flex items-start gap-4',
      isUser && 'flex-row-reverse'
    )}>
      <div className={cn(
        'w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0',
        isUser
          ? 'bg-gradient-to-br from-[#64748b] to-[#94a3b8]'
          : 'bg-gradient-to-br from-[#f59e0b] to-[#f97316]'
      )}>
        <span className='text-sm font-semibold text-white'>
          {isUser ? 'U' : 'G'}
        </span>
      </div>

      <div className={cn(
        'max-w-[70%] flex flex-col gap-2',
        isUser && 'items-end'
      )}>
        <div className={cn(
          'px-4 py-3 rounded-2xl text-sm leading-relaxed shadow-sm',
          isUser
            ? 'bg-[#1e293b] text-white rounded-tr-sm'
            : 'bg-white text-[#1e293b] border border-[#e2e8f0] rounded-tl-sm'
        )}>
          {message.content}
        </div>

        {message.images.length > 0 && (
          <div className={cn(
            'flex flex-wrap gap-2',
            isUser && 'justify-end'
          )}>
            {message.images.map((img, index) => (
              <div
                key={index}
                className='relative group cursor-pointer'
                onClick={() => onEditImage?.(img, index)}
              >
                <img
                  src={img}
                  alt={`Generated image ${index + 1}`}
                  className='max-w-[300px] max-h-[300px] object-cover rounded-xl border border-[#e2e8f0] transition-transform hover:scale-[1.02]'
                />
                <div className='absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors rounded-xl flex items-center justify-center'>
                  <span className='text-white text-sm font-medium opacity-0 group-hover:opacity-100 transition-opacity drop-shadow-lg'>
                    点击编辑
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        <span className='text-xs text-[#94a3b8]'>
          {message.timestamp.toLocaleTimeString('zh-CN', {
            hour: '2-digit',
            minute: '2-digit'
          })}
        </span>
      </div>
    </div>
  );
}
