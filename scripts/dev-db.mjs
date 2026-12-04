// 로컬 개발용 MongoDB. Docker나 MongoDB 설치 없이 mongodb-memory-server의 mongod 바이너리를 쓴다.
// 데이터는 .data/mongo 에 남으므로 다시 실행해도 유지된다.
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { MongoMemoryServer } from "mongodb-memory-server";

const port = Number(process.env.MONGODB_PORT ?? 27017);
const dbPath = resolve(process.env.MONGODB_DATA_DIR ?? ".data/mongo");
mkdirSync(dbPath, { recursive: true });

const server = await MongoMemoryServer.create({
  instance: { port, dbPath, storageEngine: "wiredTiger" },
});

console.log(`MongoDB 실행 중: ${server.getUri("todo-planner")}`);
console.log("종료하려면 Ctrl+C");

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    await server.stop({ doCleanup: false });
    process.exit(0);
  });
}
