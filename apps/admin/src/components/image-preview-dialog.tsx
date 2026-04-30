'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import {
    Dialog,
    DialogContent,
    DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { X, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';

interface ImagePreviewDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    imageUrl: string;
    alt?: string;
}

export function ImagePreviewDialog({
    open,
    onOpenChange,
    imageUrl,
    alt = '图片预览',
}: ImagePreviewDialogProps) {
    const [scale, setScale] = useState(1);
    const [position, setPosition] = useState({ x: 0, y: 0 });
    const [isDragging, setIsDragging] = useState(false);
    const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
    const imageRef = useRef<HTMLImageElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    // 重置状态
    const resetState = useCallback(() => {
        setScale(1);
        setPosition({ x: 0, y: 0 });
    }, []);

    // 关闭时重置
    useEffect(() => {
        if (!open) {
            resetState();
        }
    }, [open, resetState]);

    // 缩放控制
    const handleZoomIn = useCallback(() => {
        setScale(prev => Math.min(prev + 0.25, 5));
    }, []);

    const handleZoomOut = useCallback(() => {
        setScale(prev => Math.max(prev - 0.25, 0.25));
    }, []);

    const handleReset = useCallback(() => {
        resetState();
    }, [resetState]);

    // 滚轮缩放
    const handleWheel = useCallback((e: React.WheelEvent) => {
        e.preventDefault();
        const delta = e.deltaY > 0 ? -0.1 : 0.1;
        setScale(prev => {
            const newScale = prev + delta;
            return Math.max(0.25, Math.min(newScale, 5));
        });
    }, []);

    // 拖拽开始
    const handleMouseDown = useCallback((e: React.MouseEvent) => {
        if (scale > 1) {
            setIsDragging(true);
            setDragStart({
                x: e.clientX - position.x,
                y: e.clientY - position.y,
            });
        }
    }, [scale, position]);

    // 拖拽移动
    const handleMouseMove = useCallback((e: React.MouseEvent) => {
        if (isDragging && scale > 1) {
            setPosition({
                x: e.clientX - dragStart.x,
                y: e.clientY - dragStart.y,
            });
        }
    }, [isDragging, dragStart, scale]);

    // 拖拽结束
    const handleMouseUp = useCallback(() => {
        setIsDragging(false);
    }, []);

    // 全局鼠标事件
    useEffect(() => {
        if (isDragging) {
            const handleGlobalMouseUp = () => setIsDragging(false);
            window.addEventListener('mouseup', handleGlobalMouseUp);
            return () => window.removeEventListener('mouseup', handleGlobalMouseUp);
        }
    }, [isDragging]);

    // 键盘快捷键
    useEffect(() => {
        if (!open) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            switch (e.key) {
                case 'Escape':
                    onOpenChange(false);
                    break;
                case '+':
                case '=':
                    handleZoomIn();
                    break;
                case '-':
                    handleZoomOut();
                    break;
                case '0':
                    handleReset();
                    break;
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [open, onOpenChange, handleZoomIn, handleZoomOut, handleReset]);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                className="max-w-[95vw] max-h-[95vh] p-0 overflow-hidden bg-black/90 border-none"
                onPointerDownOutside={() => onOpenChange(false)}
            >
                <DialogTitle className="sr-only">{alt}</DialogTitle>
                
                {/* 关闭按钮 */}
                <Button
                    variant="ghost"
                    size="icon"
                    className="absolute top-4 right-4 z-50 text-white hover:bg-white/20 rounded-full"
                    onClick={() => onOpenChange(false)}
                >
                    <X className="h-6 w-6" />
                </Button>

                {/* 图片容器 */}
                <div
                    ref={containerRef}
                    className="relative w-[90vw] h-[85vh] flex items-center justify-center overflow-hidden cursor-grab active:cursor-grabbing"
                    onWheel={handleWheel}
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={handleMouseUp}
                >
                    <img
                        ref={imageRef}
                        src={imageUrl}
                        alt={alt}
                        className="max-w-full max-h-full object-contain transition-transform duration-100 select-none"
                        style={{
                            transform: `translate(${position.x}px, ${position.y}px) scale(${scale})`,
                            cursor: scale > 1 ? (isDragging ? 'grabbing' : 'grab') : 'default',
                        }}
                        draggable={false}
                    />
                </div>

                {/* 底部控制栏 */}
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 px-4 py-2 bg-black/60 backdrop-blur-sm rounded-full">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="text-white hover:bg-white/20"
                        onClick={handleZoomOut}
                        disabled={scale <= 0.25}
                    >
                        <ZoomOut className="h-5 w-5" />
                    </Button>
                    
                    <span className="text-white text-sm min-w-[60px] text-center">
                        {Math.round(scale * 100)}%
                    </span>
                    
                    <Button
                        variant="ghost"
                        size="icon"
                        className="text-white hover:bg-white/20"
                        onClick={handleZoomIn}
                        disabled={scale >= 5}
                    >
                        <ZoomIn className="h-5 w-5" />
                    </Button>
                    
                    <div className="w-px h-6 bg-white/30 mx-1" />
                    
                    <Button
                        variant="ghost"
                        size="icon"
                        className="text-white hover:bg-white/20"
                        onClick={handleReset}
                        title="重置"
                    >
                        <RotateCcw className="h-5 w-5" />
                    </Button>
                </div>

                {/* 提示文字 */}
                <div className="absolute top-4 left-4 text-white/60 text-xs">
                    滚轮缩放 · 拖拽移动 · ESC关闭
                </div>
            </DialogContent>
        </Dialog>
    );
}
