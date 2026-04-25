import { useState } from "react";
import { Search, Mic, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface Props {
  value: string;
  onChange: (v: string) => void;
}

export function IntentSearch({ value, onChange }: Props) {
  const [focused, setFocused] = useState(false);

  return (
    <div
      className={cn(
        "relative glass mercury-border rounded-2xl transition-all duration-300",
        focused && "shadow-mercury",
      )}
    >
      <Search className="absolute left-5 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder='Describe what you need — "Parse 500 PDFs into JSON"'
        className="h-14 pl-14 pr-24 bg-transparent border-0 text-base placeholder:text-muted-foreground/70 focus-visible:ring-0 focus-visible:ring-offset-0"
      />
      <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
        {value && (
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onChange("")}>
            <X className="h-4 w-4" />
          </Button>
        )}
        <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl" title="Voice (coming soon)">
          <Mic className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
