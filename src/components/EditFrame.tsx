import { useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, EyeOff, GripVertical, Maximize2 } from 'lucide-react';
import type { WidgetSize } from '../lib/dashboardLayout';

const SIZE_LABEL: Record<WidgetSize, string> = { full: '1/1', half: '1/2', third: '1/3' };

/** Drag source/target state shared by a list of frames. */
export function useDragMove(onMove: (from: string, to: string) => void) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const bind = (id: string) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      setDragId(id);
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', id);
    },
    onDragOver: (e: React.DragEvent) => {
      if (!dragId) return;
      e.preventDefault();
      if (overId !== id) setOverId(id);
    },
    onDragLeave: () => overId === id && setOverId(null),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      if (dragId && dragId !== id) onMove(dragId, id);
      setDragId(null);
      setOverId(null);
    },
    onDragEnd: () => {
      setDragId(null);
      setOverId(null);
    }
  });
  return { bind, dragId, overId };
}

/** Wraps a dashboard element in edit mode: drag handle, move, size, hide. */
export function EditFrame({
  editing,
  label,
  children,
  className = '',
  size,
  onSize,
  onHide,
  onUp,
  onDown,
  drag,
  isDragging,
  isOver
}: {
  editing: boolean;
  label?: string;
  children: ReactNode;
  className?: string;
  size?: WidgetSize;
  onSize?: () => void;
  onHide: () => void;
  onUp: () => void;
  onDown: () => void;
  drag: ReturnType<ReturnType<typeof useDragMove>['bind']>;
  isDragging: boolean;
  isOver: boolean;
}) {
  if (!editing) return <div className={className}>{children}</div>;
  const btn = 'rounded p-1 text-muted hover:bg-panel2 hover:text-fg';
  return (
    <div
      {...drag}
      className={`group relative rounded-md outline-dashed outline-1 outline-offset-2 transition ${isOver ? 'outline-fg' : 'outline-line'} ${isDragging ? 'opacity-40' : ''} ${className}`}
    >
      <div className="absolute -top-3 left-2 right-2 z-10 flex items-center justify-between gap-2">
        <span title={label} className="flex min-w-0 cursor-grab items-center gap-1 whitespace-nowrap rounded border border-line bg-bg px-1.5 py-0.5 font-mono text-[10.5px] uppercase tracking-wider text-muted active:cursor-grabbing">
          <GripVertical size={12} className="shrink-0" />{label && <span className="truncate">{label}</span>}
        </span>
        <span className="flex shrink-0 items-center gap-0.5 rounded border border-line bg-bg px-0.5">
          <button className={btn} title="nach vorne" onClick={onUp}><ArrowUp size={13} /></button>
          <button className={btn} title="nach hinten" onClick={onDown}><ArrowDown size={13} /></button>
          {size && onSize && (
            <button className={`${btn} flex items-center gap-1 font-mono text-[10.5px]`} title="Breite ändern" onClick={onSize}>
              <Maximize2 size={12} /> {SIZE_LABEL[size]}
            </button>
          )}
          <button className={`${btn} hover:!text-neg`} title="ausblenden" onClick={onHide}><EyeOff size={13} /></button>
        </span>
      </div>
      <div className="pointer-events-none select-none">{children}</div>
    </div>
  );
}
