# 할일 + 계획

할 일, 주간 계획, 1년 목표를 하나의 구조로 연결해 관리하는 앱입니다.
요구사항은 [docs/PRD.md](docs/PRD.md), 구현 계획은 [docs/PLAN.md](docs/PLAN.md)에 있습니다.

| 화면 | 경로 | 내용 |
| --- | --- | --- |
| 대시보드 | `/` | 이번 주 목표와 달성률, 상태별 할 일 수, 1년 목표별 이번 주 할 일 수, 이번 주 칸반 |
| 할 일 | `/todos` | 전체 할 일의 드래그앤드랍 칸반 (할 일 / 진행 중 / 완료) |
| 주간 계획 | `/weekly` | 최근 4주의 계획 목록, 새 계획 만들기 |
| 주간 계획 상세 | `/weekly/[id]` | 주간 목표 체크, 요일별 할 일 배치, 주간 메모, 주간 회고 |
| 1년 목표 | `/goals` | 목표와 설명, 연결된 할 일 완료율 |
| 로그인 | `/login` | GitHub 계정으로 로그인 |

Next.js(App Router) + TypeScript + MongoDB(Mongoose) + Zustand + dnd-kit으로 만들었습니다.
GitHub OAuth로 로그인하고, 할 일·주간 계획·1년 목표는 사용자마다 따로 보입니다.

## 실행

Node.js 20.19 이상이 필요합니다.

```bash
npm install
npm run db     # 터미널 1: 로컬 MongoDB 실행 (127.0.0.1:27017)
npm run dev    # 터미널 2: http://localhost:3000
```

`npm run db`는 MongoDB나 Docker를 설치하지 않아도 되도록 `mongodb-memory-server`가 내려받은
`mongod`를 실행합니다. 첫 실행 때 바이너리를 내려받고, 데이터는 `.data/mongo`에 남습니다.

이미 쓰는 MongoDB(로컬 설치, Atlas 등)가 있으면 `npm run db` 대신 연결 문자열을 지정합니다.

```bash
cp .env.example .env.local   # MONGODB_URI, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET 수정
```

## GitHub 로그인 설정

1. GitHub에서 **Settings → Developer settings → OAuth Apps → New OAuth App**
   (https://github.com/settings/developers)을 엽니다.
2. 다음 값으로 등록합니다.

   | 항목 | 로컬 개발 값 |
   | --- | --- |
   | Application name | 자유 (예: 할일 + 계획 (dev)) |
   | Homepage URL | `http://localhost:3000` |
   | Authorization callback URL | `http://localhost:3000/auth/github/callback` |

3. 등록 후 **Client ID**를 복사하고, **Generate a new client secret**으로 시크릿을 만듭니다.
   시크릿은 이때 한 번만 보입니다.
4. `.env.local`에 넣고 개발 서버를 다시 시작합니다.

   ```bash
   GITHUB_CLIENT_ID=...
   GITHUB_CLIENT_SECRET=...
   # APP_URL=https://todo.example.com   배포 주소가 요청 주소와 다를 때만 (프록시 뒤 등)
   ```

배포할 때는 배포 주소로 OAuth App을 따로 만들거나 callback URL을 바꿉니다.
callback URL은 `<APP_URL 또는 접속 주소>/auth/github/callback`과 정확히 같아야 합니다.
클라이언트 시크릿은 코드에 넣지 말고 환경 변수로만 전달합니다.

| 경로 | 동작 |
| --- | --- |
| `GET /auth/github` | state(CSRF 방지) 쿠키를 두고 GitHub 인가 화면으로 이동 |
| `GET /auth/github/callback` | state 확인 → code를 access token으로 교환 → GitHub `/user`의 `login`, `avatar_url`을 `users` 컬렉션에 저장 → 세션 쿠키 설정 후 `/`로 이동 |
| `POST /auth/logout` | DB의 세션 문서를 지우고 세션 쿠키를 만료시킨 뒤 `/login`으로 이동 |
| `GET /api/auth/me` | 로그인한 사용자의 `username`, `avatarUrl` (헤더 표시용) |

### 로그인 도입 전 데이터 옮기기

로그인을 추가하기 전에 만든 할 일, 1년 목표, 주간 계획에는 소유자(`userId`)가 없어서 아무에게도 보이지 않습니다.

- **자동:** 첫 번째 사용자가 처음 로그인하면 소유자 없는 데이터가 그 사용자에게 귀속됩니다.
- **수동:** 다른 사용자에게 옮기거나 자동 처리가 되지 않았으면, 그 사용자로 한 번 로그인한 뒤 실행합니다.

  ```bash
  npm run migrate:todos -- <github-username>   # 지정한 사용자에게
  npm run migrate:todos                        # 가장 먼저 가입한 사용자에게
  ```

  소유자가 이미 있는 문서는 건드리지 않으므로 여러 번 실행해도 됩니다. 예전의 전역
  `weekStart_1` 고유 인덱스도 지웁니다 (이제 주간 계획은 사용자마다 한 주에 하나).

## 테스트

```bash
npm test                          # 단위·API 테스트 (Vitest)
npx playwright install chromium   # 처음 한 번
npm run e2e                       # 빌드 후 e2e 테스트 (Playwright)
npm run lint
npm run typecheck
npm run build
```

테스트는 매번 일회용 MongoDB를 띄우므로 `npm run db`의 데이터를 건드리지 않습니다.
e2e 테스트는 3100번(앱)과 27018번(DB) 포트를 씁니다.

## 구조

```
app/              화면과 API Routes (app/api/{goals,weekly,todos})
components/       layout, todos, weekly, goals, shared
store/            Zustand 스토어 (todoSlice, weeklySlice, goalSlice)
models/           Mongoose 모델 (Goal, WeeklyPlan, Todo, User, Session)
lib/              DB 연결, 순서 키, 주 계산, 입력 검증, API 공통 처리, 인증(세션, GitHub OAuth, 사용자 범위)
proxy.ts          세션 쿠키가 없는 화면 요청을 /login으로 보냄
types/            API가 주고받는 타입
e2e/              Playwright 테스트
scripts/          로컬 DB, e2e 서버 실행, 데이터 마이그레이션 스크립트
```

## 동작 방식

- **인증과 사용자 범위.** 세션은 DB(`sessions`)에 토큰의 SHA-256으로 저장하고, 브라우저에는
  httpOnly·SameSite=Lax 쿠키로 토큰만 둡니다 (30일). 모든 API는 `lib/api.ts`의 `route()`가
  세션을 확인해 없으면 401을 돌려주고, 있으면 그 사용자로 핸들러를 실행합니다.
  `Todo`, `Goal`, `WeeklyPlan` 모델의 `ownedByUser` 플러그인(`lib/userScope.ts`)이 모든
  쿼리에 `{ userId: 로그인 사용자 }` 조건을 붙이고 새 문서의 `userId`를 정하므로, 다른 사용자의
  문서는 목록에 나오지 않고 id로 접근해도 404입니다. 사용자 컨텍스트 없이 이 모델들을 쿼리하면
  오류가 납니다.
- **연결 구조.** 할 일은 주간 계획과 1년 목표에, 주간 계획은 1년 목표에 연결할 수 있습니다.
  목표 완료율은 그 목표에 직접 연결된 할 일과, 그 목표에 연결된 주간 계획의 할 일을 합쳐 계산합니다.
  할 일에 직접 연결한 목표가 있으면 그쪽이 우선합니다.
- **카드 순서.** `order`는 fractional index 문자열입니다. 카드를 옮기면 그 카드 하나만
  `PATCH /api/todos/[id]` 한 번으로 저장합니다. 키가 32자를 넘으면 서버가 그 컬럼의 키를 다시 매깁니다.
- **High 고정.** 우선순위가 High인 할 일은 컬럼 맨 위에 모입니다. 드래그로 바꾼 순서는 High끼리,
  나머지끼리 안에서 적용됩니다.
- **주.** 한 주는 월요일에 시작하고 날짜 경계는 한국 시간 기준입니다. `dayOfWeek`는 0(일)~6(토)입니다.
- **주간 진행률.** 주간 목표 달성률(체크한 주간 목표 비율)과 할 일 진행률(완료한 할 일 비율)을 따로 보여줍니다.
- **삭제.** 1년 목표나 주간 계획을 지워도 할 일은 남고 연결만 해제됩니다.

## docs/PLAN.md와 다른 점

- **Next.js 16.** 계획은 14라고 적었지만 계획의 `create-next-app@latest`가 16을 설치합니다.
  16에서는 `params`가 Promise이고 Cache Components가 켜져 있습니다. 코드를 고치기 전에
  `node_modules/next/dist/docs/`의 해당 문서를 확인하세요 (`AGENTS.md` 참고).
- **API의 `/api/weekly/[id]` PATCH 본문**은 `{ "index": n, "done": true }`입니다.
- **테스트.** 계획에는 없지만 Vitest와 Playwright 테스트를 추가했습니다.
- **입력 검증**에 Zod를 씁니다.

## 알아 둘 점

- GitHub 계정이 있으면 누구나 가입할 수 있습니다 (각자 자기 데이터만 봅니다).
  특정 사용자만 허용하려면 `lib/github.ts`의 `upsertGithubUser`에서 걸러야 합니다.
- `proxy.ts`는 세션 쿠키가 있는지만 봅니다. 세션이 유효한지는 API가 확인하고, 화면은 401을 받으면
  로그인 화면으로 이동합니다.
