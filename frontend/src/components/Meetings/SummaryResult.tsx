import { CalendarDays, Check, CircleSlash, Copy, User } from "lucide-react"

import type { MeetingSummary } from "@/client"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useCopyToClipboard } from "@/hooks/useCopyToClipboard"

const toPlainText = ({ summary, has_tasks, tasks }: MeetingSummary) => {
  const taskLines = has_tasks
    ? tasks.map((task, index) => {
        const details = [
          task.assignee && `исполнитель: ${task.assignee}`,
          task.due && `срок: ${task.due}`,
        ].filter(Boolean)
        const suffix = details.length ? ` (${details.join(", ")})` : ""
        return `${index + 1}. ${task.title}${suffix}`
      })
    : ["На встрече задачи не обсуждались"]

  return ["Резюме", summary, "", "Задачи", ...taskLines].join("\n")
}

export function SectionLabel({
  id,
  children,
}: {
  id?: string
  children: React.ReactNode
}) {
  return (
    <h2
      id={id}
      className="text-xs font-medium uppercase tracking-wider text-muted-foreground"
    >
      {children}
    </h2>
  )
}

export function SummaryResult({ result }: { result: MeetingSummary }) {
  const [copiedText, copy] = useCopyToClipboard()
  const hasTasks = result.has_tasks && result.tasks.length > 0

  return (
    <article className="rounded-xl border bg-card text-card-foreground shadow-xs">
      <section aria-labelledby="summary-heading" className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <SectionLabel id="summary-heading">Резюме</SectionLabel>
          <Button
            variant="ghost"
            size="sm"
            className="-my-1 -mr-2 text-muted-foreground"
            onClick={() => copy(toPlainText(result))}
          >
            {copiedText ? <Check /> : <Copy />}
            {copiedText ? "Скопировано" : "Копировать"}
          </Button>
        </div>
        <p className="mt-3 whitespace-pre-line text-[15px] leading-7">
          {result.summary}
        </p>
      </section>

      <section aria-labelledby="tasks-heading" className="border-t p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <SectionLabel id="tasks-heading">Задачи</SectionLabel>
          {hasTasks && (
            <span className="rounded-full bg-muted px-2 text-xs tabular-nums text-muted-foreground">
              {result.tasks.length}
            </span>
          )}
        </div>

        {hasTasks ? (
          <ol className="mt-2 divide-y">
            {result.tasks.map((task, index) => (
              <li key={index} className="flex gap-3 py-3 last:pb-0">
                <span className="w-5 shrink-0 pt-px text-sm tabular-nums text-muted-foreground">
                  {index + 1}.
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] leading-6">{task.title}</p>
                  {(task.assignee || task.due) && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {task.assignee && (
                        <Badge variant="secondary" className="max-w-full">
                          <User />
                          <span className="sr-only">Исполнитель:</span>
                          <span className="truncate">{task.assignee}</span>
                        </Badge>
                      )}
                      {task.due && (
                        <Badge variant="outline" className="max-w-full">
                          <CalendarDays />
                          <span className="sr-only">Срок:</span>
                          <span className="truncate">{task.due}</span>
                        </Badge>
                      )}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <div className="mt-3 flex items-center gap-3 rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">
            <CircleSlash className="size-4 shrink-0" />
            На встрече задачи не обсуждались
          </div>
        )}
      </section>
    </article>
  )
}
