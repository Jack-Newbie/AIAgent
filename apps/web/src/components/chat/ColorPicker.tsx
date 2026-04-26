'use client';

import { cn } from '@/lib/utils';

interface ColorPickerProps {
  selectedColor: string;
  onColorSelect: (color: string) => void;
}

const COLORS = [
  { id: 'red', bg: 'bg-red-500', ring: 'ring-red-500' },
  { id: 'yellow', bg: 'bg-yellow-400', ring: 'ring-yellow-400' },
  { id: 'green', bg: 'bg-green-500', ring: 'ring-green-500' },
  { id: 'blue', bg: 'bg-blue-500', ring: 'ring-blue-500' },
  { id: 'white', bg: 'bg-white', ring: 'ring-gray-400', border: 'border-gray-200' },
];

export function ColorPicker({ selectedColor, onColorSelect }: ColorPickerProps) {
  return (
    <div className="flex items-center gap-3 bg-white rounded-full px-4 py-2.5 shadow-lg border border-gray-100">
      {COLORS.map((color) => (
        <button
          key={color.id}
          onClick={() => onColorSelect(color.id)}
          className={cn(
            'w-7 h-7 rounded-full transition-all duration-200 border-2',
            color.bg,
            color.border || 'border-transparent',
            selectedColor === color.id
              ? cn('scale-110 ring-2 ring-offset-2', color.ring)
              : 'hover:scale-105 opacity-80 hover:opacity-100'
          )}
          aria-label={`选择${color.id}色`}
        />
      ))}
    </div>
  );
}
