'use client';

import { useState, useCallback, useRef } from 'react';
import { X, Check } from 'lucide-react';
import { EditToolbar, type EditTool } from './EditToolbar';
import { ColorPicker } from './ColorPicker';
import { ImageCanvas, type DrawPath, type TextBox, type ImageCanvasRef } from './ImageCanvas';
import { cn } from '@/lib/utils';

interface ImageEditorCardProps {
  imageUrl: string;
  onClose: () => void;
  onSave?: (imageDataUrl: string) => void;
}

export function ImageEditorCard({
  imageUrl,
  onClose,
  onSave,
}: ImageEditorCardProps) {
  const [selectedColor, setSelectedColor] = useState('red');
  const [activeTool, setActiveTool] = useState<EditTool | null>(null);
  const [drawPaths, setDrawPaths] = useState<DrawPath[]>([]);
  const [textBoxes, setTextBoxes] = useState<TextBox[]>([]);
  const [savedDrawPaths, setSavedDrawPaths] = useState<DrawPath[]>([]);
  const [savedTextBoxes, setSavedTextBoxes] = useState<TextBox[]>([]);
  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const imageCanvasRef = useRef<ImageCanvasRef>(null);

  // 处理工具切换 - 自动保存画笔内容
  const handleToolChange = useCallback((tool: EditTool | null) => {
    // 如果从画笔工具切换到其他工具，自动保存当前绘画内容
    if (activeTool === 'draw' && tool !== 'draw') {
      setSavedDrawPaths([...drawPaths]);
    }

    setActiveTool(tool);
  }, [activeTool, drawPaths]);

  // 处理绘画路径变化
  const handleDrawPathsChange = useCallback((paths: DrawPath[]) => {
    setDrawPaths(paths);
  }, []);

  // 处理文字框变化
  const handleTextBoxesChange = useCallback((boxes: TextBox[]) => {
    setTextBoxes(boxes);
  }, []);

  // 关闭时保存所有内容
  const handleClose = () => {
    setSavedDrawPaths([...drawPaths]);
    setSavedTextBoxes([...textBoxes]);
    onClose();
  };

  // 处理保存
  const handleSave = () => {
    if (onSave && imageCanvasRef.current) {
      const imageData = imageCanvasRef.current.exportImage();
      if (imageData) {
        onSave(imageData);
      }
    }
    handleClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* 头部 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h3 className="text-lg font-semibold text-gray-900">图片编辑</h3>
          <div className="flex items-center gap-2">
            {onSave && (
              <button
                onClick={handleSave}
                className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-[#f59e0b] to-[#f97316] text-white rounded-lg hover:opacity-90 transition-opacity text-sm font-medium"
              >
                <Check className="h-4 w-4" />
                保存
              </button>
            )}
            <button
              onClick={handleClose}
              className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
            >
              <X className="h-5 w-5 text-gray-500" />
            </button>
          </div>
        </div>

        {/* 图片编辑区域 */}
        <div className="flex-1 overflow-hidden bg-gray-50 relative" ref={canvasContainerRef}>
          <ImageCanvas
            ref={imageCanvasRef}
            imageUrl={imageUrl}
            activeTool={activeTool}
            selectedColor={selectedColor}
            onDrawPathsChange={handleDrawPathsChange}
            onTextBoxesChange={handleTextBoxesChange}
            className="w-full h-full"
          />

          {/* 悬浮工具栏 - 固定在图片中下方 */}
          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-3 z-20">
            {/* 画笔颜色选择栏 - 仅在画笔工具激活时显示 */}
            <div
              className={cn(
                'transition-all duration-300 ease-out',
                activeTool === 'draw'
                  ? 'opacity-100 translate-y-0 pointer-events-auto'
                  : 'opacity-0 translate-y-4 pointer-events-none'
              )}
            >
              <ColorPicker
                selectedColor={selectedColor}
                onColorSelect={setSelectedColor}
              />
            </div>

            {/* 主工具栏 */}
            <EditToolbar
              activeTool={activeTool}
              onToolChange={handleToolChange}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
