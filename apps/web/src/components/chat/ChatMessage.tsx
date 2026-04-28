'use client';

import { useState, useRef, useCallback } from 'react';
import { cn } from '@/lib/utils';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { ArrowLeft, Share2, Copy, Download, Undo, Redo } from 'lucide-react';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  images: string[];
  timestamp: Date;
}

interface ChatMessageProps {
  message: Message;
}

function ImageEditorDialog({
  isOpen,
  onClose,
  imageUrl,
}: {
  isOpen: boolean;
  onClose: () => void;
  imageUrl: string;
}) {
  const [isDragging, setIsDragging] = useState(false);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const imageContainerRef = useRef<HTMLDivElement>(null);

  const handleDragStart = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    setIsDragging(true);
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    setDragStart({
      x: clientX - position.x,
      y: clientY - position.y,
    });
  }, [position]);

  const handleDragMove = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    if (!isDragging) return;
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    setPosition({
      x: clientX - dragStart.x,
      y: clientY - dragStart.y,
    });
  }, [isDragging, dragStart]);

  const handleDragEnd = useCallback(() => {
    setIsDragging(false);
  }, []);

  return (
    <DialogPrimitive.Root open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/95 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content className="fixed inset-0 z-50 w-full h-full border-0 bg-transparent p-0 shadow-none outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0">
          {/* Header */}
          <div className="absolute top-0 left-0 right-0 z-50 flex items-center justify-between px-4 py-3">
            <button
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#2a2a2a]/80 text-white/80 hover:bg-[#3a3a3a] hover:text-white transition-colors"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2">
              <button className="flex h-10 w-10 items-center justify-center rounded-full bg-[#2a2a2a]/80 text-white/80 hover:bg-[#3a3a3a] hover:text-white transition-colors">
                <Share2 className="h-5 w-5" />
              </button>
              <button className="flex h-10 w-10 items-center justify-center rounded-full bg-[#2a2a2a]/80 text-white/80 hover:bg-[#3a3a3a] hover:text-white transition-colors">
                <Copy className="h-5 w-5" />
              </button>
              <button className="flex h-10 w-10 items-center justify-center rounded-full bg-[#2a2a2a]/80 text-white/80 hover:bg-[#3a3a3a] hover:text-white transition-colors">
                <Download className="h-5 w-5" />
              </button>
              <button className="flex h-10 w-10 items-center justify-center rounded-full bg-[#2a2a2a]/80 text-white/80 hover:bg-[#3a3a3a] hover:text-white transition-colors">
                <Undo className="h-5 w-5" />
              </button>
              <button className="flex h-10 w-10 items-center justify-center rounded-full bg-[#2a2a2a]/80 text-white/80 hover:bg-[#3a3a3a] hover:text-white transition-colors">
                <Redo className="h-5 w-5" />
              </button>
              <button className="flex h-10 items-center justify-center rounded-full bg-[#3b82f6] px-4 text-white font-medium hover:bg-[#2563eb] transition-colors">
                完成
              </button>
              <div className="h-10 w-10 rounded-full bg-gradient-to-br from-[#f59e0b] to-[#f97316] flex items-center justify-center ml-2">
                <span className="text-sm font-semibold text-white">G</span>
              </div>
            </div>
          </div>

          {/* Image Container */}
          <div className="flex h-full w-full items-center justify-center overflow-hidden">
            <div
              ref={imageContainerRef}
              className="relative"
              style={{
                transform: `translate(${position.x}px, ${position.y}px)`,
                cursor: isDragging ? 'grabbing' : 'grab',
              }}
              onMouseDown={handleDragStart}
              onMouseMove={handleDragMove}
              onMouseUp={handleDragEnd}
              onMouseLeave={handleDragEnd}
              onTouchStart={handleDragStart}
              onTouchMove={handleDragMove}
              onTouchEnd={handleDragEnd}
            >
              <img
                src={imageUrl}
                alt="编辑图片"
                className="max-h-[80vh] max-w-[90vw] rounded-2xl object-contain select-none"
                draggable={false}
              />

              {/* Toolbar */}
              <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-full bg-[#1a1a1a]/90 px-2 py-2 shadow-lg backdrop-blur-sm">
                {/* Drag Handle - 6 dots */}
                <button
                  className="flex h-10 w-10 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white transition-colors"
                  title="拖动"
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                    <circle cx="2" cy="3" r="1.5" />
                    <circle cx="7" cy="3" r="1.5" />
                    <circle cx="12" cy="3" r="1.5" />
                    <circle cx="2" cy="8" r="1.5" />
                    <circle cx="7" cy="8" r="1.5" />
                    <circle cx="12" cy="8" r="1.5" />
                  </svg>
                </button>

                {/* Brush */}
                <button
                  className="flex h-10 w-10 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white transition-colors"
                  title="画笔"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M18 13.284a2.955 2.955 0 0 0 .154-3.17 3.038 3.038 0 0 0-3.17-.754L8.5 11.5l-3.5 3.5 1.5 1.5 3.5-3.5 6.484-2.14a1.038 1.038 0 0 1 1.084.257 1.055 1.055 0 0 1-.054 1.134L14.5 15.5l-2 2 1.5 1.5 2-2 1.284-1.284a2.955 2.955 0 0 0 .716-2.432Z" />
                    <path d="m3 21 2-2" />
                  </svg>
                </button>

                {/* Text */}
                <button
                  className="flex h-10 w-10 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white transition-colors"
                  title="文字"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 7V5h16v2" />
                    <path d="M12 5v14" />
                    <path d="M8 19h8" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export function ChatMessage({ message }: ChatMessageProps) {
  const isUser = message.role === 'user';
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  return (
    <>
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
                  className='relative cursor-pointer'
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    console.log('Image clicked:', img);
                    setSelectedImage(img);
                  }}
                >
                  <img
                    src={img}
                    alt={`Generated image ${index + 1}`}
                    className='max-w-[300px] max-h-[300px] object-cover rounded-xl border border-[#e2e8f0] hover:opacity-90 transition-opacity pointer-events-none'
                  />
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

      {selectedImage && (
        <ImageEditorDialog
          isOpen={!!selectedImage}
          onClose={() => setSelectedImage(null)}
          imageUrl={selectedImage}
        />
      )}
    </>
  );
}
