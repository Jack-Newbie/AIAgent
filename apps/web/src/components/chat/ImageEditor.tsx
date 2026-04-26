'use client';

import { useState, useCallback } from 'react';
import { X, Send, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ImageEditorProps {
  imageUrl: string;
  onSubmit: (editPrompt: string) => void;
  onClose: () => void;
  isLoading: boolean;
}

export function ImageEditor({ imageUrl, onSubmit, onClose, isLoading }: ImageEditorProps) {
  const [editPrompt, setEditPrompt] = useState('');

  const handleSubmit = useCallback(() => {
    if (editPrompt.trim()) {
      onSubmit(editPrompt.trim());
    }
  }, [editPrompt, onSubmit]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm'>
      <div className='bg-white rounded-2xl shadow-xl w-full max-w-2xl mx-4 overflow-hidden'>
        <div className='flex items-center justify-between px-6 py-4 border-b border-[#e2e8f0]'>
          <h3 className='text-lg font-semibold text-[#1e293b]'>编辑图片</h3>
          <button
            onClick={onClose}
            className='p-2 rounded-lg hover:bg-[#f1f5f9] transition-colors'
            disabled={isLoading}
          >
            <X className='h-5 w-5 text-[#64748b]' />
          </button>
        </div>

        <div className='p-6'>
          <div className='flex gap-6'>
            <div className='flex-shrink-0'>
              <img
                src={imageUrl}
                alt='Original'
                className='w-48 h-48 object-cover rounded-xl border border-[#e2e8f0]'
              />
              <p className='text-xs text-[#94a3b8] text-center mt-2'>原图</p>
            </div>

            <div className='flex-1 flex flex-col'>
              <label className='block text-sm font-medium text-[#1e293b] mb-2'>
                输入编辑指令
              </label>
              <textarea
                value={editPrompt}
                onChange={(e) => setEditPrompt(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder='例如：将背景换成海边、添加一只小猫、调整色调等...'
                className='w-full h-32 px-4 py-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] text-sm resize-none focus:outline-none focus:border-[#f59e0b] focus:ring-2 focus:ring-[#f59e0b]/20 transition-all'
                disabled={isLoading}
              />

              <div className='mt-4 flex justify-end gap-3'>
                <Button
                  variant='outline'
                  onClick={onClose}
                  disabled={isLoading}
                  className='px-4 py-2 rounded-lg border-[#e2e8f0] hover:bg-[#f1f5f9]'
                >
                  取消
                </Button>
                <Button
                  onClick={handleSubmit}
                  disabled={!editPrompt.trim() || isLoading}
                  className='px-4 py-2 rounded-lg bg-gradient-to-r from-[#f59e0b] to-[#f97316] text-white hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-all'
                >
                  {isLoading ? (
                    <>
                      <Loader2 className='h-4 w-4 mr-2 animate-spin' />
                      处理中...
                    </>
                  ) : (
                    <>
                      <Send className='h-4 w-4 mr-2' />
                      发送编辑
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}