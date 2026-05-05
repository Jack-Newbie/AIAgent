'use client';

import { useState, useRef, useEffect, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Send, ChevronDown, Upload, Download, ZoomIn, X, ZoomOut, RotateCcw, User, AlertCircle, Sparkles, Image as ImageIcon } from 'lucide-react';
import { cn, storePendingImage } from '@/lib/utils';
import { AppHeader, Sidebar } from '@/components/layout';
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

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  images?: string[];
  timestamp: Date;
  duration?: string;
  submissionId?: string;
}

type ToolType = 'drag' | 'brush' | 'text' | null;

const BRUSH_COLORS = [
  { name: 'red', value: '#FF5252' },
  { name: 'yellow', value: '#FFD740' },
  { name: 'green', value: '#00E676' },
  { name: 'blue', value: '#00B0FF' },
  { name: 'white', value: '#FFFFFF' },
];

interface DrawingPoint {
  x: number;
  y: number;
}

interface DrawingStroke {
  points: DrawingPoint[];
  color: string;
  width: number;
}

interface TextBox {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  fontSize: number;
}

interface ActiveTextInput {
  id: string;
  x: number;
  y: number;
  text: string;
}

function ImagePreview({ src, alt, isOpen, onClose, onComplete }: {
  src: string;
  alt: string;
  isOpen: boolean;
  onClose: () => void;
  onComplete?: (editedImageBase64: string) => void;
}) {
  const [scale, setScale] = useState(1);
  const [toolbarPosition, setToolbarPosition] = useState({ x: 0, y: 0 });
  const [isDraggingToolbar, setIsDraggingToolbar] = useState(false);
  const [toolbarDragStart, setToolbarDragStart] = useState({ x: 0, y: 0 });
  const [activeTool, setActiveTool] = useState<ToolType>(null);
  const [selectedColor, setSelectedColor] = useState(BRUSH_COLORS[0].value);
  const [isDrawing, setIsDrawing] = useState(false);
  const [strokes, setStrokes] = useState<DrawingStroke[]>([]);
  const [currentStroke, setCurrentStroke] = useState<DrawingStroke | null>(null);
  const [textBoxes, setTextBoxes] = useState<TextBox[]>([]);
  const [activeTextInput, setActiveTextInput] = useState<ActiveTextInput | null>(null);
  const [showTextColorPicker, setShowTextColorPicker] = useState(false);
  const [selectedTextColor, setSelectedTextColor] = useState('#FFFFFF');

  // 撤销/重做状态
  const [history, setHistory] = useState<{ strokes: DrawingStroke[]; textBoxes: TextBox[] }[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const textInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setScale(1);
      setToolbarPosition({ x: 0, y: 0 });
      setActiveTool(null);
      setStrokes([]);
      setCurrentStroke(null);
      setTextBoxes([]);
      setActiveTextInput(null);
      setShowTextColorPicker(false);
      // 初始化历史记录
      setHistory([]);
      setHistoryIndex(-1);
    }
  }, [isOpen]);

  // 保存当前状态到历史记录
  const saveToHistory = useCallback(() => {
    setHistory(prev => {
      // 删除当前索引之后的历史记录（重做记录）
      const newHistory = prev.slice(0, historyIndex + 1);
      // 添加新状态
      newHistory.push({
        strokes: [...strokes],
        textBoxes: [...textBoxes],
      });
      // 限制历史记录数量（最多50步）
      if (newHistory.length > 50) {
        newHistory.shift();
      }
      return newHistory;
    });
    setHistoryIndex(prev => Math.min(prev + 1, 49));
  }, [strokes, textBoxes, historyIndex]);

  // 撤销
  const handleUndo = useCallback(() => {
    if (historyIndex > 0) {
      const newIndex = historyIndex - 1;
      const state = history[newIndex];
      setStrokes(state.strokes);
      setTextBoxes(state.textBoxes);
      setHistoryIndex(newIndex);
    } else if (historyIndex === 0) {
      // 回到初始状态
      setStrokes([]);
      setTextBoxes([]);
      setHistoryIndex(-1);
    }
  }, [history, historyIndex]);

  // 重做
  const handleRedo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      const newIndex = historyIndex + 1;
      const state = history[newIndex];
      setStrokes(state.strokes);
      setTextBoxes(state.textBoxes);
      setHistoryIndex(newIndex);
    }
  }, [history, historyIndex]);

  // 监听编辑操作，自动保存到历史记录
  useEffect(() => {
    // 当有新的stroke或textBox时，保存到历史记录
    if (isOpen && (strokes.length > 0 || textBoxes.length > 0)) {
      // 检查是否需要保存（避免重复保存）
      const lastHistory = history[historyIndex];
      const currentState = { strokes, textBoxes };

      if (!lastHistory ||
        JSON.stringify(lastHistory.strokes) !== JSON.stringify(currentState.strokes) ||
        JSON.stringify(lastHistory.textBoxes) !== JSON.stringify(currentState.textBoxes)) {
        // 使用防抖，避免频繁保存
        const timer = setTimeout(() => {
          saveToHistory();
        }, 300);
        return () => clearTimeout(timer);
      }
    }
  }, [strokes, textBoxes, isOpen, history, historyIndex, saveToHistory]);

  // 自动聚焦文字输入框
  useEffect(() => {
    if (activeTextInput && textInputRef.current) {
      textInputRef.current.focus();
    }
  }, [activeTextInput]);

  // 保存当前文字输入
  const saveActiveText = useCallback(() => {
    if (activeTextInput && activeTextInput.text.trim()) {
      const newTextBox: TextBox = {
        id: activeTextInput.id,
        x: activeTextInput.x,
        y: activeTextInput.y,
        text: activeTextInput.text,
        color: selectedTextColor,
        fontSize: 24,
      };
      setTextBoxes(prev => [...prev, newTextBox]);
    }
    setActiveTextInput(null);
  }, [activeTextInput, selectedTextColor]);

  // 处理文字工具切换
  const handleTextToolToggle = useCallback(() => {
    if (activeTool === 'text') {
      // 取消选中时保存当前输入
      saveActiveText();
      setActiveTool(null);
      setShowTextColorPicker(false);
    } else {
      setActiveTool('text');
      setShowTextColorPicker(true);
    }
  }, [activeTool, saveActiveText]);

  // 合成编辑后的图片
  const generateEditedImage = useCallback(async (): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = imageRef.current;
      const canvas = canvasRef.current;
      if (!img || !canvas) {
        reject(new Error('图片或画布未准备好'));
        return;
      }

      // 创建一个新的canvas来合成最终图片
      const finalCanvas = document.createElement('canvas');
      finalCanvas.width = img.naturalWidth;
      finalCanvas.height = img.naturalHeight;
      const ctx = finalCanvas.getContext('2d');
      if (!ctx) {
        reject(new Error('无法获取canvas上下文'));
        return;
      }

      // 绘制原始图片
      ctx.drawImage(img, 0, 0);

      // 绘制画笔涂鸦
      const canvasCtx = canvas.getContext('2d');
      if (canvasCtx) {
        ctx.drawImage(canvas, 0, 0);
      }

      // 绘制已保存的文字
      textBoxes.forEach(textBox => {
        ctx.font = `${textBox.fontSize}px sans-serif`;
        ctx.fillStyle = textBox.color;
        ctx.textBaseline = 'bottom';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
        ctx.shadowBlur = 4;
        ctx.fillText(textBox.text, textBox.x, textBox.y);
        ctx.shadowBlur = 0;
      });

      // 如果有正在输入的文字，也绘制上去
      if (activeTextInput && activeTextInput.text.trim()) {
        ctx.font = '24px sans-serif';
        ctx.fillStyle = selectedTextColor;
        ctx.textBaseline = 'bottom';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
        ctx.shadowBlur = 4;
        ctx.fillText(activeTextInput.text, activeTextInput.x, activeTextInput.y);
        ctx.shadowBlur = 0;
      }

      // 转换为base64
      try {
        const base64 = finalCanvas.toDataURL('image/png');
        resolve(base64);
      } catch (error) {
        reject(error);
      }
    });
  }, [textBoxes, activeTextInput, selectedTextColor]);

  // 处理完成按钮点击
  const handleComplete = useCallback(async () => {
    if (!onComplete) return;

    try {
      // 先保存当前正在输入的文字
      if (activeTextInput) {
        saveActiveText();
      }

      // 生成编辑后的图片
      const editedImageBase64 = await generateEditedImage();

      // 调用回调函数
      onComplete(editedImageBase64);

      // 关闭预览
      onClose();
    } catch (error) {
      console.error('生成编辑图片失败:', error);
      alert('保存编辑失败，请重试');
    }
  }, [onComplete, activeTextInput, saveActiveText, generateEditedImage, onClose]);

  useEffect(() => {
    if (!isOpen || !imageRef.current || !canvasRef.current) return;

    const img = imageRef.current;
    const canvas = canvasRef.current;

    const updateCanvasSize = () => {
      if (img.naturalWidth && img.naturalHeight) {
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        redrawCanvas();
      }
    };

    if (img.complete) {
      updateCanvasSize();
    } else {
      img.onload = updateCanvasSize;
    }
  }, [isOpen, src]);

  const redrawCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    strokes.forEach(stroke => {
      drawStroke(ctx, stroke);
    });

    if (currentStroke) {
      drawStroke(ctx, currentStroke);
    }
  };

  const drawStroke = (ctx: CanvasRenderingContext2D, stroke: DrawingStroke) => {
    if (stroke.points.length < 2) return;

    ctx.beginPath();
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.moveTo(stroke.points[0].x, stroke.points[0].y);

    for (let i = 1; i < stroke.points.length; i++) {
      const prev = stroke.points[i - 1];
      const curr = stroke.points[i];
      const midX = (prev.x + curr.x) / 2;
      const midY = (prev.y + curr.y) / 2;
      ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
    }

    const last = stroke.points[stroke.points.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleZoomIn = () => setScale(prev => Math.min(prev * 1.2, 5));
  const handleZoomOut = () => setScale(prev => Math.max(prev / 1.2, 0.5));
  const handleReset = () => {
    setScale(1);
    setToolbarPosition({ x: 0, y: 0 });
  };

  const handleToolbarMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingToolbar(true);
    setToolbarDragStart({
      x: e.clientX - toolbarPosition.x,
      y: e.clientY - toolbarPosition.y,
    });
  };

  const handleToolbarMouseMove = (e: React.MouseEvent) => {
    if (isDraggingToolbar) {
      setToolbarPosition({
        x: e.clientX - toolbarDragStart.x,
        y: e.clientY - toolbarDragStart.y,
      });
    }
  };

  const handleToolbarMouseUp = () => {
    setIsDraggingToolbar(false);
  };

  const getCanvasCoordinates = (e: React.MouseEvent | React.Touch): DrawingPoint | null => {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (!canvas || !img) return null;

    // 使用图片元素作为参考，因为图片和canvas是叠加的
    const imgRect = img.getBoundingClientRect();

    // 计算相对于图片显示区域的百分比位置
    const percentX = (e.clientX - imgRect.left) / imgRect.width;
    const percentY = (e.clientY - imgRect.top) / imgRect.height;

    // 映射到 canvas 实际像素尺寸（与图片自然尺寸相同）
    const x = percentX * canvas.width;
    const y = percentY * canvas.height;

    return { x, y };
  };

  // 处理图片点击创建文字输入
  const handleImageClick = useCallback((e: React.MouseEvent) => {
    if (activeTool !== 'text') return;
    e.preventDefault();
    e.stopPropagation();

    // 如果已有活跃输入，先保存
    if (activeTextInput) {
      saveActiveText();
      return;
    }

    const coords = getCanvasCoordinates(e);
    if (!coords) return;

    // 创建新的文字输入
    const newInput: ActiveTextInput = {
      id: `text-${Date.now()}`,
      x: coords.x,
      y: coords.y,
      text: '',
    };
    setActiveTextInput(newInput);
  }, [activeTool, activeTextInput, saveActiveText]);

  // 处理文字输入变化
  const handleTextInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (activeTextInput) {
      setActiveTextInput({
        ...activeTextInput,
        text: e.target.value,
      });
    }
  }, [activeTextInput]);

  // 处理文字输入按键
  const handleTextInputKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      saveActiveText();
    }
  }, [saveActiveText]);

  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    if (activeTool !== 'brush') return;
    e.preventDefault();
    e.stopPropagation();

    const coords = getCanvasCoordinates(e);
    if (!coords) return;

    setIsDrawing(true);
    setCurrentStroke({
      points: [coords],
      color: selectedColor,
      width: 4 / scale,
    });
  };

  const handleCanvasMouseMove = (e: React.MouseEvent) => {
    if (!isDrawing || activeTool !== 'brush' || !currentStroke) return;
    e.preventDefault();
    e.stopPropagation();

    const coords = getCanvasCoordinates(e);
    if (!coords) return;

    setCurrentStroke(prev => {
      if (!prev) return null;
      return {
        ...prev,
        points: [...prev.points, coords],
      };
    });
  };

  const handleCanvasMouseUp = (e: React.MouseEvent) => {
    if (!isDrawing || !currentStroke) return;
    e.preventDefault();
    e.stopPropagation();

    setIsDrawing(false);
    setStrokes(prev => [...prev, currentStroke]);
    setCurrentStroke(null);
  };

  const handleCanvasTouchStart = (e: React.TouchEvent) => {
    if (activeTool !== 'brush') return;
    e.preventDefault();

    const touch = e.touches[0];
    const coords = getCanvasCoordinates(touch as unknown as React.Touch);
    if (!coords) return;

    setIsDrawing(true);
    setCurrentStroke({
      points: [coords],
      color: selectedColor,
      width: 4 / scale,
    });
  };

  const handleCanvasTouchMove = (e: React.TouchEvent) => {
    if (!isDrawing || activeTool !== 'brush' || !currentStroke) return;
    e.preventDefault();

    const touch = e.touches[0];
    const coords = getCanvasCoordinates(touch as unknown as React.Touch);
    if (!coords) return;

    setCurrentStroke(prev => {
      if (!prev) return null;
      return {
        ...prev,
        points: [...prev.points, coords],
      };
    });
  };

  const handleCanvasTouchEnd = (e: React.TouchEvent) => {
    if (!isDrawing || !currentStroke) return;
    e.preventDefault();

    setIsDrawing(false);
    setStrokes(prev => [...prev, currentStroke]);
    setCurrentStroke(null);
  };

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

    const container = containerRef.current;
    container.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      container.removeEventListener('wheel', handleWheel);
    };
  }, [isOpen]);

  useEffect(() => {
    redrawCanvas();
  }, [currentStroke, strokes]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/95"
      onClick={onClose}
      onMouseMove={handleToolbarMouseMove}
      onMouseUp={handleToolbarMouseUp}
      onMouseLeave={handleToolbarMouseUp}
    >
      <div className="absolute top-4 right-4 flex items-center gap-2 z-10">
        {/* 撤销/重做按钮 */}
        <div className="flex items-center gap-1 bg-white/10 backdrop-blur-sm rounded-lg p-1">
          <button
            onClick={(e) => { e.stopPropagation(); handleUndo(); }}
            disabled={historyIndex < 0}
            className="p-2 rounded-md hover:bg-white/20 disabled:opacity-30 disabled:hover:bg-transparent text-white transition-colors"
            title="撤销"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 7v6h6" />
              <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
            </svg>
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); handleRedo(); }}
            disabled={historyIndex >= history.length - 1}
            className="p-2 rounded-md hover:bg-white/20 disabled:opacity-30 disabled:hover:bg-transparent text-white transition-colors"
            title="重做"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 7v6h-6" />
              <path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13" />
            </svg>
          </button>
        </div>

        {/* 完成按钮 */}
        {onComplete && (
          <button
            onClick={(e) => { e.stopPropagation(); handleComplete(); }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#f59e0b] to-[#f97316] text-white font-medium text-sm hover:opacity-90 active:scale-95 transition-all duration-200 shadow-lg"
            title="完成编辑"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            完成
          </button>
        )}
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

      <div
        ref={containerRef}
        className="relative max-w-[90vw] max-h-[90vh] overflow-hidden cursor-default"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="relative inline-block"
          style={{
            transform: `scale(${scale})`,
            transformOrigin: 'center center',
          }}
        >
          <img
            ref={imageRef}
            src={src}
            alt={alt}
            className={cn(
              "max-w-full max-h-[80vh] object-contain transition-transform duration-150",
              activeTool === 'text' ? "cursor-text" : ""
            )}
            draggable={false}
            onClick={handleImageClick}
          />

          {/* 绘画画布 */}
          <canvas
            ref={canvasRef}
            className={cn(
              "absolute inset-0 w-full h-full",
              activeTool === 'brush' ? "cursor-crosshair" : "pointer-events-none"
            )}
            onMouseDown={handleCanvasMouseDown}
            onMouseMove={handleCanvasMouseMove}
            onMouseUp={handleCanvasMouseUp}
            onMouseLeave={handleCanvasMouseUp}
            onTouchStart={handleCanvasTouchStart}
            onTouchMove={handleCanvasTouchMove}
            onTouchEnd={handleCanvasTouchEnd}
          />

          {/* 画笔颜色选择器 - 显示在工具栏正上方 */}
          {activeTool === 'brush' && (
            <div
              className="absolute left-1/2 -translate-x-1/2 z-20 pointer-events-auto"
              style={{
                bottom: `calc(60px - ${toolbarPosition.y}px)`,
              }}
            >
              <div className="flex items-center gap-3 rounded-full bg-[#1a1a1a]/95 px-4 py-2.5 shadow-xl backdrop-blur-md border border-white/10 mb-3">
                {BRUSH_COLORS.map((color) => (
                  <button
                    key={color.name}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedColor(color.value);
                    }}
                    className={cn(
                      "w-8 h-8 rounded-full transition-all duration-200 flex-shrink-0",
                      selectedColor === color.value
                        ? "ring-2 ring-white ring-offset-2 ring-offset-[#1a1a1a] scale-110 shadow-lg"
                        : "hover:scale-105 hover:shadow-md"
                    )}
                    style={{ backgroundColor: color.value }}
                    title={color.name}
                  />
                ))}
              </div>
            </div>
          )}

          {/* 文字颜色选择器 - 显示在工具栏正上方 */}
          {showTextColorPicker && activeTool === 'text' && (
            <div
              className="absolute left-1/2 -translate-x-1/2 z-20 pointer-events-auto"
              style={{
                bottom: `calc(60px - ${toolbarPosition.y}px)`,
              }}
            >
              <div className="flex items-center gap-3 rounded-full bg-[#1a1a1a]/95 px-4 py-2.5 shadow-xl backdrop-blur-md border border-white/10 mb-3">
                {BRUSH_COLORS.map((color) => (
                  <button
                    key={color.name}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedTextColor(color.value);
                    }}
                    className={cn(
                      "w-8 h-8 rounded-full transition-all duration-200 flex-shrink-0",
                      selectedTextColor === color.value
                        ? "ring-2 ring-white ring-offset-2 ring-offset-[#1a1a1a] scale-110 shadow-lg"
                        : "hover:scale-105 hover:shadow-md"
                    )}
                    style={{ backgroundColor: color.value }}
                    title={color.name}
                  />
                ))}
              </div>
            </div>
          )}

          {/* 已保存的文字框 */}
          {textBoxes.map((textBox) => (
            <div
              key={textBox.id}
              className="absolute pointer-events-none select-none"
              style={{
                left: `${(textBox.x / (imageRef.current?.naturalWidth || 1)) * 100}%`,
                top: `${(textBox.y / (imageRef.current?.naturalHeight || 1)) * 100}%`,
                color: textBox.color,
                fontSize: `${textBox.fontSize}px`,
                fontWeight: 500,
                textShadow: '0 1px 3px rgba(0,0,0,0.5)',
                whiteSpace: 'nowrap',
                transform: 'translate(0, -100%)',
                lineHeight: 1.2,
                maxWidth: '100%',
                overflow: 'visible',
              }}
            >
              {textBox.text}
            </div>
          ))}

          {/* 活跃的文字输入 */}
          {activeTextInput && imageRef.current && (
            <div
              className="absolute z-30"
              style={{
                left: `${(activeTextInput.x / imageRef.current.naturalWidth) * 100}%`,
                top: `${(activeTextInput.y / imageRef.current.naturalHeight) * 100}%`,
                transform: 'translate(0, -100%)',
                maxWidth: '100%',
              }}
            >
              <input
                ref={textInputRef}
                type="text"
                value={activeTextInput.text}
                onChange={handleTextInputChange}
                onKeyDown={handleTextInputKeyDown}
                onBlur={saveActiveText}
                className="bg-transparent border-none outline-none text-white text-2xl font-medium whitespace-nowrap min-w-[100px] max-w-full"
                style={{
                  color: selectedTextColor,
                  textShadow: '0 1px 3px rgba(0,0,0,0.5)',
                  caretColor: selectedTextColor,
                  width: 'auto',
                }}
                placeholder=""
                autoFocus
              />
            </div>
          )}

          <div
            className="absolute flex items-center gap-1 rounded-full bg-[#1a1a1a]/90 px-2 py-2 shadow-lg backdrop-blur-sm z-10"
            style={{
              left: `calc(50% + ${toolbarPosition.x}px)`,
              top: `calc(100% - 60px + ${toolbarPosition.y}px)`,
              transform: 'translateX(-50%)',
              cursor: isDraggingToolbar ? 'grabbing' : 'grab',
            }}
          >
            <button
              className={cn(
                "flex h-10 w-10 items-center justify-center rounded-full transition-all duration-200",
                activeTool === 'drag'
                  ? "bg-[#2563eb] text-white"
                  : "text-white/60 hover:text-white"
              )}
              title="拖动"
              onMouseDown={handleToolbarMouseDown}
              onClick={() => setActiveTool('drag')}
            >
              <svg width="16" height="18" viewBox="0 0 16 18" fill="currentColor">
                <circle cx="4" cy="3" r="1.8" />
                <circle cx="12" cy="3" r="1.8" />
                <circle cx="4" cy="9" r="1.8" />
                <circle cx="12" cy="9" r="1.8" />
                <circle cx="4" cy="15" r="1.8" />
                <circle cx="12" cy="15" r="1.8" />
              </svg>
            </button>

            <button
              className={cn(
                "flex h-10 w-10 items-center justify-center rounded-full transition-all duration-200 overflow-hidden",
                activeTool === 'brush'
                  ? "bg-[#2563eb] ring-2 ring-white/50"
                  : "bg-white/10 hover:bg-white/20"
              )}
              title="画笔"
              onClick={() => setActiveTool(activeTool === 'brush' ? null : 'brush')}
            >
              <img
                src="/images/brush-icon.png"
                alt="画笔"
                className="h-6 w-6 object-contain"
              />
            </button>

            <button
              className={cn(
                "flex h-10 w-10 items-center justify-center rounded-full transition-all duration-200",
                activeTool === 'text'
                  ? "bg-[#2563eb] text-white"
                  : "text-white/60 hover:text-white"
              )}
              title="文字"
              onClick={handleTextToolToggle}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 7V5h16v2" />
                <path d="M12 5v14" />
                <path d="M8 19h8" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

async function downloadImage(imageUrl: string, filename?: string) {
  try {
    const response = await fetch(imageUrl);
    if (!response.ok) throw new Error('下载失败');

    const blob = await response.blob();
    const blobUrl = window.URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = blobUrl;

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
  return (
    <Suspense fallback={
      <div className='flex h-screen items-center justify-center bg-[#f8fafc]'>
        <div className='text-center'>
          <div className='h-8 w-8 animate-spin rounded-full border-4 border-[#e2e8f0] border-t-[#f59e0b] mx-auto mb-4'></div>
          <p className='text-[#64748b]'>加载中...</p>
        </div>
      </div>
    }>
      <ContestPageContent />
    </Suspense>
  );
}

function ContestPageContent() {
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();
  const { selectedTrackId } = useTrack();
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [previewImage, setPreviewImage] = useState<{ src: string; alt: string } | null>(null);
  const [downloadingImages, setDownloadingImages] = useState<Set<string>>(new Set());
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [showTokenDialog, setShowTokenDialog] = useState(false);
  const [uploadedImages, setUploadedImages] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!isAuthLoading && !user) {
      router.push('/login');
    }
  }, [user, isAuthLoading, router]);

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

  const handleNewChat = useCallback(() => {
    setMessages([]);
    setCurrentConversationId(null);
  }, []);

  const handleSelectConversation = useCallback(async (conversationId: string) => {
    try {
      setIsGenerating(true);
      setMessages([]);
      const result = await api.conversations.getById(conversationId);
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
      setCurrentConversationId(conversationId);
    } catch (error) {
      console.error('[Contest] Failed to load conversation:', error);
      alert('加载对话失败，请重试');
    } finally {
      setIsGenerating(false);
    }
  }, []);

  const handleGenerate = useCallback(async () => {
    if ((!prompt.trim() && uploadedImages.length === 0) || isGenerating) return;
    console.log('[Contest] handleGenerate selectedTrackId:', selectedTrackId);

    let currentConvId = currentConversationId;
    const isNewConversation = !currentConvId;

    if (!currentConvId) {
      try {
        const result = await api.conversations.create();
        currentConvId = result.conversation.id;
        setCurrentConversationId(result.conversation.id);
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
      images: uploadedImages.length > 0 ? uploadedImages : undefined,
      timestamp: new Date(),
    };

    // 先添加用户消息到界面显示
    setMessages((prev) => [...prev, userMessage]);

    // 构建历史消息，包含当前消息的图片
    const historyMessages = [
      ...messages.map(m => ({
        role: m.role,
        content: m.content,
        images: m.images || [],
      })),
      // 添加当前用户消息到历史，包含图片
      {
        role: 'user' as const,
        content: userMessage.content,
        images: userMessage.images || [],
      }
    ];
    setPrompt('');
    setUploadedImages([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setIsGenerating(true);
    const startTime = Date.now();

    try {
      const result = await api.gemini.sendMessage(
        userMessage.content,
        currentConvId,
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
      if (isNewConversation) {
        const title = userMessage.content.slice(0, 20) + (userMessage.content.length > 20 ? '...' : '');
        try {
          await api.conversations.update(currentConvId, { title });
        } catch (err) {
          console.error('[Contest] Failed to update conversation title:', err);
        }
      }
      setRefreshTrigger(Date.now());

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
  }, [prompt, isGenerating, currentConversationId, messages, uploadedImages, selectedTrackId]);

  const handlePublishToCommunity = useCallback(
    (imageUrl: string, messagePrompt?: string) => {
      let userPrompt = messagePrompt || '';

      if (!userPrompt && messages.length > 0) {
        for (let i = messages.length - 1; i >= 0; i--) {
          const msg = messages[i];
          if (msg.role === 'assistant' && msg.images?.includes(imageUrl)) {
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

      const imageKey = storePendingImage(imageUrl, userPrompt || undefined);
      router.push(`/community/publish?imageKey=${imageKey}`);
    },
    [messages, router]
  );

  const handleDownloadImage = useCallback(async (imageUrl: string) => {
    setDownloadingImages(prev => new Set([...prev, imageUrl]));
    const success = await downloadImage(imageUrl);
    setDownloadingImages(prev => {
      const newSet = new Set(prev);
      newSet.delete(imageUrl);
      return newSet;
    });

    if (!success) {
      alert('图片下载失败，请稍后重试');
    }
  }, []);

  const handlePreviewImage = useCallback((imageUrl: string, index: number) => {
    setPreviewImage({ src: imageUrl, alt: `AI生成的图片 ${index + 1}` });
  }, []);

  // 处理完成图片编辑
  const handleCompleteEdit = useCallback((editedImageBase64: string) => {
    // 将编辑后的图片添加到上传图片列表，效果等同于手动上传
    setUploadedImages((prev) => {
      // 限制最多5张图片
      if (prev.length >= 5) {
        alert('最多只能上传 5 张图片，请先删除一些图片后再试');
        return prev;
      }
      return [...prev, editedImageBase64];
    });
    // 清空预览
    setPreviewImage(null);
  }, []);

  const handleImageUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    // 限制最多上传 5 张图片
    const remainingSlots = 5 - uploadedImages.length;
    if (remainingSlots <= 0) {
      alert('最多只能上传 5 张图片');
      return;
    }

    const filesToProcess = Math.min(files.length, remainingSlots);

    for (let i = 0; i < filesToProcess; i++) {
      const file = files[i];

      if (!file.type.startsWith('image/')) {
        alert(`"${file.name}" 不是图片文件，已跳过`);
        continue;
      }

      if (file.size > 10 * 1024 * 1024) {
        alert(`"${file.name}" 超过 10MB 限制，已跳过`);
        continue;
      }

      const reader = new FileReader();
      reader.onload = (event) => {
        const base64 = event.target?.result as string;
        setUploadedImages((prev) => [...prev, base64]);
      };
      reader.readAsDataURL(file);
    }

    // 清空 input 以便可以再次选择相同文件
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [uploadedImages.length]);

  const handleRemoveUploadedImage = useCallback((index: number) => {
    setUploadedImages((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const handleUploadClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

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

      <ImagePreview
        src={previewImage?.src || ''}
        alt={previewImage?.alt || ''}
        isOpen={!!previewImage}
        onClose={() => setPreviewImage(null)}
        onComplete={handleCompleteEdit}
      />

      <div className='flex flex-1 pt-[80px]'>
        <Sidebar
          onNewChat={handleNewChat}
          onSelectConversation={handleSelectConversation}
          currentConversationId={currentConversationId}
          refreshTrigger={refreshTrigger}
        />

        <main className='flex-1 flex flex-col ml-[280px] h-[calc(100vh-80px)] main-content bg-white'>
          {/* 响应式调整 */}
          <style jsx>{`
            @media (max-width: 768px) {
              .main-content {
                margin-left: 0 !important;
              }
              /* 直接选择 Sidebar 组件 */
              :global(> div > div:first-child) {
                display: none;
              }
              .message-images {
                grid-template-columns: 1fr !important;
              }
              .top-bar {
                padding: 0.75rem 1rem;
              }
              .top-bar-content {
                flex-direction: column;
                gap: 0.5rem;
                align-items: flex-start;
              }
              .input-container {
                padding: 0.75rem 1rem;
              }
            }
            @media (min-width: 769px) and (max-width: 1024px) {
              .main-content {
                margin-left: 240px !important;
              }
              .message-images {
                grid-template-columns: 1fr !important;
              }
            }
          `}</style>
          <div className='border-t border-[#e2e8f0] flex-1 overflow-y-auto p-6 scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-transparent min-h-0'>
            <div className='mx-auto flex max-w-3xl flex-col gap-6'>
              {messages.length === 0 && !isGenerating && (
                <div className='flex flex-col items-center justify-center py-16 text-center'>
                  <div className='h-16 w-16 rounded-2xl bg-gradient-to-br from-[#f59e0b] to-[#f97316] flex items-center justify-center mb-4'>
                    <Sparkles className='h-8 w-8 text-white' />
                  </div>
                  <h2 className='mb-2 text-xl font-semibold text-[#1e293b]'>Hilfs-表情包Agent</h2>
                  <p className='text-sm text-[#64748b] max-w-md'>
                    输入你的创意描述，AI 将为你生成独特的图片作品。支持图片编辑和修改。
                  </p>
                </div>
              )}

              {messages.map((message) => (
                <div key={message.id} className='flex flex-col gap-4'>
                  {message.role === 'user' ? (
                    <div className='flex justify-end'>
                      <div className='max-w-[80%] flex flex-col gap-2 items-end'>
                        {message.images && message.images.length > 0 && (
                          <div className='flex flex-wrap gap-2 justify-end'>
                            {message.images.map((img, idx) => (
                              <div
                                key={idx}
                                className='relative overflow-hidden rounded-xl bg-[#f1f5f9] cursor-zoom-in'
                                onClick={() => handlePreviewImage(img, idx)}
                              >
                                <img
                                  src={img}
                                  alt={`用户上传的图片 ${idx + 1}`}
                                  className='h-32 w-auto object-cover'
                                  loading='lazy'
                                />
                              </div>
                            ))}
                          </div>
                        )}
                        {message.content && (
                          <div className='rounded-2xl rounded-br-sm bg-[#1e293b] px-5 py-3 text-sm font-medium text-white shadow-sm'>
                            {message.content}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className='flex flex-col gap-3'>
                      <div className='flex items-center gap-3'>
                        <div className='flex h-9 w-9 items-center justify-center rounded-full overflow-hidden bg-gradient-to-br from-[#60a5fa] to-[#a78bfa]'>
                          <img
                            src="/images/avatar.png"
                            alt="Agent-表情包"
                            className='h-full w-full object-cover'
                          />
                        </div>
                        <div className='flex flex-col'>
                          <span className='text-sm font-medium text-[#1e293b]'>Agent-表情包</span>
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
                          <div className='grid grid-cols-2 gap-3 message-images'>
                            {message.images.map((img, idx) => (
                              <div
                                key={idx}
                                className='relative overflow-hidden rounded-3xl bg-[#f1f5f9] group cursor-pointer'
                                onClick={() => handlePreviewImage(img, idx)}
                              >
                                <div>
                                  <img
                                    src={img}
                                    alt={`AI生成的图片 ${idx + 1}`}
                                    className='h-auto w-full object-cover transition-transform duration-300 group-hover:scale-105 pointer-events-none'
                                    loading='lazy'
                                    crossOrigin='anonymous'
                                    onError={(e) => {
                                      (e.target as HTMLImageElement).src =
                                        'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="400" height="400"%3E%3Crect width="400" height="400" fill="%23f1f5f9"/%3E%3Ctext x="50%25" y="50%25" text-anchor="middle" dy=".3em" fill="%2394a3b8" font-size="16"%3E图片加载失败%3C/text%3E%3C/svg%3E';
                                    }}
                                  />
                                </div>

                                <div className='absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-3 flex gap-2'>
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
                    <div className='flex h-9 w-9 items-center justify-center rounded-full overflow-hidden bg-gradient-to-br from-[#60a5fa] to-[#a78bfa]'>
                      <img
                        src="/images/avatar.png"
                        alt="Agent-表情包"
                        className='h-full w-full object-cover'
                      />
                    </div>
                    <div className='flex flex-col'>
                      <span className='text-sm font-medium text-[#1e293b]'>Agent-表情包</span>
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

          <div className='border-t border-[#e2e8f0] bg-white p-4 input-container shrink-0'>
            <div className='w-full'>
              {uploadedImages.length > 0 && (
                <div className='flex gap-2 mb-3 flex-wrap max-h-[100px] overflow-y-auto scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-transparent'>
                  {uploadedImages.map((img, index) => (
                    <div key={index} className='relative group shrink-0'>
                      <div
                        className='cursor-pointer'
                        onClick={() => handlePreviewImage(img, index)}
                      >
                        <img
                          src={img}
                          alt={`Uploaded preview ${index + 1}`}
                          className='h-16 w-16 object-cover rounded-lg border border-[#e2e8f0] hover:opacity-80 transition-opacity'
                        />
                      </div>
                      <button
                        onClick={() => handleRemoveUploadedImage(index)}
                        className='absolute -top-2 -right-2 h-5 w-5 bg-red-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity'
                      >
                        <X className='h-3 w-3' />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className='relative flex items-center gap-2'>
                <div className='flex items-center gap-1'>
                  <input
                    type='file'
                    ref={fileInputRef}
                    onChange={handleImageUpload}
                    accept='image/*'
                    className='hidden'
                  />
                  <button
                    onClick={handleUploadClick}
                    className='p-2 rounded-lg hover:bg-[#f1f5f9] transition-colors'
                    title='上传图片'
                  >
                    <ImageIcon className='h-4 w-4 text-[#64748b]' />
                  </button>
                </div>
                <div className='flex-1'>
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
                      disabled={(!prompt.trim() && uploadedImages.length === 0) || isGenerating}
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
          </div>
        </main>
      </div>

      <Dialog open={showTokenDialog} onOpenChange={(open) => setShowTokenDialog(open)}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle className='flex items-center gap-2 text-[#1e293b]'>
              <AlertCircle className='h-5 w-5 text-amber-500' />
              需要配置 API Token
            </DialogTitle>
            <DialogDescription className='text-[#64748b]'>
              您需要先在个人主页中配置中转站 API Token 才能使用 AI 功能。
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