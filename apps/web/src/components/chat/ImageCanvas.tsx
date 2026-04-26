'use client';

import { useRef, useEffect, useState, useCallback, forwardRef, useImperativeHandle } from 'react';
import { cn } from '@/lib/utils';
import type { EditTool } from './EditToolbar';
import { Check, X, Loader2 } from 'lucide-react';

interface Point {
  x: number;
  y: number;
}

interface DrawPath {
  id: string;
  points: Point[];
  color: string;
}

interface TextBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  color: string;
  isEditing: boolean;
  isSelected: boolean;
}

interface ImageCanvasProps {
  imageUrl: string;
  activeTool: EditTool | null;
  selectedColor: string;
  onDrawPathsChange?: (paths: DrawPath[]) => void;
  onTextBoxesChange?: (textBoxes: TextBox[]) => void;
  className?: string;
}

export interface ImageCanvasRef {
  exportImage: () => string | null;
}

const COLOR_MAP: Record<string, string> = {
  red: '#ef4444',
  yellow: '#facc15',
  green: '#22c55e',
  blue: '#3b82f6',
  white: '#ffffff',
};

const getColor = (color: string): string => {
  return COLOR_MAP[color] || color;
};

const FIXED_FONT_SIZE = 16;

export const ImageCanvas = forwardRef<ImageCanvasRef, ImageCanvasProps>(function ImageCanvas({
  imageUrl,
  activeTool,
  selectedColor,
  onDrawPathsChange,
  onTextBoxesChange,
  className,
}, ref) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentPath, setCurrentPath] = useState<Point[]>([]);
  const [paths, setPaths] = useState<DrawPath[]>([]);
  const [showGrid, setShowGrid] = useState(false);
  const [textBoxes, setTextBoxes] = useState<TextBox[]>([]);
  const [draggingTextBox, setDraggingTextBox] = useState<string | null>(null);
  const [resizingTextBox, setResizingTextBox] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState<Point>({ x: 0, y: 0 });
  const [resizeStart, setResizeStart] = useState<Point>({ x: 0, y: 0 });
  const [resizeInitialSize, setResizeInitialSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);

  // 导出图片功能
  useImperativeHandle(ref, () => ({
    exportImage: () => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      try {
        return canvas.toDataURL('image/png');
      } catch (e) {
        console.error('[ImageCanvas] Failed to export image:', e);
        return null;
      }
    },
  }));

  // 加载图片
  useEffect(() => {
    setImageLoaded(false);
    setImageError(false);

    const img = new Image();

    img.onload = () => {
      imageRef.current = img;
      setImageLoaded(true);
      // 使用 setTimeout 确保 DOM 已更新后再调整画布
      setTimeout(() => resizeCanvas(), 0);
    };

    img.onerror = () => {
      console.error('[ImageCanvas] Failed to load image:', imageUrl);
      setImageError(true);
      setImageLoaded(false);
    };

    // 对于 base64 图片不需要 crossOrigin
    if (imageUrl.startsWith('http')) {
      img.crossOrigin = 'anonymous';
    }

    img.src = imageUrl;

    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [imageUrl]);

  // 调整画布大小
  const resizeCanvas = useCallback(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    const img = imageRef.current;

    if (!container || !canvas || !img) return;

    const containerRect = container.getBoundingClientRect();

    // 如果容器没有尺寸，使用窗口尺寸作为后备
    const containerWidth = containerRect.width || window.innerWidth;
    const containerHeight = containerRect.height || window.innerHeight;

    const scale = Math.min(
      (containerWidth - 32) / img.naturalWidth,
      (containerHeight - 32) / img.naturalHeight,
      1
    );

    const width = Math.max(1, img.naturalWidth * scale);
    const height = Math.max(1, img.naturalHeight * scale);

    canvas.width = width;
    canvas.height = height;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const offsetX = Math.max(0, (containerWidth - width) / 2);
    const offsetY = Math.max(0, (containerHeight - height) / 2);
    canvas.style.left = `${offsetX}px`;
    canvas.style.top = `${offsetY}px`;

    redrawCanvas(width, height);
  }, []);

  // 重绘画布
  const redrawCanvas = useCallback((width?: number, height?: number) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const img = imageRef.current;

    if (!canvas || !ctx || !img) return;

    const w = width || canvas.width;
    const h = height || canvas.height;

    if (w === 0 || h === 0) return;

    // 清空画布
    ctx.clearRect(0, 0, w, h);

    // 绘制图片
    ctx.drawImage(img, 0, 0, w, h);

    // 绘制网格
    if (showGrid) {
      drawGrid(ctx, w, h);
    }

    // 绘制所有路径
    paths.forEach((path) => {
      drawPath(ctx, path);
    });

    // 绘制当前路径
    if (currentPath.length > 0) {
      drawPath(ctx, {
        id: 'current',
        points: currentPath,
        color: selectedColor,
      });
    }
  }, [paths, currentPath, showGrid, selectedColor]);

  // 绘制网格
  const drawGrid = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = 1;
    const gridSize = 50;

    for (let x = 0; x <= width; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }

    for (let y = 0; y <= height; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  };

  // 绘制路径
  const drawPath = (ctx: CanvasRenderingContext2D, path: DrawPath) => {
    if (path.points.length < 2) return;

    ctx.strokeStyle = COLOR_MAP[path.color] || path.color;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = 'source-over';

    ctx.beginPath();
    ctx.moveTo(path.points[0].x, path.points[0].y);
    path.points.forEach((point) => ctx.lineTo(point.x, point.y));
    ctx.stroke();
  };

  // 获取鼠标/触摸位置（相对于画布）
  const getCanvasPoint = (e: React.MouseEvent | React.TouchEvent): Point => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };

    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  };

  // 获取相对于容器的位置
  const getContainerPoint = (e: React.MouseEvent | React.TouchEvent): Point => {
    const container = containerRef.current;
    if (!container) return { x: 0, y: 0 };

    const rect = container.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  };

  // 处理画布鼠标按下
  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    if (!activeTool) return;
    if (activeTool === 'text') return; // 文字框在容器层处理

    e.preventDefault();
    const point = getCanvasPoint(e);

    if (activeTool === 'draw') {
      setIsDrawing(true);
      setCurrentPath([point]);
    }
  };

  // 处理画布鼠标移动
  const handleCanvasMouseMove = (e: React.MouseEvent) => {
    if (!isDrawing || activeTool !== 'draw') return;

    e.preventDefault();
    const point = getCanvasPoint(e);
    setCurrentPath((prev) => [...prev, point]);
  };

  // 处理画布鼠标松开
  const handleCanvasMouseUp = () => {
    if (!isDrawing) return;

    setIsDrawing(false);
    if (currentPath.length > 0) {
      const newPath: DrawPath = {
        id: `path_${Date.now()}`,
        points: currentPath,
        color: selectedColor,
      };
      const newPaths = [...paths, newPath];
      setPaths(newPaths);
      onDrawPathsChange?.(newPaths);
    }
    setCurrentPath([]);
  };

  // 处理容器点击（用于文字框创建）
  const handleContainerClick = (e: React.MouseEvent) => {
    if (activeTool !== 'text') return;

    // 如果点击的是文字框或其子元素，不创建新文字框
    const target = e.target as HTMLElement;
    if (target.closest('[data-text-box]')) return;

    const point = getContainerPoint(e);

    // 创建新文字框
    const newTextBox: TextBox = {
      id: `text_${Date.now()}`,
      x: point.x - 60,
      y: point.y - 15,
      width: 120,
      height: 30,
      text: '',
      color: selectedColor,
      isEditing: true,
      isSelected: false,
    };

    // 取消其他文字框的编辑状态
    const updatedBoxes = textBoxes.map(box => ({
      ...box,
      isEditing: false,
      isSelected: false,
    }));

    const newBoxes = [...updatedBoxes, newTextBox];
    setTextBoxes(newBoxes);
    onTextBoxesChange?.(newBoxes);
  };

  // 处理文字框输入
  const handleTextBoxChange = (id: string, value: string) => {
    const newBoxes = textBoxes.map(box =>
      box.id === id ? { ...box, text: value } : box
    );
    setTextBoxes(newBoxes);
    onTextBoxesChange?.(newBoxes);
  };

  // 保存文字框
  const handleTextBoxSave = (id: string) => {
    const newBoxes = textBoxes.map(box =>
      box.id === id ? { ...box, isEditing: false, isSelected: false } : box
    );
    setTextBoxes(newBoxes);
    onTextBoxesChange?.(newBoxes);
  };

  // 删除文字框
  const handleTextBoxDelete = (id: string) => {
    const newBoxes = textBoxes.filter(box => box.id !== id);
    setTextBoxes(newBoxes);
    onTextBoxesChange?.(newBoxes);
  };

  // 选中文字框
  const handleTextBoxSelect = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const newBoxes = textBoxes.map(box => ({
      ...box,
      isSelected: box.id === id,
      isEditing: box.id === id ? box.isEditing : false,
    }));
    setTextBoxes(newBoxes);
    onTextBoxesChange?.(newBoxes);
  };

  // 开始拖动文字框
  const handleTextBoxMouseDown = (id: string, e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('[data-text-box-action]')) return;

    e.stopPropagation();
    const box = textBoxes.find(b => b.id === id);
    if (!box) return;

    const point = getContainerPoint(e);
    setDraggingTextBox(id);
    setDragOffset({
      x: point.x - box.x,
      y: point.y - box.y,
    });

    // 选中当前文字框
    const newBoxes = textBoxes.map(b => ({
      ...b,
      isSelected: b.id === id,
      isEditing: false,
    }));
    setTextBoxes(newBoxes);
    onTextBoxesChange?.(newBoxes);
  };

  // 处理拖动
  useEffect(() => {
    if (!draggingTextBox) return;

    const handleMouseMove = (e: MouseEvent) => {
      const container = containerRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left - dragOffset.x;
      const y = e.clientY - rect.top - dragOffset.y;

      setTextBoxes(prev => prev.map(box =>
        box.id === draggingTextBox
          ? { ...box, x: Math.max(0, x), y: Math.max(0, y) }
          : box
      ));
    };

    const handleMouseUp = () => {
      setDraggingTextBox(null);
      onTextBoxesChange?.(textBoxes);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [draggingTextBox, dragOffset, textBoxes, onTextBoxesChange]);

  // 开始调整大小
  const handleResizeMouseDown = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const box = textBoxes.find(b => b.id === id);
    if (!box) return;

    const point = getContainerPoint(e);
    setResizingTextBox(id);
    setResizeStart(point);
    setResizeInitialSize({ width: box.width, height: box.height });
  };

  // 处理调整大小
  useEffect(() => {
    if (!resizingTextBox) return;

    const handleMouseMove = (e: MouseEvent) => {
      const container = containerRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      const currentPoint = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };

      const deltaX = currentPoint.x - resizeStart.x;
      const deltaY = currentPoint.y - resizeStart.y;

      setTextBoxes(prev => prev.map(box =>
        box.id === resizingTextBox
          ? {
              ...box,
              width: Math.max(60, resizeInitialSize.width + deltaX),
              height: Math.max(20, resizeInitialSize.height + deltaY),
            }
          : box
      ));
    };

    const handleMouseUp = () => {
      setResizingTextBox(null);
      onTextBoxesChange?.(textBoxes);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [resizingTextBox, resizeStart, resizeInitialSize, textBoxes, onTextBoxesChange]);

  // 监听网格工具
  useEffect(() => {
    setShowGrid(activeTool === 'grid');
  }, [activeTool]);

  // 监听重绘
  useEffect(() => {
    redrawCanvas();
  }, [redrawCanvas]);

  // 窗口大小变化时重新调整
  useEffect(() => {
    const handleResize = () => {
      if (imageLoaded) {
        resizeCanvas();
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [resizeCanvas, imageLoaded]);

  // 如果没有图片加载，显示占位符
  if (!imageLoaded && !imageError) {
    return (
      <div
        ref={containerRef}
        className={cn(
          'relative w-full h-full overflow-hidden flex items-center justify-center bg-gray-100',
          className
        )}
      >
        <div className="flex flex-col items-center gap-3 text-gray-400">
          <Loader2 className="w-8 h-8 animate-spin" />
          <span className="text-sm">加载图片中...</span>
        </div>
      </div>
    );
  }

  if (imageError) {
    return (
      <div
        ref={containerRef}
        className={cn(
          'relative w-full h-full overflow-hidden flex items-center justify-center bg-gray-100',
          className
        )}
      >
        <div className="flex flex-col items-center gap-3 text-gray-400">
          <X className="w-8 h-8" />
          <span className="text-sm">图片加载失败</span>
          <img
            src={imageUrl}
            alt="fallback"
            className="max-w-[200px] max-h-[200px] object-contain opacity-50"
            onLoad={() => {
              setImageError(false);
              setImageLoaded(true);
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={cn(
        'relative w-full h-full overflow-hidden',
        className
      )}
      onClick={handleContainerClick}
    >
      <canvas
        ref={canvasRef}
        onMouseDown={handleCanvasMouseDown}
        onMouseMove={handleCanvasMouseMove}
        onMouseUp={handleCanvasMouseUp}
        onMouseLeave={handleCanvasMouseUp}
        className={cn(
          'absolute cursor-crosshair touch-none',
          !activeTool && 'cursor-default',
          activeTool === 'grid' && 'cursor-default',
          activeTool === 'text' && 'cursor-text'
        )}
      />

      {/* 文字框 */}
      {textBoxes.map((box) => (
        <div
          key={box.id}
          data-text-box
          className={cn(
            'absolute z-10',
            box.isSelected && 'outline outline-2 outline-blue-500'
          )}
          style={{
            left: box.x,
            top: box.y,
            minWidth: box.width,
            minHeight: box.height,
          }}
          onMouseDown={(e) => handleTextBoxMouseDown(box.id, e)}
          onClick={(e) => handleTextBoxSelect(box.id, e)}
        >
          {box.isEditing ? (
            <div className="relative flex items-start gap-1">
              <textarea
                value={box.text}
                onChange={(e) => handleTextBoxChange(box.id, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleTextBoxSave(box.id);
                  }
                }}
                autoFocus
                placeholder="输入文字"
                className="px-2 py-1 bg-white border-2 border-blue-500 rounded outline-none resize-none"
                style={{
                  color: getColor(box.color),
                  fontSize: `${FIXED_FONT_SIZE}px`,
                  lineHeight: '1.4',
                  width: Math.max(120, box.width),
                  minHeight: '36px',
                }}
                onClick={(e) => e.stopPropagation()}
              />
              <div className="flex flex-col gap-1 ml-1">
                <button
                  data-text-box-action
                  onClick={(e) => {
                    e.stopPropagation();
                    handleTextBoxSave(box.id);
                  }}
                  className="w-6 h-6 rounded bg-black/80 text-white flex items-center justify-center hover:bg-black"
                >
                  <Check className="w-3 h-3" />
                </button>
                <button
                  data-text-box-action
                  onClick={(e) => {
                    e.stopPropagation();
                    handleTextBoxDelete(box.id);
                  }}
                  className="w-6 h-6 rounded bg-black/80 text-white flex items-center justify-center hover:bg-black"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          ) : (
            <div
              className={cn(
                'px-2 py-1 cursor-move select-none rounded',
                box.isSelected ? 'bg-white/90' : 'hover:bg-white/50'
              )}
              style={{
                color: getColor(box.color),
                fontSize: `${FIXED_FONT_SIZE}px`,
                lineHeight: '1.4',
                wordBreak: 'break-word',
                minWidth: box.width,
                minHeight: box.height,
              }}
            >
              {box.text || '双击编辑'}
            </div>
          )}

          {box.isSelected && !box.isEditing && (
            <div
              data-text-box-action
              className="absolute -bottom-1.5 -right-1.5 w-3 h-3 bg-blue-500 rounded-full cursor-nwse-resize hover:scale-125 transition-transform"
              onMouseDown={(e) => handleResizeMouseDown(box.id, e)}
            />
          )}
        </div>
      ))}
    </div>
  );
});

export type { DrawPath, TextBox };
