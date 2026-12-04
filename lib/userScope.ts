// 요청한 사용자를 비동기 컨텍스트에 담아 두고, 사용자 소유 모델의 모든 쿼리와 저장에 소유자 조건을 붙인다.
// 라우트 핸들러는 그대로 두고 route()가 로그인 사용자로 핸들러를 실행하기만 하면 된다.

import { AsyncLocalStorage } from "node:async_hooks";
import type { MongooseDefaultQueryMiddleware, Query, Schema, Types } from "mongoose";

export interface AuthUser {
  id: Types.ObjectId;
  username: string;
  avatarUrl: string;
}

// 개발 모드 핫리로드로 이 모듈이 다시 평가되어도, 이미 등록된 모델의 훅과 같은 저장소를 쓰도록 global에 둔다.
const globalForScope = globalThis as typeof globalThis & {
  __userScope?: AsyncLocalStorage<AuthUser>;
};
const storage = (globalForScope.__userScope ??= new AsyncLocalStorage<AuthUser>());

export function runAsUser<T>(user: AuthUser, fn: () => T): T {
  return storage.run(user, fn);
}

/** 로그인 사용자. 사용자 컨텍스트 밖에서 부르면 범위 없는 조회를 막기 위해 오류를 던진다. */
export function currentUser(): AuthUser {
  const user = storage.getStore();
  if (!user) throw new Error("로그인한 사용자 컨텍스트 밖에서 사용자 소유 데이터에 접근했습니다");
  return user;
}

const QUERY_HOOKS: MongooseDefaultQueryMiddleware[] = [
  "countDocuments",
  "deleteMany",
  "deleteOne",
  "distinct",
  "find",
  "findOne",
  "findOneAndDelete",
  "findOneAndUpdate",
  "updateMany",
  "updateOne",
];

type Filterable = { filter: Record<string, unknown> };

/**
 * 스키마 플러그인: 현재 사용자의 문서만 읽고 쓰게 한다. 스키마에 userId 필드가 있어야 한다.
 * - 쿼리: 조건에 { userId: 현재 사용자 }를 더한다.
 * - 새 문서: userId를 현재 사용자로 정한다.
 * - aggregate, bulkWrite, insertMany도 같은 조건을 적용한다.
 * userId는 immutable이라 update로 다른 사용자에게 옮길 수 없다.
 * 컨텍스트가 없으면 어느 경로든 오류를 던진다(fail-closed). 마이그레이션은 model.collection으로 우회한다.
 */
export function ownedByUser(schema: Schema): void {
  schema.pre(QUERY_HOOKS, function (this: Query<unknown, unknown>) {
    this.where({ userId: currentUser().id });
  });

  schema.pre("estimatedDocumentCount", function () {
    throw new Error("estimatedDocumentCount는 사용자 범위를 적용할 수 없습니다. countDocuments를 쓰세요");
  });

  // 문서 전체 교체는 userId를 잃어 소유자 없는 문서를 만들 수 있으므로 막는다.
  schema.pre(["replaceOne", "findOneAndReplace"], function () {
    throw new Error("사용자 소유 문서는 교체(replace)할 수 없습니다. update를 쓰세요");
  });

  schema.pre("validate", function () {
    if (this.isNew) this.set("userId", currentUser().id);
  });

  schema.pre("aggregate", function () {
    this.pipeline().unshift({ $match: { userId: currentUser().id } });
  });

  schema.pre("insertMany", function (docs: unknown) {
    const userId = currentUser().id;
    for (const doc of Array.isArray(docs) ? docs : [docs]) {
      (doc as { userId?: unknown }).userId = userId;
    }
  });

  schema.pre("bulkWrite", function (ops) {
    const userId = currentUser().id;
    for (const op of ops as Record<string, Record<string, unknown>>[]) {
      const [kind, body] = Object.entries(op)[0];
      if (kind === "insertOne") {
        (body.document as { userId?: unknown }).userId = userId;
      } else {
        const filterable = body as Filterable;
        filterable.filter = { ...filterable.filter, userId };
        if (kind === "replaceOne") (body.replacement as { userId?: unknown }).userId = userId;
      }
    }
  });
}
