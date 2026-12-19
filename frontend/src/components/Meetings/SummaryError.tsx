import { AxiosError } from "axios"
import { AlertCircle, RotateCw } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

// the server answers in English, so the text is picked by status code
const describeError = (error: Error) => {
  const status = error instanceof AxiosError ? error.response?.status : 0
  switch (status) {
    case 422:
      return {
        title: "Текст не прошёл проверку",
        description:
          "Убедитесь, что поле не пустое и текст не длиннее 20 000 символов.",
      }
    case 429:
      return {
        title: "Слишком много запросов",
        description: "Лимит — 10 запросов в минуту. Попробуйте через минуту.",
      }
    case 502:
      return {
        title: "Модель не справилась с ответом",
        description:
          "Сервис вернул ошибку или неполный результат. Обычно помогает повторная попытка.",
      }
    case 503:
      return {
        title: "Сервис временно недоступен",
        description:
          "Модель не ответила вовремя или ещё не настроена. Попробуйте через минуту.",
      }
    case undefined:
      return {
        title: "Нет связи с сервером",
        description: "Проверьте подключение к интернету и попробуйте снова.",
      }
    default:
      return {
        title: "Что-то пошло не так",
        description: "Не удалось получить резюме. Попробуйте ещё раз.",
      }
  }
}

interface SummaryErrorProps {
  error: Error
  onRetry: () => void
}

export function SummaryError({ error, onRetry }: SummaryErrorProps) {
  const { title, description } = describeError(error)

  return (
    <Alert variant="destructive" className="px-5 py-4">
      <AlertCircle />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <p>{description} Текст встречи остался в поле.</p>
        <Button
          variant="outline"
          size="sm"
          className="mt-2 text-foreground"
          onClick={onRetry}
        >
          <RotateCw />
          Повторить
        </Button>
      </AlertDescription>
    </Alert>
  )
}
