import { expect, type Page, test } from "@playwright/test"

test.use({ storageState: { cookies: [], origins: [] } })

const summaryUrl = "**/api/v1/meetings/summary"

const result = {
  summary: "Релиз в пятницу. Аня доделывает макет, Борис чинит форму.",
  has_tasks: true,
  tasks: [
    { title: "Доделать макет страницы оплаты", assignee: "Аня", due: null },
    { title: "Обновить документацию", assignee: null, due: "после релиза" },
  ],
}

const submit = (page: Page) =>
  page.getByRole("button", { name: "Составить резюме" }).click()

test("Home page is public", async ({ page }) => {
  await page.goto("/")

  await expect(page).toHaveURL("/")
  await expect(
    page.getByRole("heading", { name: "Резюме встречи и список задач" }),
  ).toBeVisible()
  await expect(page.getByRole("link", { name: "Войти" })).toBeVisible()
})

test("Whitespace input shows a message and sends no request", async ({
  page,
}) => {
  let requests = 0
  await page.route(summaryUrl, (route) => {
    requests++
    return route.fulfill({ json: result })
  })
  await page.goto("/")

  await page.getByLabel("Расшифровка встречи").fill("   \n  ")
  await submit(page)

  await expect(page.getByText("Вставьте расшифровку встречи")).toBeVisible()
  expect(requests).toBe(0)
})

test("Shows summary and tasks with chips only when present", async ({
  page,
}) => {
  await page.route(summaryUrl, (route) => route.fulfill({ json: result }))
  await page.goto("/")

  await page.getByRole("button", { name: "Вставить пример" }).click()
  await submit(page)

  await expect(page.getByText(result.summary)).toBeVisible()
  const tasks = page.getByRole("listitem")
  await expect(tasks).toHaveCount(2)
  await expect(tasks.first()).toContainText("Аня")
  await expect(tasks.first()).not.toContainText("Срок")
  await expect(tasks.last()).toContainText("после релиза")
  await expect(tasks.last()).not.toContainText("Исполнитель")
})

test("Says so when no tasks were discussed", async ({ page }) => {
  await page.route(summaryUrl, (route) =>
    route.fulfill({
      json: { summary: "Обсудили планы.", has_tasks: false, tasks: [] },
    }),
  )
  await page.goto("/")

  await page.getByLabel("Расшифровка встречи").fill("Обсудили планы.")
  await submit(page)

  await expect(page.getByText("На встрече задачи не обсуждались")).toBeVisible()
})

test("Shows a skeleton and disables the button while waiting", async ({
  page,
}) => {
  let release = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(summaryUrl, async (route) => {
    await gate
    await route.fulfill({ json: result })
  })
  await page.goto("/")

  await page.getByLabel("Расшифровка встречи").fill("Аня берёт макет.")
  await submit(page)

  const button = page.getByRole("button", { name: "Составляем резюме…" })
  await expect(button).toBeDisabled()
  await expect(page.locator('[data-slot="skeleton"]').first()).toBeVisible()
  await expect(page.getByText(result.summary)).toBeHidden()

  release()
  await expect(page.getByText(result.summary)).toBeVisible()
  await expect(page.locator('[data-slot="skeleton"]')).toHaveCount(0)
  await expect(
    page.getByRole("button", { name: "Составить резюме" }),
  ).toBeEnabled()
})

test("Error keeps the text and retry works", async ({ page }) => {
  let fail = true
  await page.route(summaryUrl, (route) =>
    fail
      ? route.fulfill({ status: 503, json: { detail: "LLM timeout" } })
      : route.fulfill({ json: result }),
  )
  await page.goto("/")

  const input = page.getByLabel("Расшифровка встречи")
  await input.fill("Аня берёт макет.")
  await submit(page)

  await expect(page.getByText("Сервис временно недоступен")).toBeVisible()
  await expect(input).toHaveValue("Аня берёт макет.")

  fail = false
  await page.getByRole("button", { name: "Повторить" }).click()
  await expect(page.getByText(result.summary)).toBeVisible()
})

test("Rate limit shows a message, keeps the text and retry works", async ({
  page,
}) => {
  let limited = true
  await page.route(summaryUrl, (route) =>
    limited
      ? route.fulfill({
          status: 429,
          json: { detail: "Too many requests, please try again in a minute" },
        })
      : route.fulfill({ json: result }),
  )
  await page.goto("/")

  const input = page.getByLabel("Расшифровка встречи")
  await input.fill("Аня берёт макет.")
  await submit(page)

  await expect(page.getByText("Слишком много запросов")).toBeVisible()
  await expect(page.getByText("Попробуйте через минуту.")).toBeVisible()
  await expect(input).toHaveValue("Аня берёт макет.")

  limited = false
  await page.getByRole("button", { name: "Повторить" }).click()
  await expect(page.getByText(result.summary)).toBeVisible()
})
