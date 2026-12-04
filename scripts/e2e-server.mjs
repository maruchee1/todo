// e2e 테스트용 서버: 일회용 MongoDB를 띄우고 그 DB에 연결한 프로덕션 빌드를 실행한다.
// 먼저 `npm run build`가 되어 있어야 한다 (`npm run e2e`가 처리한다).
import { spawn } from "node:child_process";
import { MongoMemoryServer } from "mongodb-memory-server";

const mongoPort = Number(process.env.E2E_MONGO_PORT ?? 27018);
const appPort = process.env.E2E_APP_PORT ?? "3100";

const mongo = await MongoMemoryServer.create({ instance: { port: mongoPort } });
const next = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-p", appPort],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      MONGODB_URI: mongo.getUri("todo-planner-e2e"),
      // .env의 실제 OAuth App 대신 가짜 값을 쓴다. e2e는 GitHub에 접속하지 않는다.
      GITHUB_CLIENT_ID: "e2e-client-id",
      GITHUB_CLIENT_SECRET: "e2e-client-secret",
      APP_URL: `http://localhost:${appPort}`,
    },
  },
);

async function shutdown() {
  next.kill();
  await mongo.stop();
  process.exit(0);
}
next.on("exit", shutdown);
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
