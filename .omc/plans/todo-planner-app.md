# 할일 + 계획 관리 앱 구현 계획

- **상태:** 폐기 (2026-12-01). 사용자가 작성한 `docs/PLAN.md`가 기준 계획이며, 구현은 그 문서를 따랐다. 이 문서는 참고용으로만 남긴다.
- **작성일:** 2026-12-01
- **근거 문서:** `docs/PRD.md`
- **확정된 결정:** Next.js + TypeScript, MongoDB (사용자 답변)

## 1. 요구사항 요약

단기 실행(할 일)과 주간 계획, 1년 목표를 하나의 구조로 연결한다 (`docs/PRD.md:4-6`).
핵심 연결은 **할 일 → 주간 계획 → 1년 목표** (`docs/PRD.md:47-48`).

| 범위 | 내용 | PRD 근거 |
| --- | --- | --- |
| P0 | 할 일 생성/수정/삭제, 상태(todo/doing/done), 드래그앤드랍 상태 이동 | `docs/PRD.md:33-36` |
| P0 | 이번 주 목표(최대 5개), 요일별 할 일 배치, 주간 메모 | `docs/PRD.md:38-41` |
| P0 | 1년 목표 + 목표별 설명 | `docs/PRD.md:43-45` |
| P1 | 우선순위, 마감일, 주간 진행률(%), 목표별 진행률, 주간 회고 | `docs/PRD.md:54-58` |

현재 저장소에는 `docs/PRD.md`만 내용이 있고 `docs/PLAN.md`, `docs/CLAUDE.md`는 빈 파일이며 코드는 없다 (그린필드).

### 이 계획이 둔 가정 (승인 시 함께 확인 필요)

1. **로그인 없음, 단일 사용자.** PRD에 인증 요구가 없다. 모든 문서에 `ownerId` 필드를 두지 않되, 데이터 접근을 `src/server/` 한 계층으로 모아 나중에 추가 가능하게 한다.
2. **한 주는 월요일 시작**, 기준 시간대는 Asia/Seoul.
3. **주간 목표 상한은 5개** ("최대 3~5개"를 하드 상한 5로 해석, `docs/PRD.md:39`).
4. **3년 목표는 범위 밖.** 목적 문단에만 언급되고(`docs/PRD.md:5`) 기능 요구사항에는 없다.
5. MongoDB는 로컬 개발 시 Docker 또는 Atlas 무료 클러스터 중 하나를 `MONGODB_URI`로 연결한다.

## 2. 기술 구성

| 영역 | 선택 | 이유 |
| --- | --- | --- |
| 프레임워크 | Next.js (App Router) + TypeScript strict | 사용자 결정 |
| DB | MongoDB + Mongoose | 사용자 결정. 스키마 검증과 참조(populate)가 3단계 연결 구조에 필요 |
| 변경 처리 | Server Actions + Zod 입력 검증 | 별도 REST 계층 없이 폼/드래그 변경 처리 |
| 드래그앤드랍 | `@dnd-kit/core`, `@dnd-kit/sortable` | 키보드 접근성 지원, 칸반 + 요일 그리드 양쪽에 재사용 |
| 스타일 | Tailwind CSS | create-next-app 기본 제공 |
| 테스트 | Vitest + `mongodb-memory-server`, Playwright | DB 포함 단위/통합 테스트, 드래그 흐름 e2e |

## 3. 데이터 모델

```
Goal (1년 목표)
  title: string (필수, 1~100자)
  description: string
  year: number
  createdAt, updatedAt

WeeklyPlan (주간 계획) — weekStart에 unique 인덱스
  weekStart: Date (해당 주 월요일 00:00 KST)
  memo: string
  retrospective: string            // P1
  weeklyGoals: [                   // 내장 배열, 최대 5개
    { _id, title: string, goalId: ObjectId -> Goal }
  ]

Task (할 일) — { weeklyPlanId, status, order } 복합 인덱스
  title: string (필수, 1~200자)
  description: string
  status: 'todo' | 'doing' | 'done'
  order: number                    // 컬럼 내 정렬
  weeklyPlanId: ObjectId -> WeeklyPlan
  weeklyGoalId: ObjectId | null    // WeeklyPlan.weeklyGoals._id
  dayOfWeek: 0..6 | null           // 0 = 월요일, null = 미배치
  priority: 'high' | 'medium' | 'low' | null   // P1
  dueDate: Date | null                          // P1
  completedAt: Date | null
```

연결 경로: `Task.weeklyGoalId` → `WeeklyPlan.weeklyGoals[].goalId` → `Goal`.
주간 목표를 내장 배열로 둔 이유: 항상 주간 계획과 함께 읽고, 개수가 5개 이하로 고정되어 있다.

## 4. 구현 단계

### 0단계 — 프로젝트 기반

- `create-next-app`으로 프로젝트 생성 (TypeScript, App Router, Tailwind, ESLint, `src/` 디렉터리)
- `src/lib/db.ts` — Mongoose 연결 싱글턴 (개발 모드 핫리로드 시 연결 중복 방지를 위해 `globalThis` 캐시)
- `.env.example` — `MONGODB_URI`
- `docker-compose.yml` — 로컬 MongoDB
- `vitest.config.ts`, `playwright.config.ts`
- `docs/CLAUDE.md` — 실행/테스트 명령과 디렉터리 규칙 기록

### 1단계 — 도메인 계층 (UI 없이 테스트 가능)

- `src/models/Goal.ts`, `src/models/WeeklyPlan.ts`, `src/models/Task.ts`
- `src/lib/week.ts` — `getWeekStart(date)`, `getWeekDays(weekStart)` (KST 기준 월요일 계산)
- `src/lib/schemas.ts` — Zod 입력 스키마
- `src/server/goals.ts`, `src/server/weeklyPlans.ts`, `src/server/tasks.ts` — 조회/변경 함수
  - `getOrCreateWeeklyPlan(weekStart)` — upsert로 중복 생성 방지
  - `addWeeklyGoal` — 6번째 추가 시 오류 반환
  - `moveTask(taskId, { status, order, dayOfWeek })` — `done` 진입 시 `completedAt` 기록, 이탈 시 해제
  - `deleteGoal` — 연결된 주간 목표가 있으면 거부
- `src/server/*.test.ts` — 위 규칙 단위 테스트

### 2단계 — 1년 목표 화면

- `src/app/goals/page.tsx` — 목록, 생성, 수정, 삭제
- `src/app/goals/actions.ts` — Server Actions
- `src/components/GoalForm.tsx`

### 3단계 — 주간 계획 화면

- `src/app/week/[weekStart]/page.tsx` — 주간 목표, 요일별 7열 그리드, 주간 메모
- `src/app/week/page.tsx` — 이번 주로 리다이렉트
- `src/components/WeeklyGoalList.tsx` — 1년 목표 선택 드롭다운 포함, 5개 도달 시 추가 버튼 비활성화
- `src/components/WeekGrid.tsx` — 할 일을 요일 칸으로 드래그 배치
- `src/components/WeeklyMemo.tsx` — 입력 후 포커스 이탈 시 저장

### 4단계 — 대시보드 + 칸반

- `src/app/page.tsx` — 이번 주 목표 요약 + todo/doing/done 3열 칸반
- `src/components/KanbanBoard.tsx`, `KanbanColumn.tsx`, `TaskCard.tsx`
- `src/components/TaskDialog.tsx` — 생성/수정 (제목, 설명, 주간 목표 연결, 요일)
- 드래그 시 낙관적 업데이트(`useOptimistic`) 후 서버 실패 시 원위치 복구
- 1년 목표가 0개일 때 대시보드가 목표 작성으로 안내 (최초 사용 흐름, `docs/PRD.md:16-18`)

### 5단계 — P1

- `src/lib/progress.ts` — `weeklyProgress(tasks)`, `goalProgress(goalId)` = done 수 / 전체 수, 할 일 0개면 0%
- 대시보드·주간 화면에 주간 진행률, 목표 화면에 목표별 진행률 표시
- `TaskDialog`에 우선순위·마감일 추가, `TaskCard`에 배지 표시
- 주간 화면에 회고 입력란 추가

### 6단계 — 마감

- 빈 상태·오류 상태 화면, `loading.tsx`/`error.tsx`
- Playwright e2e 시나리오
- `README.md` — 설치·실행 방법

## 5. 인수 기준

**P0**

- [ ] 할 일을 생성하면 새로고침 후에도 todo 열에 남아 있다
- [ ] 할 일 제목을 수정하면 변경 내용이 저장되고, 삭제하면 목록에서 사라진다
- [ ] 빈 제목으로 생성하면 저장되지 않고 오류 메시지가 표시된다
- [ ] 카드를 todo → doing → done으로 드래그하면 새로고침 후에도 이동한 열에 있다
- [ ] 키보드만으로(Space, 방향키) 카드의 열을 옮길 수 있다
- [ ] 주간 목표 5개가 있는 상태에서 6번째 추가는 UI에서 막히고 서버 함수도 오류를 반환한다
- [ ] 할 일을 요일 칸에 배치하면 해당 요일에 표시되고 새로고침 후에도 유지된다
- [ ] 주간 메모가 저장되어 새로고침 후에도 표시된다
- [ ] 1년 목표를 제목·설명과 함께 생성/수정/삭제할 수 있다
- [ ] 할 일 상세에서 연결된 주간 목표와 그 상위 1년 목표 제목이 함께 보인다
- [ ] 같은 주에 대해 `getOrCreateWeeklyPlan`을 동시에 2번 호출해도 문서는 1개만 생긴다
- [ ] 일요일 23:59 KST와 월요일 00:00 KST가 서로 다른 주로 계산된다

**P1**

- [ ] 할 일 4개 중 1개가 done이면 주간 진행률이 25%로 표시되고, 하나를 더 done으로 옮기면 새로고침 없이 50%가 된다
- [ ] 목표별 진행률이 해당 목표에 연결된 할 일 기준으로 계산된다
- [ ] 우선순위와 마감일을 설정하면 카드에 표시된다
- [ ] 주간 회고가 저장된다

**품질 게이트**

- [ ] `npm run build`, `npm run lint`, `npx tsc --noEmit` 오류 0건
- [ ] `npm test` 전체 통과
- [ ] `npx playwright test` 전체 통과

## 6. 위험과 대응

| 위험 | 대응 |
| --- | --- |
| 개발 모드 핫리로드로 Mongoose 연결·모델이 중복 등록됨 | `src/lib/db.ts`에서 `globalThis` 캐시, 모델은 `models.X ?? model(...)` 패턴 |
| 주 경계가 서버 시간대(UTC)에 따라 어긋남 | `src/lib/week.ts` 한 곳에서만 계산, KST 고정, 경계값 단위 테스트 |
| 드래그 중 서버 저장 실패로 화면과 DB 불일치 | 낙관적 업데이트 + 실패 시 롤백과 오류 표시 |
| 빠른 연속 드래그로 `order` 값 충돌 | 이동 시 대상 열의 `order`를 서버에서 일괄 재계산 |
| 1년 목표 삭제 시 주간 목표가 끊어진 참조를 가짐 | 연결이 있으면 삭제 거부 (1단계 `deleteGoal`) |
| ObjectId/Date가 클라이언트 컴포넌트로 직렬화되지 않음 | `src/server/` 함수가 `.lean()` 후 문자열로 변환한 DTO만 반환 |
| 인증이 없어 배포 시 누구나 데이터 수정 가능 | 로컬/개인용으로 한정. 공개 배포 전 인증 추가를 후속 작업으로 명시 |

## 7. 검증 절차

1. `docker compose up -d` 후 `npm run dev` — 대시보드가 오류 없이 열리는지 확인
2. `npm test` — 도메인 규칙(주 계산, 목표 상한, 상태 이동, 진행률) 통과 확인
3. `npx playwright test` — 아래 시나리오 통과 확인
   - 최초 사용: 1년 목표 생성 → 주간 목표 생성 → 할 일 생성
   - 일상 사용: 카드 드래그로 done 이동 → 새로고침 후 유지 → 진행률 변화
4. `npm run build && npm run lint && npx tsc --noEmit`
5. 브라우저에서 직접 5장의 P0 항목을 순서대로 수행

## 8. 후속 작업 (이 계획 범위 밖)

- 로그인 및 다중 사용자
- 3년 목표
- 지난 주 계획 탐색·이월
- 배포
