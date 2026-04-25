import { SERVICE_BLOCKS, STRUCTURAL_BLOCKS, type BlockType } from "./blockTypes";

interface Props {
  onAdd?: (key: string) => void;
}

export function BlockPalette({ onAdd }: Props) {
  const onDragStart = (e: React.DragEvent<HTMLButtonElement>, b: BlockType) => {
    e.dataTransfer.setData("application/qs-block", b.key);
    e.dataTransfer.effectAllowed = "move";
  };

  const renderItem = (b: BlockType) => (
    <button
      key={b.key}
      type="button"
      draggable
      onDragStart={(e) => onDragStart(e, b)}
      onClick={() => onAdd?.(b.key)}
      className="group w-full text-left flex items-center gap-2.5 px-2.5 py-2 rounded-lg cursor-grab active:cursor-grabbing bg-secondary/40 hover:bg-secondary border border-transparent hover:border-border transition-colors"
      title={b.description}
    >
      <div
        className="h-7 w-7 rounded-md flex items-center justify-center shrink-0"
        style={{ background: `linear-gradient(135deg, hsl(var(--mercury-700)), hsl(var(--mercury-500)))` }}
      >
        <b.icon className="h-3.5 w-3.5 text-primary-foreground" />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium truncate">{b.label}</p>
        <p className="text-[10px] text-muted-foreground truncate">{b.description}</p>
      </div>
    </button>
  );

  return (
    <aside className="glass mercury-border rounded-xl p-3 w-56 h-fit space-y-3 max-h-[calc(100vh-7rem)] overflow-y-auto">
      <div>
        <div className="px-1 pb-1.5">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Service Blocks</p>
        </div>
        <div className="space-y-1.5">{SERVICE_BLOCKS.map(renderItem)}</div>
      </div>

      <div className="border-t border-border/40 pt-3">
        <div className="px-1 pb-1.5">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Logic</p>
        </div>
        <div className="space-y-1.5">{STRUCTURAL_BLOCKS.map(renderItem)}</div>
      </div>
    </aside>
  );
}
