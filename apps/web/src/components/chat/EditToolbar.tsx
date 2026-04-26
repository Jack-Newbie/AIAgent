'use client';

import { cn } from '@/lib/utils';
import { LayoutGrid, Pencil, Type } from 'lucide-react';

export type EditTool = 'grid' | 'draw' | 'text';

interface EditToolbarProps {
  activeTool: EditTool | null;
  onToolChange: (tool: EditTool | null) => void;
}

const TOOLS = [
  { id: 'grid' as EditTool, icon: LayoutGrid, label: '辅助线' },
  { id: 'draw' as EditTool, icon: Pencil, label: '画笔' },
  { id: 'text' as EditTool, icon: Type, label: '文字框' },
];

export function EditToolbar({ activeTool, onToolChange }: EditToolbarProps) {
  return (
    <div className="flex items-center gap-1 bg-white rounded-full px-2 py-1.5 shadow-lg border border-gray-100">
      {TOOLS.map((tool) => {
        const Icon = tool.icon;
        const isActive = activeTool === tool.id;

        return (
          <button
            key={tool.id}
            onClick={() => onToolChange(isActive ? null : tool.id)}
            className={cn(
              'flex items-center justify-center w-10 h-10 rounded-full transition-all duration-200',
              isActive
                ? 'bg-gray-900 text-white shadow-md'
                : 'text-gray-500 hover:bg-gray-100 hover:text-gray-900'
            )}
            title={tool.label}
            aria-label={tool.label}
          >
            <Icon className="w-4 h-4" />
          </button>
        );
      })}
    </div>
  );
}
