import { createHash, randomBytes } from "node:crypto";
import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import mongoose from "mongoose";
import { getWeekStart } from "../lib/utils";
import type { Goal, Todo, WeeklyPlan } from "../types";

const MONGO_URI = `mongodb://127.0.0.1:${process.env.E2E_MONGO_PORT ?? 27018}/todo-planner-e2e`;
const APP_URL = `http://localhost:${process.env.E2E_APP_PORT ?? "3100"}`;
const THIS_WEEK = getWeekStart(new Date());

let db: mongoose.Connection;

test.beforeAll(async () => {
  db = await mongoose.createConnection(MONGO_URI).asPromise();
});

test.afterAll(async () => {
  await db.close();
});

// 1×1 투명 PNG. 아바타가 외부 네트워크에 의존하지 않게 한다.
const AVATAR =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

/**
 * GitHub OAuth를 거치지 않고 로그인 상태를 만든다: 앱과 같은 방식(토큰의 SHA-256)으로
 * 사용자와 세션을 DB에 넣고 브라우저에 세션 쿠키를 둔다.
 */
async function seedLogin(context: BrowserContext, username = "e2e-user") {
  const now = new Date();
  const { insertedId } = await db.collection("users").insertOne({
    githubId: Math.floor(Math.random() * 1e9),
    username,
    avatarUrl: AVATAR,
    createdAt: now,
    updatedAt: now,
  });
  const token = randomBytes(32).toString("base64url");
  await db.collection("sessions").insertOne({
    tokenHash: createHash("sha256").update(token).digest("hex"),
    userId: insertedId,
    expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
    createdAt: now,
    updatedAt: now,
  });
  await context.addCookies([{ name: "session", value: token, url: APP_URL }]);
}

// 컬렉션을 지우지 않고 문서만 비운다. 지우면 앱이 만든 unique 인덱스도 사라진다.
// 모든 테스트는 로그인한 상태로 시작한다. 로그인 자체는 "로그인" 묶음에서 확인한다.
test.beforeEach(async ({ context }) => {
  const collections = await db.db!.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
  await seedLogin(context);
});

// ── 준비용 API 호출 ─────────────────────────────────────────

async function post<T>(page: Page, url: string, data: unknown): Promise<T> {
  const response = await page.request.post(url, { data });
  expect(response.status()).toBe(201);
  return response.json();
}

const seedGoal = (page: Page, title: string) => post<Goal>(page, "/api/goals", { title });
const seedPlan = (page: Page, data: Record<string, unknown> = {}) =>
  post<WeeklyPlan>(page, "/api/weekly", { weekStart: THIS_WEEK, ...data });
const seedTodo = (page: Page, title: string, data: Record<string, unknown> = {}) =>
  post<Todo>(page, "/api/todos", { title, ...data });

// ── 화면 조작 ───────────────────────────────────────────────

const column = (page: Page, status: "todo" | "doing" | "done") =>
  page.getByTestId(`column-${status}`);

const card = (scope: Page | Locator, title: string) =>
  scope.getByTestId("todo-card").filter({ hasText: title });

const columnTitles = (page: Page, status: "todo" | "doing" | "done") =>
  column(page, status).getByTestId("todo-card").locator("p:first-of-type");

/** 앱이 표시한 오류 메시지. Next.js의 경로 안내 요소도 role=alert이라 구분한다. */
const alert = (page: Page) => page.locator("p[role=alert]");

const progress = (page: Page, name: string) => page.getByRole("progressbar", { name });

async function addTodo(page: Page, title: string) {
  await page.getByRole("button", { name: "할 일 추가" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("제목").fill(title);
  await dialog.getByRole("button", { name: "저장" }).click();
  await expect(dialog).toBeHidden();
}

/** 카드를 마우스로 집어 대상의 지정한 위치에 놓는다. */
async function drag(page: Page, source: Locator, target: Locator, where: "center" | "bottom") {
  const from = (await source.boundingBox())!;
  const to = (await target.boundingBox())!;
  const y = where === "center" ? to.y + to.height / 2 : to.y + to.height - 15;
  await page.mouse.move(from.x + 20, from.y + 12);
  await page.mouse.down();
  await page.mouse.move(from.x + 35, from.y + 25, { steps: 3 });
  await page.mouse.move(to.x + to.width / 2, y, { steps: 12 });
  await page.mouse.up();
}

// ── 로그인 ─────────────────────────────────────────────────

const LOGIN_URL = /\/login$/;

test.describe("로그인", () => {
  test("로그인하지 않으면 모든 화면이 로그인 화면으로 이동한다", async ({ page, context }) => {
    await context.clearCookies();
    for (const path of ["/", "/todos", "/weekly", "/goals"]) {
      await page.goto(path);
      await expect(page).toHaveURL(LOGIN_URL);
    }
    await expect(page.getByRole("link", { name: "GitHub로 로그인" })).toHaveAttribute(
      "href",
      "/auth/github",
    );
    await expect(page.getByRole("navigation", { name: "주 메뉴" })).toHaveCount(0);
    expect((await page.request.get("/api/todos")).status()).toBe(401);
  });

  test("GitHub로 로그인 링크는 state를 담아 GitHub 인가 페이지로 보낸다", async ({ page }) => {
    const response = await page.request.get("/auth/github", { maxRedirects: 0 });
    expect(response.status()).toBe(302);
    const location = new URL(response.headers()["location"]);
    expect(location.origin + location.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(location.searchParams.get("client_id")).toBe("e2e-client-id");
    expect(location.searchParams.get("redirect_uri")).toBe(`${APP_URL}/auth/github/callback`);
    expect(location.searchParams.get("state")).toBeTruthy();
  });

  test("잘못된 콜백은 로그인 화면에 오류를 표시한다", async ({ page, context }) => {
    await context.clearCookies();
    await page.goto("/auth/github/callback?code=x&state=forged");
    await expect(page).toHaveURL(/\/login\?error=state$/);
    await expect(alert(page)).toContainText("로그인 요청이 만료되었거나 올바르지 않습니다");
  });

  test("헤더에 GitHub 사용자가 보이고, 로그아웃하면 세션이 삭제되어 다시 로그인해야 한다", async ({
    page,
  }) => {
    await page.goto("/todos");
    const header = page.getByRole("banner");
    await expect(header.getByTestId("current-user")).toHaveText("e2e-user");
    await expect(header.locator("img")).toHaveAttribute("src", AVATAR);

    await header.getByRole("button", { name: "로그아웃" }).click();
    await expect(page).toHaveURL(LOGIN_URL);
    expect(await db.collection("sessions").countDocuments()).toBe(0);
    expect((await page.request.get("/api/todos")).status()).toBe(401);
    await page.goto("/todos");
    await expect(page).toHaveURL(LOGIN_URL);
  });

  test("세션이 무효하면 화면이 API의 401을 받고 로그인 화면으로 이동한다", async ({ page }) => {
    await db.collection("sessions").deleteMany({});
    await page.goto("/todos");
    await expect(page).toHaveURL(LOGIN_URL);
  });

  test("다른 사용자의 할 일은 보이지 않는다", async ({ page, browser }) => {
    await seedTodo(page, "내 할 일");
    const other = await browser.newContext();
    try {
      await seedLogin(other, "other-user");
      const otherPage = await other.newPage();
      await otherPage.goto(`${APP_URL}/todos`);
      await expect(otherPage.getByTestId("current-user")).toHaveText("other-user");
      await expect(otherPage.getByTestId("column-todo")).toBeVisible();
      await expect(otherPage.getByTestId("todo-card")).toHaveCount(0);
    } finally {
      await other.close();
    }
    await page.goto("/todos");
    await expect(card(page, "내 할 일")).toBeVisible();
  });
});

// ── Phase 1: 레이아웃 ───────────────────────────────────────

test.describe("레이아웃", () => {
  test("사이드바와 헤더가 렌더링되고 메뉴로 이동한다", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "주 메뉴" });
    await expect(nav.getByRole("link")).toHaveText(["대시보드", "할 일", "주간 계획", "1년 목표"]);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("대시보드");
    await expect(nav.getByRole("link", { name: "대시보드" })).toHaveAttribute("aria-current", "page");

    await nav.getByRole("link", { name: "1년 목표" }).click();
    await expect(page).toHaveURL(/\/goals$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("1년 목표");
  });

  test("좁은 화면에서 가로로 넘치지 않는다", async ({ page }) => {
    const plan = await seedPlan(page, { goals: [{ text: "아주 긴 주간 목표 ".repeat(6) }] });
    await seedTodo(page, "아주긴제목".repeat(20), { weeklyPlanId: plan._id, priority: "high" });
    await page.setViewportSize({ width: 375, height: 800 });

    for (const path of ["/", "/todos", `/weekly/${plan._id}`, "/goals"]) {
      await page.goto(path);
      await expect(page.getByRole("status").filter({ hasText: "불러오는 중" })).toHaveCount(0);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${path} 가로 넘침`).toBeLessThanOrEqual(0);
    }
  });
});

// ── Phase 3: 목표 관리 ──────────────────────────────────────

test.describe("1년 목표", () => {
  test("생성하면 목록에 즉시 표시되고, 수정 폼에 기존 값이 채워지며, 확인 후 삭제된다", async ({
    page,
  }) => {
    await page.goto("/goals");
    await expect(page.getByText("아직 1년 목표가 없습니다")).toBeVisible();

    await page.getByRole("button", { name: "목표 추가" }).click();
    let dialog = page.getByRole("dialog", { name: "목표 추가" });
    await dialog.getByLabel("제목").fill("백엔드 개발자로 취업");
    await dialog.getByLabel("설명").fill("상반기 안에 지원 시작");
    await dialog.getByRole("button", { name: "저장" }).click();
    const goal = page.getByTestId("goal-card");
    await expect(goal).toContainText("백엔드 개발자로 취업");
    await expect(goal).toContainText("상반기 안에 지원 시작");

    await goal.getByRole("button", { name: "수정" }).click();
    dialog = page.getByRole("dialog", { name: "목표 수정" });
    await expect(dialog.getByLabel("제목")).toHaveValue("백엔드 개발자로 취업");
    await expect(dialog.getByLabel("설명")).toHaveValue("상반기 안에 지원 시작");
    await dialog.getByLabel("제목").fill("풀스택 개발자로 취업");
    await dialog.getByRole("button", { name: "저장" }).click();
    await expect(goal).toContainText("풀스택 개발자로 취업");
    await page.reload();
    await expect(goal).toContainText("풀스택 개발자로 취업");

    // 확인 다이얼로그에서 취소하면 남아 있다.
    await goal.getByRole("button", { name: "삭제" }).click();
    dialog = page.getByRole("dialog", { name: "목표 삭제" });
    await expect(dialog).toContainText("풀스택 개발자로 취업");
    await dialog.getByRole("button", { name: "취소" }).click();
    await expect(goal).toHaveCount(1);

    await goal.getByRole("button", { name: "삭제" }).click();
    await page.getByRole("dialog", { name: "목표 삭제" }).getByRole("button", { name: "삭제" }).click();
    await expect(goal).toHaveCount(0);
    await page.reload();
    await expect(page.getByText("아직 1년 목표가 없습니다")).toBeVisible();
  });

  test("제목 없이 저장하면 오류가 표시된다", async ({ page }) => {
    await page.goto("/goals");
    await page.getByRole("button", { name: "목표 추가" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "저장" }).click();
    await expect(alert(page)).toHaveText("제목을 입력하세요");
    await expect(page.getByTestId("goal-card")).toHaveCount(0);
  });

  test("목표 카드에 연결된 할 일 완료율이 % 와 바로 표시된다", async ({ page }) => {
    const goal = await seedGoal(page, "영어 회화");
    await seedTodo(page, "쉐도잉", { goalId: goal._id, status: "done" });
    await seedTodo(page, "단어 외우기", { goalId: goal._id });
    await seedTodo(page, "문법", { goalId: goal._id });
    await seedTodo(page, "작문", { goalId: goal._id });

    await page.goto("/goals");
    const goalCard = page.getByTestId("goal-card");
    await expect(goalCard.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "25");
    await expect(goalCard).toContainText("25%");
  });
});

// ── Phase 5: 칸반 보드 ──────────────────────────────────────

test.describe("칸반 보드", () => {
  test("할 일 생성, 수정, 삭제가 새로고침 후에도 유지된다", async ({ page }) => {
    await page.goto("/todos");
    for (const status of ["todo", "doing", "done"] as const) {
      await expect(column(page, status)).toBeVisible();
    }

    await addTodo(page, "이력서 쓰기");
    await expect(card(column(page, "todo"), "이력서 쓰기")).toBeVisible();
    await page.reload();
    await expect(card(column(page, "todo"), "이력서 쓰기")).toBeVisible();

    await card(page, "이력서 쓰기").getByRole("button", { name: "수정" }).click();
    const dialog = page.getByRole("dialog", { name: "할 일 수정" });
    await expect(dialog.getByLabel("제목")).toHaveValue("이력서 쓰기");
    await dialog.getByLabel("제목").fill("이력서 고치기");
    await dialog.getByRole("button", { name: "저장" }).click();
    await expect(card(page, "이력서 고치기")).toBeVisible();
    await page.reload();
    await expect(card(page, "이력서 고치기")).toBeVisible();
    await expect(card(page, "이력서 쓰기")).toHaveCount(0);

    await card(page, "이력서 고치기").getByRole("button", { name: "삭제" }).click();
    await expect(page.getByTestId("todo-card")).toHaveCount(0);
    await page.reload();
    await expect(column(page, "todo")).toBeVisible();
    await expect(page.getByTestId("todo-card")).toHaveCount(0);
  });

  test("빈 제목으로 생성하면 저장되지 않고 오류가 표시된다", async ({ page }) => {
    await page.goto("/todos");
    await page.getByRole("button", { name: "할 일 추가" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "저장" }).click();
    await expect(alert(page)).toHaveText("제목을 입력하세요");
    await page.getByRole("dialog").getByRole("button", { name: "취소" }).click();
    await page.reload();
    await expect(column(page, "todo")).toBeVisible();
    await expect(page.getByTestId("todo-card")).toHaveCount(0);
  });

  test("다른 컬럼으로 드래그하면 PATCH 1건으로 저장되고 새로고침 후에도 유지된다", async ({
    page,
  }) => {
    await seedTodo(page, "알고리즘 1문제");
    await seedTodo(page, "블로그 글");
    await page.goto("/todos");
    await expect(card(page, "알고리즘 1문제")).toBeVisible();

    const patches: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "PATCH") patches.push(request.url());
    });
    const saved = page.waitForResponse((r) => r.request().method() === "PATCH");
    await drag(page, card(page, "알고리즘 1문제"), column(page, "doing"), "bottom");
    await expect(card(column(page, "doing"), "알고리즘 1문제")).toBeVisible();
    expect((await saved).status()).toBe(200);
    await page.waitForTimeout(300);
    expect(patches).toHaveLength(1);
    expect(patches[0]).toMatch(/\/api\/todos\/[0-9a-f]{24}$/);

    await page.reload();
    await expect(card(column(page, "doing"), "알고리즘 1문제")).toBeVisible();
    await expect(card(column(page, "todo"), "블로그 글")).toBeVisible();
  });

  test("같은 컬럼 안에서 바꾼 순서가 새로고침 후에도 유지된다", async ({ page }) => {
    await seedTodo(page, "첫째");
    await seedTodo(page, "둘째");
    await seedTodo(page, "셋째");
    await page.goto("/todos");
    await expect(columnTitles(page, "todo")).toHaveText(["첫째", "둘째", "셋째"]);

    const saved = page.waitForResponse((r) => r.request().method() === "PATCH");
    await drag(page, card(page, "셋째"), card(page, "첫째"), "center");
    await expect(columnTitles(page, "todo")).toHaveText(["셋째", "첫째", "둘째"]);
    await saved;

    await page.reload();
    await expect(columnTitles(page, "todo")).toHaveText(["셋째", "첫째", "둘째"]);
  });

  test("PATCH가 실패하면 카드가 원래 컬럼으로 돌아가고 오류가 표시된다", async ({ page }) => {
    await seedTodo(page, "면접 준비");
    await page.route("**/api/todos/*", (route) =>
      route.request().method() === "PATCH"
        ? route.fulfill({ status: 500, json: { error: "서버 오류가 발생했습니다" } })
        : route.continue(),
    );
    await page.goto("/todos");
    await expect(card(page, "면접 준비")).toBeVisible();

    await drag(page, card(page, "면접 준비"), column(page, "done"), "bottom");
    await expect(alert(page)).toHaveText("서버 오류가 발생했습니다");
    await expect(card(column(page, "todo"), "면접 준비")).toBeVisible();
    await expect(column(page, "done").getByTestId("todo-card")).toHaveCount(0);
  });

  test("키보드만으로 카드를 다른 컬럼으로 옮긴다", async ({ page }) => {
    await seedTodo(page, "면접 질문 정리");
    await page.goto("/todos");
    const target = card(page, "면접 질문 정리");

    await target.focus();
    await page.keyboard.press("Space");
    await expect(target).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("ArrowRight");
    // 옮겨 갈 컬럼이 강조된 뒤에 놓는다.
    await expect(column(page, "doing")).toHaveAttribute("data-over", "true");
    await page.keyboard.press("Space");
    await expect(card(column(page, "doing"), "면접 질문 정리")).toBeVisible();

    await page.reload();
    await expect(card(column(page, "doing"), "면접 질문 정리")).toBeVisible();
  });
});

// ── Phase 7: P1 ─────────────────────────────────────────────

test.describe("우선순위와 마감일", () => {
  test("High 할 일은 컬럼 상단에 고정되고 배지로 표시된다", async ({ page }) => {
    await seedTodo(page, "보통 일");
    await seedTodo(page, "낮은 일", { priority: "low" });
    await page.goto("/todos");

    await page.getByRole("button", { name: "할 일 추가" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("제목").fill("급한 일");
    await dialog.getByLabel("우선순위").selectOption("high");
    await dialog.getByRole("button", { name: "저장" }).click();

    // 가장 나중에 만들었지만 맨 위에 온다.
    await expect(columnTitles(page, "todo")).toHaveText(["급한 일", "보통 일", "낮은 일"]);
    await expect(card(page, "급한 일")).toContainText("High");
    await expect(card(page, "보통 일")).toContainText("Medium");
    await expect(card(page, "낮은 일")).toContainText("Low");
    await page.reload();
    await expect(columnTitles(page, "todo")).toHaveText(["급한 일", "보통 일", "낮은 일"]);
  });

  test("지난 마감일은 입력할 때 경고하고 카드에 빨간 글씨로 표시한다", async ({ page }) => {
    await seedTodo(page, "여유 있는 일", { dueDate: "2999-12-31" });
    await page.goto("/todos");

    await page.getByRole("button", { name: "할 일 추가" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("제목").fill("밀린 일");
    await dialog.getByLabel("마감일").fill("2999-01-01");
    await expect(dialog.getByTestId("past-due-warning")).toHaveCount(0);
    await dialog.getByLabel("마감일").fill("2020-01-01");
    await expect(dialog.getByTestId("past-due-warning")).toBeVisible();
    await dialog.getByRole("button", { name: "저장" }).click();

    const overdue = card(page, "밀린 일").getByTestId("due-date");
    await expect(overdue).toHaveText("마감 2020-01-01");
    await expect(overdue).toHaveAttribute("data-overdue", "true");
    await expect(overdue).toHaveClass(/text-red-600/);
    await expect(card(page, "여유 있는 일").getByTestId("due-date")).toHaveAttribute(
      "data-overdue",
      "false",
    );

    // 완료하면 더 이상 지난 것으로 표시하지 않는다.
    await drag(page, card(page, "밀린 일"), column(page, "done"), "bottom");
    await expect(card(column(page, "done"), "밀린 일")).toBeVisible();
    await expect(overdue).toHaveAttribute("data-overdue", "false");
  });
});

// ── Phase 4: 주간 계획 ──────────────────────────────────────

test.describe("주간 계획", () => {
  test("목표 5개까지, 메모, 1년 목표 연결로 계획을 만들고 같은 주는 다시 만들 수 없다", async ({
    page,
  }) => {
    await seedGoal(page, "영어 회화");
    await page.goto("/weekly");
    await expect(page.getByText("주간 계획이 없습니다")).toBeVisible();

    await page.getByRole("button", { name: "주간 계획 만들기" }).click();
    let dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel(/^주 \(/)).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
    const addSlot = dialog.getByRole("button", { name: "목표 칸 추가" });
    await dialog.getByLabel("주간 목표 1", { exact: true }).fill("목표 1");
    for (let n = 2; n <= 5; n++) {
      await expect(addSlot).toBeEnabled();
      await addSlot.click();
      await dialog.getByLabel(`주간 목표 ${n}`, { exact: true }).fill(`목표 ${n}`);
    }
    await expect(addSlot).toBeDisabled();
    await dialog.getByLabel("메모").fill("수요일 저녁은 비워 두기");
    await dialog.getByLabel("연결할 1년 목표").selectOption({ label: "영어 회화" });
    await dialog.getByRole("button", { name: "저장" }).click();

    const planCard = page.getByTestId("weekly-plan-card");
    await expect(planCard).toHaveCount(1);
    await expect(planCard).toContainText("이번 주");
    await expect(planCard).toContainText("영어 회화");
    await expect(planCard).toContainText("주간 목표 0/5 달성");
    await expect(planCard).toContainText("수요일 저녁은 비워 두기");

    // 같은 주를 다시 만들면 오류가 표시된다.
    await page.getByRole("button", { name: "주간 계획 만들기" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "저장" }).click();
    await expect(dialog.getByRole("alert")).toHaveText("이미 해당 주의 주간 계획이 있습니다");
    await dialog.getByRole("button", { name: "취소" }).click();
    await page.reload();
    await expect(planCard).toHaveCount(1);
  });

  test("목록은 최근 4주의 계획만 보여준다", async ({ page }) => {
    const weeksAgo = (n: number) =>
      new Date(new Date(`${THIS_WEEK}T00:00:00Z`).getTime() - n * 7 * 86_400_000)
        .toISOString()
        .slice(0, 10);
    await seedPlan(page, { memo: "이번 주" });
    await seedPlan(page, { weekStart: weeksAgo(3), memo: "3주 전" });
    await seedPlan(page, { weekStart: weeksAgo(4), memo: "4주 전" });

    await page.goto("/weekly");
    const cards = page.getByTestId("weekly-plan-card");
    await expect(cards).toHaveCount(2);
    await expect(cards.first()).toContainText("이번 주");
    await expect(cards.last()).toContainText("3주 전");
  });

  test("주간 목표 체크박스를 토글하면 달성률이 바뀌고 새로고침 후에도 유지된다", async ({
    page,
  }) => {
    const plan = await seedPlan(page, { goals: [{ text: "포트폴리오 완성" }, { text: "운동 3회" }] });
    await page.goto("/weekly");
    await page.getByTestId("weekly-plan-card").click();
    await expect(page).toHaveURL(new RegExp(`/weekly/${plan._id}$`));

    const rate = progress(page, "주간 목표 달성률");
    await expect(rate).toHaveAttribute("aria-valuenow", "0");
    await page.getByLabel("포트폴리오 완성").check();
    await expect(rate).toHaveAttribute("aria-valuenow", "50");

    await page.reload();
    await expect(page.getByLabel("포트폴리오 완성")).toBeChecked();
    await expect(page.getByLabel("운동 3회")).not.toBeChecked();
    await expect(rate).toHaveAttribute("aria-valuenow", "50");

    await page.getByLabel("포트폴리오 완성").uncheck();
    await expect(rate).toHaveAttribute("aria-valuenow", "0");
  });

  test("7열 그리드에서 요일 칸을 눌러 할 일을 배치하면 새로고침 후에도 유지된다", async ({
    page,
  }) => {
    const plan = await seedPlan(page);
    await seedTodo(page, "스터디 준비", { weeklyPlanId: plan._id });
    await page.goto(`/weekly/${plan._id}`);
    await expect(page.getByTestId(/^day-\d$/)).toHaveCount(7);
    await expect(page.getByTestId(/^day-\d$/).locator("h3")).toHaveText([
      /^월/,
      /^화/,
      /^수/,
      /^목/,
      /^금/,
      /^토/,
      /^일/,
    ]);

    // 기존 할 일을 수요일(3)에 배치
    await page.getByRole("button", { name: "수요일에 할 일 배치" }).click();
    await page.getByTestId("day-candidate").filter({ hasText: "스터디 준비" }).click();
    await expect(page.getByTestId("day-3").getByTestId("day-todo")).toContainText("스터디 준비");

    // 새 할 일을 만들어 일요일(0)에 배치
    await page.getByRole("button", { name: "일요일에 할 일 배치" }).click();
    await page.getByLabel("새 할 일 제목").fill("주간 회고 쓰기");
    await page.getByRole("button", { name: "만들어 배치" }).click();
    await expect(page.getByTestId("day-0").getByTestId("day-todo")).toContainText("주간 회고 쓰기");

    await page.reload();
    await expect(page.getByTestId("day-3").getByTestId("day-todo")).toContainText("스터디 준비");
    await expect(page.getByTestId("day-0").getByTestId("day-todo")).toContainText("주간 회고 쓰기");

    await page.getByRole("button", { name: "스터디 준비 요일 배치 해제" }).click();
    await expect(page.getByTestId("day-3").getByTestId("day-todo")).toHaveCount(0);
  });

  test("주간 메모와 주간 회고가 저장된다", async ({ page }) => {
    const plan = await seedPlan(page);
    await page.goto(`/weekly/${plan._id}`);
    const memo = page.getByLabel("주간 메모");
    const retrospective = page.getByLabel("주간 회고");

    await memo.fill("수요일 저녁은 비워 두기");
    await memo.blur();
    await expect(page.getByRole("status").filter({ hasText: "저장됨" })).toHaveCount(2);
    await retrospective.fill("계획을 너무 많이 잡았다");
    await retrospective.blur();
    await expect(page.getByRole("status").filter({ hasText: "저장됨" })).toHaveCount(2);

    await page.reload();
    await expect(memo).toHaveValue("수요일 저녁은 비워 두기");
    await expect(retrospective).toHaveValue("계획을 너무 많이 잡았다");
  });

  test("상세 화면에 주간 진행률이 표시된다", async ({ page }) => {
    const plan = await seedPlan(page, { goals: [{ text: "a", done: true }, { text: "b" }] });
    await seedTodo(page, "끝낸 일", { weeklyPlanId: plan._id, status: "done" });
    await seedTodo(page, "남은 일 1", { weeklyPlanId: plan._id });
    await seedTodo(page, "남은 일 2", { weeklyPlanId: plan._id });
    await seedTodo(page, "남은 일 3", { weeklyPlanId: plan._id });
    await page.goto(`/weekly/${plan._id}`);
    await expect(progress(page, "주간 목표 달성률")).toHaveAttribute("aria-valuenow", "50");
    await expect(progress(page, "할 일 진행률")).toHaveAttribute("aria-valuenow", "25");
  });
});

// ── Phase 6: 대시보드 ───────────────────────────────────────

test.describe("대시보드", () => {
  test("이번 주 계획이 없으면 만들기를 안내하고, 만들면 주간 목표를 토글할 수 있다", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByText("이번 주 계획이 아직 없습니다")).toBeVisible();
    await expect(page.getByRole("link", { name: "1년 목표 작성하기" })).toBeVisible();

    await page.getByRole("button", { name: "이번 주 계획 만들기" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("주간 목표 1", { exact: true }).fill("포트폴리오 완성");
    await dialog.getByRole("button", { name: "저장" }).click();

    const goals = page.getByRole("region", { name: "주간 목표" });
    await expect(goals.getByLabel("포트폴리오 완성")).not.toBeChecked();
    await goals.getByLabel("포트폴리오 완성").check();
    await expect(progress(page, "주간 목표 달성률")).toHaveAttribute("aria-valuenow", "100");

    await page.reload();
    await expect(goals.getByLabel("포트폴리오 완성")).toBeChecked();
  });

  test("이번 주 계획을 자동으로 불러와 상태별 개수와 목표별 할 일 수를 보여준다", async ({
    page,
  }) => {
    const english = await seedGoal(page, "영어 회화");
    const job = await seedGoal(page, "취업");
    const plan = await seedPlan(page, { goals: [{ text: "매일 30분 말하기" }], goalId: english._id });
    await seedTodo(page, "쉐도잉", { weeklyPlanId: plan._id });
    await seedTodo(page, "단어 외우기", { weeklyPlanId: plan._id, status: "doing" });
    await seedTodo(page, "이력서", { weeklyPlanId: plan._id, goalId: job._id, status: "done" });
    // 이번 주 계획에 속하지 않은 할 일은 세지 않는다.
    await seedTodo(page, "언젠가 할 일", { goalId: job._id });

    await page.goto("/");
    await expect(page.getByLabel("매일 30분 말하기")).toBeVisible();
    await expect(page.getByTestId("summary-todo")).toHaveText("1");
    await expect(page.getByTestId("summary-doing")).toHaveText("1");
    await expect(page.getByTestId("summary-done")).toHaveText("1");
    // 직접 연결이 없는 할 일은 주간 계획이 연결된 목표로 센다.
    await expect(page.getByTestId("goal-count")).toHaveText([/영어 회화\s*2개/, /취업\s*1개/]);
    await expect(page.getByTestId("todo-card")).toHaveCount(3);
    await expect(card(page, "언젠가 할 일")).toHaveCount(0);
  });

  test("할 일을 완료로 옮기면 새로고침 없이 진행률이 바뀐다", async ({ page }) => {
    const plan = await seedPlan(page);
    await seedTodo(page, "알고리즘 1문제", { weeklyPlanId: plan._id });
    await seedTodo(page, "블로그 글", { weeklyPlanId: plan._id });
    await page.goto("/");
    const rate = progress(page, "할 일 진행률");
    await expect(rate).toHaveAttribute("aria-valuenow", "0");

    await drag(page, card(page, "알고리즘 1문제"), column(page, "done"), "bottom");
    await expect(card(column(page, "done"), "알고리즘 1문제")).toBeVisible();
    await expect(rate).toHaveAttribute("aria-valuenow", "50");
    await expect(page.getByTestId("summary-done")).toHaveText("1");
    await expect(page.getByTestId("summary-todo")).toHaveText("1");

    await page.reload();
    await expect(rate).toHaveAttribute("aria-valuenow", "50");
  });

  test("대시보드에서 추가한 할 일은 이번 주 계획에 연결된다", async ({ page }) => {
    const plan = await seedPlan(page);
    await page.goto("/");
    await addTodo(page, "새 할 일");
    await expect(card(column(page, "todo"), "새 할 일")).toBeVisible();
    await expect(page.getByTestId("summary-todo")).toHaveText("1");

    const todos: Todo[] = await (await page.request.get("/api/todos")).json();
    expect(todos).toMatchObject([{ title: "새 할 일", weeklyPlanId: plan._id }]);
  });
});
