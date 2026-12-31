import { useSeason } from "@/hooks/use-season";
import { currentSeason } from "@/lib/season.js";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface YearTabsProps {
  selectedYear: number;
  onYearChange: (year: number) => void;
}

const CURRENT_YEAR = currentSeason();
const YEARS = Array.from({ length: CURRENT_YEAR - 2026 + 11 }, (_, i) => 2026 + i);

export function YearTabs({ selectedYear, onYearChange }: YearTabsProps) {
  const { label, data } = useSeason();
  const getTooltipContent = (year: number, isDisabled: boolean, isActive: boolean) => {
    if (isDisabled) {
      return `Creating boards will become available on December 26th, ${year - 1}`;
    }
    if (isActive && data) {
      return label(year);
    }
    return null;
  };

  return (
    <TooltipProvider>
      <div className="flex flex-wrap gap-2 justify-center">
        {YEARS.map((year) => {
          const isDisabled = year > CURRENT_YEAR;
          const isActive = year === selectedYear;
          const tooltipContent = getTooltipContent(year, isDisabled, isActive);
          
          const button = (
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

          if (tooltipContent) {
            return (
              <Tooltip key={year}>
                <TooltipTrigger asChild>
                  {button}
                </TooltipTrigger>
                <TooltipContent>
                  <p>{tooltipContent}</p>
                </TooltipContent>
              </Tooltip>
            );
          }

          return button;
        })}
      </div>
    </TooltipProvider>
  );
}
