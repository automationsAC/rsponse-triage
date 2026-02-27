import * as React from "react";
import { format } from "date-fns";
import { CalendarIcon, X } from "lucide-react";
import { DateRange } from "react-day-picker";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface DateRangePickerProps {
  dateFrom: Date | undefined;
  dateTo: Date | undefined;
  onRangeChange: (from: Date | undefined, to: Date | undefined) => void;
  placeholder?: string;
  className?: string;
  formatString?: string;
}

export function DateRangePicker({
  dateFrom,
  dateTo,
  onRangeChange,
  placeholder = "Select date range",
  className,
  formatString = "dd.MM.yyyy",
}: DateRangePickerProps) {
  const [open, setOpen] = React.useState(false);

  // Convert props to DateRange format for react-day-picker
  const selectedRange: DateRange | undefined = dateFrom
    ? { from: dateFrom, to: dateTo }
    : undefined;

  const handleRangeSelect = (range: DateRange | undefined) => {
    if (!range) {
      onRangeChange(undefined, undefined);
      return;
    }

    if (range.from && range.to) {
      // Both dates selected - react-day-picker already sorts them chronologically
      onRangeChange(range.from, range.to);
      setOpen(false);
    } else if (range.from) {
      // First date selected, waiting for second
      onRangeChange(range.from, undefined);
    }
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onRangeChange(undefined, undefined);
  };

  const hasSelection = dateFrom || dateTo;

  // Format display text
  const getDisplayText = () => {
    if (!dateFrom) {
      return <span className="text-muted-foreground">{placeholder}</span>;
    }
    if (dateFrom && !dateTo) {
      return <span>{format(dateFrom, formatString)} →</span>;
    }
    return (
      <span>
        {format(dateFrom, formatString)} → {format(dateTo!, formatString)}
      </span>
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={cn(
            "w-full justify-start text-left font-normal",
            !dateFrom && "text-muted-foreground",
            className
          )}
        >
          <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />
          <span className="flex-1 truncate">{getDisplayText()}</span>
          {hasSelection && (
            <X
              className="ml-2 h-4 w-4 shrink-0 opacity-50 hover:opacity-100"
              onClick={handleClear}
            />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="range"
          selected={selectedRange}
          onSelect={handleRangeSelect}
          numberOfMonths={2}
          initialFocus
          className="pointer-events-auto"
        />
      </PopoverContent>
    </Popover>
  );
}
