import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { FileText, ListChecks, NotebookPen } from "lucide-react"
import { useRef } from "react"
import { useForm } from "react-hook-form"
import { z } from "zod"

import { MeetingsService } from "@/client"
import { Appearance } from "@/components/Common/Appearance"
import { SummaryError } from "@/components/Meetings/SummaryError"
import { SummaryResult } from "@/components/Meetings/SummaryResult"
import { SummarySkeleton } from "@/components/Meetings/SummarySkeleton"
import { sampleTranscript } from "@/components/Meetings/sampleTranscript"
import { Button } from "@/components/ui/button"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { LoadingButton } from "@/components/ui/loading-button"
import { Textarea } from "@/components/ui/textarea"
import { isLoggedIn } from "@/hooks/useAuth"
import { cn } from "@/lib/utils"

const MAX_LENGTH = 20000

const formSchema = z.object({
  text: z
    .string()
    .refine((value) => value.trim().length > 0, {
      message:
        "Вставьте расшифровку встречи — пустой текст нечего обрабатывать",
    })
    .refine((value) => value.trim().length <= MAX_LENGTH, {
      message: "Текст длиннее 20 000 символов, сократите его",
    }),
})

type FormData = z.infer<typeof formSchema>

const numberFormat = new Intl.NumberFormat("ru-RU")

export const Route = createFileRoute("/")({
  component: Home,
  head: () => ({
    meta: [
      {
        title: "Итоги встречи",
      },
    ],
  }),
})

function Home() {
  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: { text: "" },
  })

  const resultRef = useRef<HTMLDivElement>(null)

  const mutation = useMutation({
    mutationFn: async (text: string) =>
      (await MeetingsService.summarize({ body: { text } })).data,
    onMutate: () => {
      // on one-column layouts the result sits below the fold
      if (window.matchMedia("(max-width: 1023px)").matches) {
        resultRef.current?.scrollIntoView({ behavior: "smooth" })
      }
    },
  })

  const onSubmit = (data: FormData) => {
    if (mutation.isPending) return
    mutation.mutate(data.text)
  }
  const submit = form.handleSubmit(onSubmit)

  const insertSample = () => {
    form.setValue("text", sampleTranscript)
    form.clearErrors("text")
  }

  const length = form.watch("text").trim().length

  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <span className="grid size-7 place-items-center rounded-md bg-primary text-primary-foreground">
              <NotebookPen className="size-4" />
            </span>
            Итоги встречи
          </Link>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" asChild>
              {isLoggedIn() ? (
                <Link to="/dashboard">Кабинет</Link>
              ) : (
                <Link to="/login">Войти</Link>
              )}
            </Button>
            <Appearance />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:py-14">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Резюме встречи и список задач
          </h1>
          <p className="mt-3 text-muted-foreground text-pretty sm:text-lg">
            Вставьте расшифровку — сервис выделит главное и соберёт задачи.
            Исполнителя и срок покажет, только если их назвали на встрече.
          </p>
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-2 lg:items-start lg:gap-10">
          <Form {...form}>
            <form onSubmit={submit} noValidate className="flex flex-col gap-3">
              <FormField
                control={form.control}
                name="text"
                render={({ field }) => (
                  <FormItem>
                    <div className="flex items-center justify-between gap-2">
                      <FormLabel>Расшифровка встречи</FormLabel>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="-my-1 -mr-2 text-muted-foreground"
                        onClick={insertSample}
                      >
                        <FileText />
                        Вставить пример
                      </Button>
                    </div>
                    <FormControl>
                      <Textarea
                        placeholder={
                          "Аня: Давайте пройдёмся по релизу…\nБорис: …"
                        }
                        className="max-h-[60vh] min-h-64 resize-y text-[15px] leading-6 md:text-[15px] lg:min-h-96"
                        onKeyDown={(event) => {
                          if (
                            event.key === "Enter" &&
                            (event.ctrlKey || event.metaKey)
                          ) {
                            event.preventDefault()
                            submit()
                          }
                        }}
                        {...field}
                      />
                    </FormControl>
                    <div className="flex items-start justify-between gap-4">
                      <FormMessage className="text-xs" />
                      <span
                        className={cn(
                          "ml-auto shrink-0 text-xs tabular-nums text-muted-foreground",
                          length > MAX_LENGTH && "text-destructive",
                        )}
                      >
                        {numberFormat.format(length)} /{" "}
                        {numberFormat.format(MAX_LENGTH)}
                      </span>
                    </div>
                  </FormItem>
                )}
              />
              <div className="flex items-center justify-end gap-4">
                <span className="hidden text-xs text-muted-foreground sm:inline">
                  Ctrl + Enter
                </span>
                <LoadingButton
                  type="submit"
                  size="lg"
                  loading={mutation.isPending}
                  className="w-full sm:w-auto"
                >
                  {mutation.isPending
                    ? "Составляем резюме…"
                    : "Составить резюме"}
                </LoadingButton>
              </div>
            </form>
          </Form>

          <div
            ref={resultRef}
            aria-live="polite"
            className="scroll-mt-6 lg:sticky lg:top-6"
          >
            {mutation.isPending ? (
              <SummarySkeleton />
            ) : mutation.isError ? (
              <SummaryError error={mutation.error} onRetry={() => submit()} />
            ) : mutation.data ? (
              <SummaryResult result={mutation.data} />
            ) : (
              <div className="flex min-h-64 flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-8 text-center lg:min-h-96">
                <ListChecks className="mb-1 size-8 text-muted-foreground/60" />
                <p className="font-medium">Здесь появится результат</p>
                <p className="max-w-xs text-sm text-muted-foreground">
                  Короткое резюме и задачи с исполнителями и сроками. Нет
                  расшифровки под рукой — нажмите «Вставить пример».
                </p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
