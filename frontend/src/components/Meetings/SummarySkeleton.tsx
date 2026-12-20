import { Skeleton } from "@/components/ui/skeleton"
import { SectionLabel } from "./SummaryResult"

export function SummarySkeleton() {
  return (
    <div className="rounded-xl border bg-card shadow-xs">
      <span className="sr-only">Составляем резюме</span>
      <div className="space-y-3 p-5 sm:p-6">
        <SectionLabel>Резюме</SectionLabel>
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-11/12" />
        <Skeleton className="h-4 w-3/5" />
      </div>
      <div className="space-y-4 border-t p-5 sm:p-6">
        <SectionLabel>Задачи</SectionLabel>
        {[0, 1, 2].map((row) => (
          <div key={row} className="flex gap-3">
            <Skeleton className="h-4 w-4" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-5 w-24 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
