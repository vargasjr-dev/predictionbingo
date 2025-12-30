import { cn } from "@/lib/utils";

interface YearTabsProps {
  selectedYear: number;
  onYearChange: (year: number) => void;
}

const CURRENT_YEAR = 2026;
const YEARS = Array.from({ length: 11 }, (_, i) => CURRENT_YEAR + i);

export function YearTabs({ selectedYear, onYearChange }: YearTabsProps) {
  return (
    <div className="flex flex-wrap gap-2 justify-center">
      {YEARS.map((year) => {
        const isDisabled = year > CURRENT_YEAR;
        const isActive = year === selectedYear;
        
        return (
          <button
            key={year}
            onClick={() => !isDisabled && onYearChange(year)}
            disabled={isDisabled}
            className={cn(
              "px-4 py-2 rounded-lg font-medium text-sm transition-all duration-300",
              isActive && "bg-primary text-primary-foreground glow-primary",
              !isActive && !isDisabled && "bg-secondary text-secondary-foreground hover:bg-secondary/80",
              isDisabled && "bg-muted/50 text-muted-foreground/50 cursor-not-allowed"
            )}
          >
            {year}
          </button>
        );
      })}
    </div>
  );
}
