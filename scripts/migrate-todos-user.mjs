// 로그인 도입 전에 만든 할 일, 1년 목표, 주간 계획(userId 없음)을 GitHub 사용자에게 귀속시킨다.
//   npm run migrate:todos -- <github-username>   지정한 사용자에게
//   npm run migrate:todos                        가장 먼저 가입한 사용자에게
// 사용자는 먼저 GitHub로 한 번 로그인해 있어야 한다. 여러 번 실행해도 결과가 같다.
// lib/migrations.ts의 assignOrphanData와 같은 작업이다. 바꾸면 둘 다 바꿀 것.
import { existsSync } from "node:fs";
import mongoose from "mongoose";

for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}

const uri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/todo-planner";
const username = process.argv[2];

await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
const db = mongoose.connection.db;
try {
  const users = db.collection("users");
  const user = username
    ? await users.findOne({ username })
    : await users.find().sort({ createdAt: 1 }).limit(1).next();
  if (!user) {
    console.error(
      username
        ? `GitHub 사용자 '${username}'를 찾을 수 없습니다. 먼저 그 계정으로 한 번 로그인하세요.`
        : "가입한 사용자가 없습니다. 먼저 GitHub로 한 번 로그인하세요.",
    );
    process.exitCode = 1;
  } else {
    // 예전의 전역 weekStart 고유 인덱스는 사용자별 {userId, weekStart} 인덱스로 바뀌었다.
    const plans = db.collection("weeklyplans");
    const indexes = await plans.indexes().catch(() => []);
    if (indexes.some((index) => index.name === "weekStart_1")) await plans.dropIndex("weekStart_1");

    const orphan = { userId: null };
    const assign = { $set: { userId: user._id } };
    for (const name of ["todos", "goals", "weeklyplans"]) {
      const { modifiedCount } = await db.collection(name).updateMany(orphan, assign);
      console.log(`${name}: ${modifiedCount}건을 ${user.username}에게 귀속`);
    }
  }
} finally {
  await mongoose.disconnect();
}
