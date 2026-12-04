import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { ORDER_KEY_MAX_LENGTH } from "@/lib/fractionalIndex";
import { connectDb } from "@/lib/mongodb";
import { compareOrder } from "@/lib/utils";
import { Todo as TodoModel } from "@/models/Todo";
import { WeeklyPlan as WeeklyPlanModel } from "@/models/WeeklyPlan";
import { loginAs, type TestLogin } from "@/test/auth";
import type { Goal, Todo, WeeklyPlan } from "@/types";
import * as goalRoute from "./goals/[id]/route";
import * as goalsRoute from "./goals/route";
import * as todoRoute from "./todos/[id]/route";
import * as todosRoute from "./todos/route";
import * as weeklyPlanRoute from "./weekly/[id]/route";
import * as weeklyRoute from "./weekly/route";

type Handler = (
  request: NextRequest,
  context: { params: Promise<never> },
) => Promise<Response>;

// 모든 요청은 이 사용자로 로그인한 상태로 보낸다. 로그인·사용자 격리 테스트는 app/api/auth.test.ts에 있다.
let login: TestLogin;
beforeEach(async () => {
  login = await loginAs();
});

/** 핸들러를 직접 호출하고 상태 코드와 JSON 본문을 돌려준다. */
async function call<T = { error: string }>(
  handler: unknown,
  method: string,
  url: string,
  options: { params?: Record<string, string>; body?: unknown } = {},
) {
  const request = new NextRequest(`http://localhost${url}`, {
    method,
    headers: { cookie: login.cookie },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const response = await (handler as Handler)(request, {
    params: Promise.resolve((options.params ?? {}) as never),
  });
  return { status: response.status, headers: response.headers, body: (await response.json()) as T };
}

const id = (value: string) => ({ params: { id: value } });
const UNKNOWN_ID = "64b000000000000000000000";

async function createGoal(title = "백엔드 개발자로 취업") {
  return (await call<Goal>(goalsRoute.POST, "POST", "/api/goals", { body: { title } })).body;
}

async function createPlan(body: Record<string, unknown> = {}) {
  const response = await call<WeeklyPlan>(weeklyRoute.POST, "POST", "/api/weekly", {
    body: { weekStart: "2026-11-30", ...body },
  });
  return response.body;
}

async function createTodo(body: Record<string, unknown> = {}) {
  const response = await call<Todo>(todosRoute.POST, "POST", "/api/todos", {
    body: { title: "할 일", ...body },
  });
  return response.body;
}

const listTodos = async (query = "") =>
  (await call<Todo[]>(todosRoute.GET, "GET", `/api/todos${query}`)).body;

const getGoal = async (goalId: string) =>
  (await call<Goal>(goalRoute.GET, "GET", `/api/goals/${goalId}`, id(goalId))).body;

describe("lib/mongodb", () => {
  it("두 번 호출해도 같은 연결을 반환한다", async () => {
    const [a, b] = await Promise.all([connectDb(), connectDb()]);
    expect(a).toBe(b);
    expect(a.connection.readyState).toBe(1);
  });
});

describe("/api/goals", () => {
  it("POST, GET, PUT, DELETE", async () => {
    const created = await call<Goal>(goalsRoute.POST, "POST", "/api/goals", {
      body: { title: "  영어 회화  ", description: "주 3회" },
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ title: "영어 회화", description: "주 3회", progress: 0 });
    const goalId = created.body._id;

    const list = await call<Goal[]>(goalsRoute.GET, "GET", "/api/goals");
    expect(list.body.map((g) => g._id)).toEqual([goalId]);

    const updated = await call<Goal>(goalRoute.PUT, "PUT", `/api/goals/${goalId}`, {
      ...id(goalId),
      body: { title: "영어 회화 B2", description: "" },
    });
    expect(updated.body).toMatchObject({ title: "영어 회화 B2", description: "" });
    expect((await getGoal(goalId)).title).toBe("영어 회화 B2");

    const removed = await call(goalRoute.DELETE, "DELETE", `/api/goals/${goalId}`, id(goalId));
    expect(removed.status).toBe(200);
    expect((await call(goalRoute.GET, "GET", `/api/goals/${goalId}`, id(goalId))).status).toBe(404);
  });

  it("제목이 없으면 400", async () => {
    const response = await call(goalsRoute.POST, "POST", "/api/goals", { body: { title: "  " } });
    expect(response.status).toBe(400);
    expect(response.body.error).toBe("제목을 입력하세요");
  });

  it("삭제하면 할 일과 주간 계획의 연결만 끊는다", async () => {
    const goal = await createGoal();
    const plan = await createPlan({ goalId: goal._id });
    const todo = await createTodo({ goalId: goal._id, weeklyPlanId: plan._id });
    await call(goalRoute.DELETE, "DELETE", `/api/goals/${goal._id}`, id(goal._id));

    const [remaining] = await listTodos();
    expect(remaining).toMatchObject({ _id: todo._id, goalId: null, weeklyPlanId: plan._id });
    const after = await call<WeeklyPlan>(
      weeklyPlanRoute.GET,
      "GET",
      `/api/weekly/${plan._id}`,
      id(plan._id),
    );
    expect(after.body.goalId).toBeNull();
  });
});

describe("/api/weekly", () => {
  it("POST는 날짜가 속한 주의 월요일로 저장한다", async () => {
    const goal = await createGoal();
    const response = await call<WeeklyPlan>(weeklyRoute.POST, "POST", "/api/weekly", {
      body: {
        weekStart: "2026-12-03",
        goals: [{ text: "포트폴리오 완성" }, { text: "알고리즘 5문제" }],
        memo: "면접 준비",
        goalId: goal._id,
      },
    });
    expect(response.status).toBe(201);
    expect(response.body.weekStart).toBe("2026-11-30T00:00:00.000Z");
    expect(response.body.goals.map((g) => [g.text, g.done])).toEqual([
      ["포트폴리오 완성", false],
      ["알고리즘 5문제", false],
    ]);
    expect(response.body).toMatchObject({ memo: "면접 준비", goalId: goal._id, retrospective: "" });
  });

  it("같은 주를 다시 POST하면 409", async () => {
    await createPlan();
    const again = await call(weeklyRoute.POST, "POST", "/api/weekly", {
      body: { weekStart: "2026-12-02" },
    });
    expect(again.status).toBe(409);
    expect(await login.as(() => WeeklyPlanModel.countDocuments())).toBe(1);
  });

  it("동시에 POST해도 한 건만 만들어진다", async () => {
    const responses = await Promise.all([
      call(weeklyRoute.POST, "POST", "/api/weekly", { body: { weekStart: "2026-11-30" } }),
      call(weeklyRoute.POST, "POST", "/api/weekly", { body: { weekStart: "2026-11-30" } }),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await login.as(() => WeeklyPlanModel.countDocuments())).toBe(1);
  });

  it("주간 목표 6개는 POST와 PUT 모두 400", async () => {
    const six = Array.from({ length: 6 }, (_, i) => ({ text: `목표 ${i + 1}` }));
    const created = await call(weeklyRoute.POST, "POST", "/api/weekly", {
      body: { weekStart: "2026-11-30", goals: six },
    });
    expect(created.status).toBe(400);
    expect(created.body.error).toContain("최대 5개");

    const plan = await createPlan({ goals: six.slice(0, 5) });
    expect(plan.goals).toHaveLength(5);
    const updated = await call(weeklyPlanRoute.PUT, "PUT", `/api/weekly/${plan._id}`, {
      ...id(plan._id),
      body: { goals: six },
    });
    expect(updated.status).toBe(400);
  });

  it("GET은 weekStart와 from으로 주차를 필터링하고 최신 주부터 반환한다", async () => {
    await createPlan({ weekStart: "2026-11-16" });
    await createPlan({ weekStart: "2026-11-23" });
    await createPlan({ weekStart: "2026-11-30" });
    const weeks = async (query: string) =>
      (await call<WeeklyPlan[]>(weeklyRoute.GET, "GET", `/api/weekly${query}`)).body.map((p) =>
        p.weekStart.slice(0, 10),
      );

    expect(await weeks("")).toEqual(["2026-11-30", "2026-11-23", "2026-11-16"]);
    expect(await weeks("?weekStart=2026-11-26")).toEqual(["2026-11-23"]);
    expect(await weeks("?from=2026-11-23")).toEqual(["2026-11-30", "2026-11-23"]);
    expect(await weeks("?weekStart=2026-12-07")).toEqual([]);
    expect((await call(weeklyRoute.GET, "GET", "/api/weekly?weekStart=nope")).status).toBe(400);
  });

  it("PATCH로 goals[n].done을 바꾸면 응답에 반영된다", async () => {
    const plan = await createPlan({ goals: [{ text: "a" }, { text: "b" }] });
    const toggled = await call<WeeklyPlan>(weeklyPlanRoute.PATCH, "PATCH", `/api/weekly/${plan._id}`, {
      ...id(plan._id),
      body: { index: 1, done: true },
    });
    expect(toggled.status).toBe(200);
    expect(toggled.body.goals.map((g) => g.done)).toEqual([false, true]);
    expect(toggled.body.goals[1]._id).toBe(plan.goals[1]._id);

    const missing = await call(weeklyPlanRoute.PATCH, "PATCH", `/api/weekly/${plan._id}`, {
      ...id(plan._id),
      body: { index: 5, done: true },
    });
    expect(missing.status).toBe(400);
  });

  it("PUT은 보낸 필드만 바꾼다", async () => {
    const plan = await createPlan({ goals: [{ text: "a" }], memo: "메모" });
    const updated = await call<WeeklyPlan>(weeklyPlanRoute.PUT, "PUT", `/api/weekly/${plan._id}`, {
      ...id(plan._id),
      body: { retrospective: "계획보다 많이 했다" },
    });
    expect(updated.body).toMatchObject({ memo: "메모", retrospective: "계획보다 많이 했다" });
    expect(updated.body.goals.map((g) => g.text)).toEqual(["a"]);
  });

  it("DELETE는 할 일을 남기고 연결과 요일 배치를 끊는다", async () => {
    const plan = await createPlan();
    await createTodo({ weeklyPlanId: plan._id, dayOfWeek: 3 });
    const removed = await call(
      weeklyPlanRoute.DELETE,
      "DELETE",
      `/api/weekly/${plan._id}`,
      id(plan._id),
    );
    expect(removed.status).toBe(200);
    expect(await listTodos()).toMatchObject([{ weeklyPlanId: null, dayOfWeek: null }]);
  });
});

describe("/api/todos", () => {
  it("POST는 기본값을 채우고 컬럼 맨 끝에 놓는다", async () => {
    const first = await call<Todo>(todosRoute.POST, "POST", "/api/todos", {
      body: { title: "  이력서 쓰기  " },
    });
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({
      title: "이력서 쓰기",
      status: "todo",
      priority: "medium",
      dueDate: null,
      dayOfWeek: null,
      weeklyPlanId: null,
      goalId: null,
    });
    const second = await createTodo({ title: "두 번째" });
    expect(compareOrder(first.body.order, second.order)).toBe(-1);
  });

  it("제목이 없으면 400이고 저장되지 않는다", async () => {
    const response = await call(todosRoute.POST, "POST", "/api/todos", { body: { title: "" } });
    expect(response.status).toBe(400);
    expect(response.body.error).toBe("제목을 입력하세요");
    expect(await listTodos()).toEqual([]);
  });

  it("status, weeklyPlanId, goalId로 필터링한다", async () => {
    const goal = await createGoal();
    const plan = await createPlan();
    await createTodo({ title: "a", weeklyPlanId: plan._id });
    await createTodo({ title: "b", goalId: goal._id, status: "doing" });
    await createTodo({ title: "c" });
    const titles = async (query: string) => (await listTodos(query)).map((t) => t.title);

    expect(await titles("?status=doing")).toEqual(["b"]);
    expect(await titles(`?weeklyPlanId=${plan._id}`)).toEqual(["a"]);
    expect(await titles(`?goalId=${goal._id}`)).toEqual(["b"]);
    expect(await titles("")).toHaveLength(3);
    expect((await call(todosRoute.GET, "GET", "/api/todos?status=archived")).status).toBe(400);
  });

  it("PUT은 내용을 바꾸고 상태와 순서는 그대로 둔다", async () => {
    const goal = await createGoal();
    const todo = await createTodo({ status: "doing" });
    const updated = await call<Todo>(todoRoute.PUT, "PUT", `/api/todos/${todo._id}`, {
      ...id(todo._id),
      body: { title: "수정", priority: "high", dueDate: "2026-12-04", goalId: goal._id },
    });
    expect(updated.body).toMatchObject({
      title: "수정",
      priority: "high",
      dueDate: "2026-12-04T00:00:00.000Z",
      goalId: goal._id,
      status: "doing",
      order: todo.order,
    });
  });

  it("PATCH는 status와 order 문자열을 저장하고 GET은 order 사전순으로 반환한다", async () => {
    const a = await createTodo({ title: "a" });
    const b = await createTodo({ title: "b" });
    const c = await createTodo({ title: "c" });

    // c를 doing으로, 순서 없이 → 맨 끝
    const moved = await call<Todo>(todoRoute.PATCH, "PATCH", `/api/todos/${c._id}`, {
      ...id(c._id),
      body: { status: "doing" },
    });
    expect(moved.body.status).toBe("doing");

    // b를 a 앞으로: 대문자로 시작하는 키는 소문자 키보다 앞이다
    const reordered = await call<Todo>(todoRoute.PATCH, "PATCH", `/api/todos/${b._id}`, {
      ...id(b._id),
      body: { status: "todo", order: "Zz" },
    });
    expect(reordered.body.order).toBe("Zz");
    expect((await listTodos("?status=todo")).map((t) => t.title)).toEqual(["b", "a"]);
    expect((await listTodos("?status=todo"))[1].order).toBe(a.order);
  });

  it("PATCH로 요일과 주간 계획을 배치한다", async () => {
    const plan = await createPlan();
    const todo = await createTodo();
    const placed = await call<Todo>(todoRoute.PATCH, "PATCH", `/api/todos/${todo._id}`, {
      ...id(todo._id),
      body: { dayOfWeek: 3, weeklyPlanId: plan._id },
    });
    expect(placed.body).toMatchObject({ dayOfWeek: 3, weeklyPlanId: plan._id, order: todo.order });

    const invalid = await call(todoRoute.PATCH, "PATCH", `/api/todos/${todo._id}`, {
      ...id(todo._id),
      body: { dayOfWeek: 7 },
    });
    expect(invalid.status).toBe(400);
    expect(
      (await call(todoRoute.PATCH, "PATCH", `/api/todos/${todo._id}`, { ...id(todo._id), body: {} }))
        .status,
    ).toBe(400);
  });

  it("order 키가 임계값보다 길어지면 컬럼 전체를 재정규화한다", async () => {
    const a = await createTodo({ title: "a" });
    const b = await createTodo({ title: "b" });
    const c = await createTodo({ title: "c" });
    // a와 b 사이에 들어가는 아주 긴 키
    const longKey = a.order + "V".repeat(ORDER_KEY_MAX_LENGTH);
    expect(compareOrder(a.order, longKey)).toBe(-1);
    expect(compareOrder(longKey, b.order)).toBe(-1);

    const response = await call<Todo>(todoRoute.PATCH, "PATCH", `/api/todos/${c._id}`, {
      ...id(c._id),
      body: { order: longKey },
    });
    expect(response.headers.get("x-order-renormalized")).toBe("1");

    const column = await listTodos("?status=todo");
    expect(column.map((t) => t.title)).toEqual(["a", "c", "b"]);
    for (const todo of column) expect(todo.order.length).toBeLessThan(ORDER_KEY_MAX_LENGTH);
    expect(response.body.order).toBe(column[1].order);
  });

  it("DELETE", async () => {
    const todo = await createTodo();
    expect(
      (await call(todoRoute.DELETE, "DELETE", `/api/todos/${todo._id}`, id(todo._id))).status,
    ).toBe(200);
    expect(await listTodos()).toEqual([]);
    expect(
      (await call(todoRoute.DELETE, "DELETE", `/api/todos/${todo._id}`, id(todo._id))).status,
    ).toBe(404);
  });

  it("없는 주간 계획이나 목표에는 연결할 수 없다", async () => {
    const response = await call(todosRoute.POST, "POST", "/api/todos", {
      body: { title: "a", weeklyPlanId: UNKNOWN_ID },
    });
    expect(response.status).toBe(400);
    expect(response.body.error).toContain("주간 계획");
  });
});

describe("목표 진행률", () => {
  it("직접 연결된 할 일과 주간 계획을 통해 연결된 할 일의 완료율을 저장한다", async () => {
    const goal = await createGoal();
    const other = await createGoal("운동");
    const plan = await createPlan({ goalId: goal._id });

    const direct = await createTodo({ title: "직접", goalId: goal._id });
    await createTodo({ title: "계획 경유 1", weeklyPlanId: plan._id });
    await createTodo({ title: "계획 경유 2", weeklyPlanId: plan._id });
    // 직접 연결이 주간 계획의 연결보다 우선한다.
    await createTodo({ title: "다른 목표", weeklyPlanId: plan._id, goalId: other._id });
    await createTodo({ title: "연결 없음" });
    expect((await getGoal(goal._id)).progress).toBe(0);

    await call(todoRoute.PATCH, "PATCH", `/api/todos/${direct._id}`, {
      ...id(direct._id),
      body: { status: "done" },
    });
    expect((await getGoal(goal._id)).progress).toBe(33);
    expect((await getGoal(other._id)).progress).toBe(0);

    await call(todoRoute.DELETE, "DELETE", `/api/todos/${direct._id}`, id(direct._id));
    expect((await getGoal(goal._id)).progress).toBe(0);
  });
});

describe("보강", () => {
  it("GET /api/todos/[id]는 할 일을 반환한다", async () => {
    const todo = await createTodo({ title: "단건 조회" });
    const response = await call<Todo>(todoRoute.GET, "GET", `/api/todos/${todo._id}`, id(todo._id));
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ _id: todo._id, title: "단건 조회" });
  });

  it("목표를 삭제하면 주간 계획을 통해 속하게 된 목표의 진행률이 갱신된다", async () => {
    const deleted = await createGoal("지울 목표");
    const kept = await createGoal("남는 목표");
    const plan = await createPlan({ goalId: kept._id });
    await createTodo({ title: "완료", goalId: deleted._id, weeklyPlanId: plan._id, status: "done" });
    await createTodo({ title: "미완료", weeklyPlanId: plan._id });
    expect((await getGoal(kept._id)).progress).toBe(0);

    await call(goalRoute.DELETE, "DELETE", `/api/goals/${deleted._id}`, id(deleted._id));
    expect((await getGoal(kept._id)).progress).toBe(50);
  });
});

describe("오류 처리", () => {
  it("잘못된 ObjectId는 400", async () => {
    const calls = [
      call(goalRoute.GET, "GET", "/api/goals/nope", id("nope")),
      call(goalRoute.DELETE, "DELETE", "/api/goals/nope", id("nope")),
      call(weeklyPlanRoute.GET, "GET", "/api/weekly/nope", id("nope")),
      call(todoRoute.GET, "GET", "/api/todos/nope", id("nope")),
      call(todoRoute.PATCH, "PATCH", "/api/todos/nope", { ...id("nope"), body: { status: "done" } }),
      call(todosRoute.GET, "GET", "/api/todos?goalId=nope"),
      call(todosRoute.POST, "POST", "/api/todos", { body: { title: "a", goalId: "nope" } }),
    ];
    for (const response of await Promise.all(calls)) {
      expect(response.status).toBe(400);
      expect(response.body.error).toBeTruthy();
    }
  });

  it("없는 문서는 404", async () => {
    for (const [handler, path] of [
      [goalRoute.GET, "goals"],
      [weeklyPlanRoute.GET, "weekly"],
      [todoRoute.GET, "todos"],
    ] as const) {
      const response = await call(handler, "GET", `/api/${path}/${UNKNOWN_ID}`, id(UNKNOWN_ID));
      expect(response.status).toBe(404);
    }
  });

  it("JSON이 아닌 본문은 400", async () => {
    const request = new NextRequest("http://localhost/api/goals", {
      method: "POST",
      headers: { cookie: login.cookie },
      body: "{",
    });
    const response = await goalsRoute.POST(request, { params: Promise.resolve({}) });
    expect(response.status).toBe(400);
  });

  it("스키마에 없는 status는 모델에서도 거부한다", async () => {
    await expect(
      login.as(() => TodoModel.create({ title: "x", order: "a0", status: "archived" as never })),
    ).rejects.toThrow();
  });

  it("DB에 연결할 수 없으면 500", async () => {
    const cache = globalThis as { __mongoose?: unknown };
    const uri = process.env.MONGODB_URI;
    await mongoose.disconnect();
    delete cache.__mongoose;
    // 아무것도 듣고 있지 않은 포트
    process.env.MONGODB_URI = "mongodb://127.0.0.1:9/unreachable";
    process.env.MONGODB_TIMEOUT_MS = "500";
    try {
      const response = await call(goalsRoute.GET, "GET", "/api/goals");
      expect(response.status).toBe(500);
      expect(response.body.error).toBe("데이터베이스에 연결하지 못했습니다");
    } finally {
      process.env.MONGODB_URI = uri;
      delete process.env.MONGODB_TIMEOUT_MS;
      delete cache.__mongoose;
      await mongoose.disconnect();
      await connectDb();
    }
  });
});
