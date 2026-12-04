import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OAUTH_STATE_COOKIE, SESSION_COOKIE } from "@/lib/authCookies";
import { assignOrphanData } from "@/lib/migrations";
import { Goal as GoalModel } from "@/models/Goal";
import { Session } from "@/models/Session";
import { Todo as TodoModel } from "@/models/Todo";
import { User } from "@/models/User";
import { WeeklyPlan as WeeklyPlanModel } from "@/models/WeeklyPlan";
import { loginAs, type TestLogin } from "@/test/auth";
import type { Goal, Todo, WeeklyPlan } from "@/types";
import * as githubRoute from "../auth/github/route";
import * as callbackRoute from "../auth/github/callback/route";
import * as logoutRoute from "../auth/logout/route";
import * as meRoute from "./auth/me/route";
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

/** 핸들러를 직접 호출한다. cookie가 없으면 로그인하지 않은 요청이다. */
async function call<T = { error: string }>(
  handler: unknown,
  method: string,
  url: string,
  options: { cookie?: string; params?: Record<string, string>; body?: unknown } = {},
) {
  const request = new NextRequest(`http://localhost${url}`, {
    method,
    headers: options.cookie ? { cookie: options.cookie } : undefined,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const response = await (handler as Handler)(request, {
    params: Promise.resolve((options.params ?? {}) as never),
  });
  return { status: response.status, body: (await response.json()) as T };
}

const ANY_ID = "64b000000000000000000000";

describe("로그인하지 않은 요청", () => {
  const endpoints: [method: string, handler: unknown, url: string, params?: Record<string, string>][] = [
    ["GET", todosRoute.GET, "/api/todos"],
    ["POST", todosRoute.POST, "/api/todos"],
    ["GET", todoRoute.GET, `/api/todos/${ANY_ID}`, { id: ANY_ID }],
    ["PUT", todoRoute.PUT, `/api/todos/${ANY_ID}`, { id: ANY_ID }],
    ["PATCH", todoRoute.PATCH, `/api/todos/${ANY_ID}`, { id: ANY_ID }],
    ["DELETE", todoRoute.DELETE, `/api/todos/${ANY_ID}`, { id: ANY_ID }],
    ["GET", goalsRoute.GET, "/api/goals"],
    ["POST", goalsRoute.POST, "/api/goals"],
    ["GET", goalRoute.GET, `/api/goals/${ANY_ID}`, { id: ANY_ID }],
    ["PUT", goalRoute.PUT, `/api/goals/${ANY_ID}`, { id: ANY_ID }],
    ["DELETE", goalRoute.DELETE, `/api/goals/${ANY_ID}`, { id: ANY_ID }],
    ["GET", weeklyRoute.GET, "/api/weekly"],
    ["POST", weeklyRoute.POST, "/api/weekly"],
    ["GET", weeklyPlanRoute.GET, `/api/weekly/${ANY_ID}`, { id: ANY_ID }],
    ["PUT", weeklyPlanRoute.PUT, `/api/weekly/${ANY_ID}`, { id: ANY_ID }],
    ["PATCH", weeklyPlanRoute.PATCH, `/api/weekly/${ANY_ID}`, { id: ANY_ID }],
    ["DELETE", weeklyPlanRoute.DELETE, `/api/weekly/${ANY_ID}`, { id: ANY_ID }],
    ["GET", meRoute.GET, "/api/auth/me"],
  ];

  it.each(endpoints.map(([method, handler, url, params]) => ({ method, handler, url, params })))(
    "$method $url → 401",
    async ({ method, handler, url, params }) => {
    const body = method === "GET" || method === "DELETE" ? undefined : { title: "x" };
    const response = await call(handler, method, url, { params, body });
    expect(response.status).toBe(401);
    expect(response.body.error).toBe("로그인이 필요합니다");
    },
  );

  it("무효한 세션 토큰은 401이고 아무것도 만들지 않는다", async () => {
    const response = await call(todosRoute.POST, "POST", "/api/todos", {
      cookie: `${SESSION_COOKIE}=not-a-real-token`,
      body: { title: "x" },
    });
    expect(response.status).toBe(401);
    expect(await TodoModel.collection.countDocuments()).toBe(0);
  });

  it("만료된 세션은 401", async () => {
    const login = await loginAs();
    await Session.updateMany({}, { expiresAt: new Date(Date.now() - 1000) });
    const response = await call(todosRoute.GET, "GET", "/api/todos", { cookie: login.cookie });
    expect(response.status).toBe(401);
  });
});

describe("사용자별 격리", () => {
  let alice: TestLogin;
  let bob: TestLogin;

  beforeEach(async () => {
    alice = await loginAs(1, "alice");
    bob = await loginAs(2, "bob");
  });

  const createTodo = async (login: TestLogin, title: string) =>
    (await call<Todo>(todosRoute.POST, "POST", "/api/todos", { cookie: login.cookie, body: { title } }))
      .body;

  it("할 일 목록에는 본인의 할 일만 나온다", async () => {
    await createTodo(alice, "alice의 할 일");
    await createTodo(bob, "bob의 할 일");
    const aliceList = await call<Todo[]>(todosRoute.GET, "GET", "/api/todos", { cookie: alice.cookie });
    const bobList = await call<Todo[]>(todosRoute.GET, "GET", "/api/todos", { cookie: bob.cookie });
    expect(aliceList.body.map((t) => t.title)).toEqual(["alice의 할 일"]);
    expect(bobList.body.map((t) => t.title)).toEqual(["bob의 할 일"]);
  });

  it("새 할 일의 userId는 로그인 사용자이고 본문의 userId는 무시한다", async () => {
    const response = await call<Todo & { userId: string }>(todosRoute.POST, "POST", "/api/todos", {
      cookie: bob.cookie,
      body: { title: "x", userId: alice.user.id.toString() },
    });
    expect(response.status).toBe(201);
    expect(response.body.userId).toBe(bob.user.id.toString());
  });

  it("다른 사용자의 할 일은 조회·수정·이동·삭제할 수 없고(404) 원본은 그대로다", async () => {
    const todo = await createTodo(alice, "alice의 할 일");
    const options = { cookie: bob.cookie, params: { id: todo._id } };
    const url = `/api/todos/${todo._id}`;

    expect((await call(todoRoute.GET, "GET", url, options)).status).toBe(404);
    expect(
      (await call(todoRoute.PUT, "PUT", url, { ...options, body: { title: "탈취" } })).status,
    ).toBe(404);
    expect(
      (await call(todoRoute.PATCH, "PATCH", url, { ...options, body: { status: "done" } })).status,
    ).toBe(404);
    expect((await call(todoRoute.DELETE, "DELETE", url, options)).status).toBe(404);

    const after = await call<Todo>(todoRoute.GET, "GET", url, {
      cookie: alice.cookie,
      params: { id: todo._id },
    });
    expect(after.status).toBe(200);
    expect(after.body).toMatchObject({ title: "alice의 할 일", status: "todo" });
  });

  it("본인의 할 일은 조회·수정·삭제할 수 있다", async () => {
    const todo = await createTodo(alice, "처음");
    const options = { cookie: alice.cookie, params: { id: todo._id } };
    const url = `/api/todos/${todo._id}`;
    expect((await call(todoRoute.PUT, "PUT", url, { ...options, body: { title: "수정" } })).status).toBe(
      200,
    );
    expect((await call<Todo>(todoRoute.GET, "GET", url, options)).body.title).toBe("수정");
    expect((await call(todoRoute.DELETE, "DELETE", url, options)).status).toBe(200);
    expect((await call(todoRoute.GET, "GET", url, options)).status).toBe(404);
  });

  it("다른 사용자의 주간 계획·목표에 할 일을 연결할 수 없다", async () => {
    const plan = await call<WeeklyPlan>(weeklyRoute.POST, "POST", "/api/weekly", {
      cookie: alice.cookie,
      body: { weekStart: "2026-11-30" },
    });
    const response = await call(todosRoute.POST, "POST", "/api/todos", {
      cookie: bob.cookie,
      body: { title: "x", weeklyPlanId: plan.body._id },
    });
    expect(response.status).toBe(400);
  });

  it("목표와 주간 계획도 사용자별이고, 같은 주의 계획을 각자 만들 수 있다", async () => {
    const goal = await call<Goal>(goalsRoute.POST, "POST", "/api/goals", {
      cookie: alice.cookie,
      body: { title: "alice의 목표" },
    });
    const alicePlan = await call<WeeklyPlan>(weeklyRoute.POST, "POST", "/api/weekly", {
      cookie: alice.cookie,
      body: { weekStart: "2026-11-30" },
    });
    const bobPlan = await call<WeeklyPlan>(weeklyRoute.POST, "POST", "/api/weekly", {
      cookie: bob.cookie,
      body: { weekStart: "2026-11-30" },
    });
    expect(alicePlan.status).toBe(201);
    expect(bobPlan.status).toBe(201);

    expect((await call<Goal[]>(goalsRoute.GET, "GET", "/api/goals", { cookie: bob.cookie })).body).toEqual(
      [],
    );
    const goalOptions = { cookie: bob.cookie, params: { id: goal.body._id } };
    expect((await call(goalRoute.GET, "GET", `/api/goals/${goal.body._id}`, goalOptions)).status).toBe(404);
    expect(
      (await call(goalRoute.DELETE, "DELETE", `/api/goals/${goal.body._id}`, goalOptions)).status,
    ).toBe(404);

    const bobWeeks = await call<WeeklyPlan[]>(weeklyRoute.GET, "GET", "/api/weekly", { cookie: bob.cookie });
    expect(bobWeeks.body.map((p) => p._id)).toEqual([bobPlan.body._id]);
    const planOptions = { cookie: bob.cookie, params: { id: alicePlan.body._id } };
    expect(
      (await call(weeklyPlanRoute.PUT, "PUT", `/api/weekly/${alicePlan.body._id}`, {
        ...planOptions,
        body: { memo: "탈취" },
      })).status,
    ).toBe(404);
  });
});

describe("사용자 컨텍스트 밖의 모델 접근 (fail-closed)", () => {
  it("쿼리, 저장, bulkWrite, aggregate가 모두 오류를 던진다", async () => {
    const message = /컨텍스트 밖/;
    await expect(TodoModel.find()).rejects.toThrow(message);
    await expect(TodoModel.findById(ANY_ID)).rejects.toThrow(message);
    await expect(TodoModel.countDocuments()).rejects.toThrow(message);
    await expect(TodoModel.updateMany({}, { title: "x" })).rejects.toThrow(message);
    await expect(TodoModel.deleteMany({})).rejects.toThrow(message);
    await expect(TodoModel.create({ title: "x", order: "a0" })).rejects.toThrow(message);
    await expect(
      TodoModel.bulkWrite([{ updateOne: { filter: {}, update: { $set: { title: "x" } } } }]),
    ).rejects.toThrow(message);
    await expect(TodoModel.aggregate([{ $match: {} }])).rejects.toThrow(message);
    await expect(GoalModel.find()).rejects.toThrow(message);
    await expect(WeeklyPlanModel.find()).rejects.toThrow(message);
    await expect(TodoModel.estimatedDocumentCount()).rejects.toThrow();
  });

  it("bulkWrite와 aggregate도 로그인 사용자의 문서로 제한된다", async () => {
    const alice = await loginAs(1, "alice");
    const bob = await loginAs(2, "bob");
    const todo = await alice.as(() => TodoModel.create({ title: "alice", order: "a0" }));

    await bob.as(() =>
      TodoModel.bulkWrite([
        { updateOne: { filter: { _id: todo._id }, update: { $set: { title: "탈취" } } } },
      ]),
    );
    expect(await bob.as(() => TodoModel.aggregate([{ $count: "n" }]))).toEqual([]);
    const saved = await alice.as(() => TodoModel.findById(todo._id).lean());
    expect(saved?.title).toBe("alice");
  });
});

// ── GitHub OAuth ────────────────────────────────────────────

function oauthRequest(url: string, cookies: Record<string, string> = {}) {
  const cookie = Object.entries(cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
  return new NextRequest(`http://localhost:3000${url}`, {
    headers: cookie ? { cookie } : undefined,
  });
}

/** GitHub의 토큰 교환과 /user 응답을 흉내 낸다. */
function mockGithub(profile: { id: number; login: string; avatar_url: string }) {
  const fetchMock = vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    if (url === "https://github.com/login/oauth/access_token") {
      return Response.json({ access_token: "gho_test", token_type: "bearer", scope: "read:user" });
    }
    if (url === "https://api.github.com/user") return Response.json(profile);
    return new Response("not found", { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("GET /auth/github", () => {
  beforeEach(() => {
    vi.stubEnv("GITHUB_CLIENT_ID", "test-client-id");
    vi.stubEnv("GITHUB_CLIENT_SECRET", "test-client-secret");
    vi.stubEnv("APP_URL", "");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("state 쿠키를 저장하고 GitHub 인가 페이지로 302 리다이렉트한다", async () => {
    const response = githubRoute.GET(oauthRequest("/auth/github"));
    expect(response.status).toBe(302);
    const location = new URL(response.headers.get("location")!);
    expect(location.origin + location.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(location.searchParams.get("client_id")).toBe("test-client-id");
    expect(location.searchParams.get("redirect_uri")).toBe(
      "http://localhost:3000/auth/github/callback",
    );
    expect(location.searchParams.get("scope")).toBe("read:user");
    expect(location.searchParams.has("client_secret")).toBe(false);

    const state = response.cookies.get(OAUTH_STATE_COOKIE);
    expect(state?.value).toBe(location.searchParams.get("state"));
    expect(state?.value.length).toBeGreaterThanOrEqual(20);
    expect(state).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/auth/github" });
  });

  it("APP_URL이 있으면 그 주소로 callback URL을 만든다", async () => {
    vi.stubEnv("APP_URL", "https://todo.example.com/");
    const location = new URL(githubRoute.GET(oauthRequest("/auth/github")).headers.get("location")!);
    expect(location.searchParams.get("redirect_uri")).toBe(
      "https://todo.example.com/auth/github/callback",
    );
  });

  it("CLIENT_ID/SECRET이 없으면 로그인 화면에 설정 오류를 안내한다", async () => {
    vi.stubEnv("GITHUB_CLIENT_SECRET", "");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = githubRoute.GET(oauthRequest("/auth/github"));
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("http://localhost:3000/login?error=config");
  });
});

describe("GET /auth/github/callback", () => {
  const PROFILE = { id: 4242, login: "octocat", avatar_url: "https://avatars.githubusercontent.com/u/4242" };

  beforeEach(() => {
    vi.stubEnv("GITHUB_CLIENT_ID", "test-client-id");
    vi.stubEnv("GITHUB_CLIENT_SECRET", "test-client-secret");
    vi.stubEnv("APP_URL", "");
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const callback = (query: string, cookies: Record<string, string>) =>
    callbackRoute.GET(oauthRequest(`/auth/github/callback?${query}`, cookies));

  it.each([
    ["state 쿠키 없음", "code=abc&state=s1", {}],
    ["state 불일치", "code=abc&state=s1", { [OAUTH_STATE_COOKIE]: "s2" }],
    ["state 파라미터 없음", "code=abc", { [OAUTH_STATE_COOKIE]: "s1" }],
    ["code 없음", "state=s1", { [OAUTH_STATE_COOKIE]: "s1" }],
  ])("%s → 세션 없이 /login?error=state", async (_name, query, cookies) => {
    const fetchMock = mockGithub(PROFILE);
    const response = await callback(query, cookies);
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("http://localhost:3000/login?error=state");
    expect(response.cookies.get(SESSION_COOKIE)).toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await Session.countDocuments()).toBe(0);
  });

  it("사용자가 GitHub에서 거부하면 /login?error=denied", async () => {
    const response = await callback("error=access_denied&state=s1", { [OAUTH_STATE_COOKIE]: "s1" });
    expect(response.headers.get("location")).toBe("http://localhost:3000/login?error=denied");
  });

  it("정상 콜백은 username과 avatar_url을 저장하고 세션 쿠키를 설정한 뒤 /로 보낸다", async () => {
    const fetchMock = mockGithub(PROFILE);
    const response = await callback("code=abc&state=s1", { [OAUTH_STATE_COOKIE]: "s1" });

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("http://localhost:3000/");

    // 토큰 교환 요청에 code와 환경 변수의 client 정보가 들어간다.
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({
      client_id: "test-client-id",
      client_secret: "test-client-secret",
      code: "abc",
      redirect_uri: "http://localhost:3000/auth/github/callback",
    });

    const users = await User.find().lean();
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ githubId: 4242, username: "octocat", avatarUrl: PROFILE.avatar_url });

    const session = response.cookies.get(SESSION_COOKIE);
    expect(session).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
    expect(await Session.countDocuments({ userId: users[0]._id })).toBe(1);
    // 일회용 state 쿠키는 지운다.
    expect(response.cookies.get(OAUTH_STATE_COOKIE)?.value).toBe("");

    // 받은 세션 쿠키로 API에 접근할 수 있다.
    const me = await call<{ username: string; avatarUrl: string }>(meRoute.GET, "GET", "/api/auth/me", {
      cookie: `${SESSION_COOKIE}=${session!.value}`,
    });
    expect(me).toEqual({ status: 200, body: { username: "octocat", avatarUrl: PROFILE.avatar_url } });
  });

  it("다시 로그인하면 같은 사용자 문서의 username과 avatar_url을 갱신한다", async () => {
    mockGithub(PROFILE);
    await callback("code=abc&state=s1", { [OAUTH_STATE_COOKIE]: "s1" });
    mockGithub({ ...PROFILE, login: "octocat-renamed", avatar_url: "https://avatars.githubusercontent.com/u/4242?v=2" });
    await callback("code=def&state=s2", { [OAUTH_STATE_COOKIE]: "s2" });

    const users = await User.find().lean();
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({
      githubId: 4242,
      username: "octocat-renamed",
      avatarUrl: "https://avatars.githubusercontent.com/u/4242?v=2",
    });
  });

  it("GitHub가 토큰 교환을 거부하면 세션 없이 /login?error=github", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ error: "bad_verification_code" })),
    );
    const response = await callback("code=expired&state=s1", { [OAUTH_STATE_COOKIE]: "s1" });
    expect(response.headers.get("location")).toBe("http://localhost:3000/login?error=github");
    expect(response.cookies.get(SESSION_COOKIE)).toBeUndefined();
    expect(await User.countDocuments()).toBe(0);
    expect(await Session.countDocuments()).toBe(0);
  });

  it("첫 번째 사용자의 첫 로그인은 로그인 도입 전 데이터를 귀속시키고, 두 번째 사용자는 아니다", async () => {
    await TodoModel.collection.insertOne({ title: "예전 할 일", status: "todo", order: "a0" });
    mockGithub(PROFILE);
    const first = await callback("code=abc&state=s1", { [OAUTH_STATE_COOKIE]: "s1" });
    const firstCookie = `${SESSION_COOKIE}=${first.cookies.get(SESSION_COOKIE)!.value}`;
    const list = await call<Todo[]>(todosRoute.GET, "GET", "/api/todos", { cookie: firstCookie });
    expect(list.body.map((t) => t.title)).toEqual(["예전 할 일"]);

    await TodoModel.collection.insertOne({ title: "또 다른 예전 할 일", status: "todo", order: "a1" });
    mockGithub({ id: 7, login: "second", avatar_url: "" });
    const second = await callback("code=x&state=s2", { [OAUTH_STATE_COOKIE]: "s2" });
    const secondCookie = `${SESSION_COOKIE}=${second.cookies.get(SESSION_COOKIE)!.value}`;
    const secondList = await call<Todo[]>(todosRoute.GET, "GET", "/api/todos", { cookie: secondCookie });
    expect(secondList.body).toEqual([]);
    expect(await TodoModel.collection.countDocuments({ userId: null })).toBe(1);
  });
});

describe("POST /auth/logout", () => {
  it("DB의 세션을 지우고 쿠키를 만료시키며, 같은 쿠키로는 더 이상 접근할 수 없다", async () => {
    const login = await loginAs();
    const other = await loginAs(2);
    expect((await call(todosRoute.GET, "GET", "/api/todos", { cookie: login.cookie })).status).toBe(200);

    const request = new NextRequest("http://localhost:3000/auth/logout", {
      method: "POST",
      headers: { cookie: login.cookie },
    });
    const response = await logoutRoute.POST(request);

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("http://localhost:3000/login");
    const cleared = response.cookies.get(SESSION_COOKIE);
    expect(cleared?.value).toBe("");
    expect(cleared?.maxAge).toBe(0);
    expect(await Session.countDocuments({ userId: login.user.id })).toBe(0);
    // 다른 사용자의 세션은 남는다.
    expect(await Session.countDocuments({ userId: other.user.id })).toBe(1);

    expect((await call(todosRoute.GET, "GET", "/api/todos", { cookie: login.cookie })).status).toBe(401);
  });

  it("쿠키 없이 호출해도 로그인 화면으로 보낸다", async () => {
    const response = await logoutRoute.POST(
      new NextRequest("http://localhost:3000/auth/logout", { method: "POST" }),
    );
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("http://localhost:3000/login");
  });
});

describe("assignOrphanData (마이그레이션)", () => {
  it("소유자 없는 문서만 귀속시키고, 예전 weekStart 고유 인덱스를 지우며, 다시 실행해도 같다", async () => {
    const owner = await loginAs(1, "owner");
    const other = await loginAs(2, "other");
    // 로그인 도입 전 상태: userId 없는 문서와 전역 weekStart 고유 인덱스
    await WeeklyPlanModel.collection.createIndex({ weekStart: 1 }, { unique: true, name: "weekStart_1" });
    await TodoModel.collection.insertMany([
      { title: "예전 1", status: "todo", order: "a0" },
      { title: "예전 2", status: "done", order: "a1" },
    ]);
    await GoalModel.collection.insertOne({ title: "예전 목표", description: "", progress: 0 });
    await WeeklyPlanModel.collection.insertOne({
      weekStart: new Date("2026-11-30"),
      goals: [],
      memo: "",
      retrospective: "",
      goalId: null,
    });
    const othersTodo = await other.as(() => TodoModel.create({ title: "other의 할 일", order: "a0" }));

    expect(await assignOrphanData(owner.user.id)).toEqual({ todos: 2, goals: 1, weeklyPlans: 1 });
    expect(await assignOrphanData(owner.user.id)).toEqual({ todos: 0, goals: 0, weeklyPlans: 0 });

    const ownerTitles = await owner.as(() => TodoModel.find().sort({ order: 1 }).lean());
    expect(ownerTitles.map((t) => t.title)).toEqual(["예전 1", "예전 2"]);
    expect(await owner.as(() => GoalModel.countDocuments())).toBe(1);
    expect(await owner.as(() => WeeklyPlanModel.countDocuments())).toBe(1);
    const untouched = await other.as(() => TodoModel.findById(othersTodo._id).lean());
    expect(untouched?.userId.toString()).toBe(other.user.id.toString());

    const indexes = await WeeklyPlanModel.collection.indexes();
    expect(indexes.map((i) => i.name)).not.toContain("weekStart_1");
    // 이제 다른 사용자도 같은 주의 계획을 만들 수 있다.
    const plan = await call<WeeklyPlan>(weeklyRoute.POST, "POST", "/api/weekly", {
      cookie: other.cookie,
      body: { weekStart: "2026-11-30" },
    });
    expect(plan.status).toBe(201);
  });
});

describe("소유자 보호", () => {
  it("update로 userId를 바꿀 수 없고, replace는 거부된다", async () => {
    const alice = await loginAs(1, "alice");
    const bob = await loginAs(2, "bob");
    const todo = await alice.as(() => TodoModel.create({ title: "alice", order: "a0" }));
    await alice.as(() => TodoModel.updateOne({ _id: todo._id }, { $set: { userId: bob.user.id } }));
    const saved = await TodoModel.collection.findOne({ _id: todo._id });
    expect(saved?.userId.toString()).toBe(alice.user.id.toString());
    await expect(
      alice.as(() => TodoModel.replaceOne({ _id: todo._id }, { title: "x", order: "a0" })),
    ).rejects.toThrow(/교체/);
  });
});
