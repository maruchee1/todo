import mongoose from "mongoose";

const DEFAULT_URI = "mongodb://127.0.0.1:27017/todo-planner";
const DEFAULT_TIMEOUT_MS = 5000;

type Cache = {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
};

// 개발 모드 핫리로드(HMR)는 모듈을 다시 평가하므로 연결을 global 객체에 캐싱한다.
const globalForDb = globalThis as typeof globalThis & { __mongoose?: Cache };

export async function connectDb(): Promise<typeof mongoose> {
  const cache = (globalForDb.__mongoose ??= { conn: null, promise: null });
  if (cache.conn) return cache.conn;
  cache.promise ??= mongoose.connect(process.env.MONGODB_URI || DEFAULT_URI, {
    serverSelectionTimeoutMS: Number(process.env.MONGODB_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS,
  });
  try {
    cache.conn = await cache.promise;
  } catch (error) {
    // 실패한 연결 시도를 캐시에 남기지 않아야 다음 요청이 다시 시도한다.
    cache.promise = null;
    throw error;
  }
  return cache.conn;
}
