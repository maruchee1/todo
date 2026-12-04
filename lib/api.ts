// API Route에서 쓰는 공통 도구: 오류 → 상태 코드 변환, id 검증, 본문 파싱.

import { Error as MongooseError, Types, type Model } from "mongoose";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { SESSION_COOKIE } from "./authCookies";
import { connectDb } from "./mongodb";
import { findSessionUser } from "./session";
import { runAsUser, type AuthUser } from "./userScope";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

const DUPLICATE_KEY = 11000;
export const isDuplicateKey = (error: unknown) =>
  (error as { code?: number } | null)?.code === DUPLICATE_KEY;

/**
 * 핸들러를 감싸 DB에 연결하고, 로그인 사용자로 핸들러를 실행하며, 던져진 오류를 상태 코드로 바꾼다.
 * 세션이 없거나 무효하면 401. 핸들러 안의 사용자 소유 모델 쿼리는 그 사용자의 문서로 제한된다
 * (lib/userScope.ts). 잘못된 입력은 400, 찾을 수 없으면 404, 중복은 409, DB 연결 실패와 그 밖의 오류는 500.
 */
export function route<P = Record<string, never>>(
  handler: (request: NextRequest, params: P) => Promise<NextResponse>,
) {
  return async (request: NextRequest, context: { params: Promise<P> }) => {
    // 쿠키는 try 밖에서 읽는다. 빌드 중 프리렌더는 여기서 중단 신호를 던지며, 이를 삼키면 안 된다.
    const sessionToken = request.cookies.get(SESSION_COOKIE)?.value;
    try {
      await connectDb();
    } catch (error) {
      console.error(error);
      return fail(500, "데이터베이스에 연결하지 못했습니다");
    }
    let user: AuthUser | null;
    try {
      user = await findSessionUser(sessionToken);
    } catch (error) {
      console.error(error);
      return fail(500, "서버 오류가 발생했습니다");
    }
    if (!user) return fail(401, "로그인이 필요합니다");
    try {
      const params = await context.params;
      return await runAsUser(user, () => handler(request, params));
    } catch (error) {
      if (error instanceof ApiError) return fail(error.status, error.message);
      if (error instanceof ZodError) {
        return fail(400, error.issues[0]?.message ?? "입력값이 올바르지 않습니다");
      }
      if (
        error instanceof MongooseError.ValidationError ||
        error instanceof MongooseError.CastError
      ) {
        return fail(400, "입력값이 올바르지 않습니다");
      }
      console.error(error);
      return fail(500, "서버 오류가 발생했습니다");
    }
  };
}

export function toObjectId(id: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) throw new ApiError(400, "잘못된 id입니다");
  return new Types.ObjectId(id);
}

export async function parseBody<T>(request: NextRequest, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ApiError(400, "요청 본문이 올바른 JSON이 아닙니다");
  }
  return schema.parse(body);
}

/** 연결하려는 문서가 실제로 있는지 확인한다. null과 undefined는 "연결 안 함"이므로 통과. */
export async function assertExists(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- 모델 종류와 무관하게 존재만 확인한다
  model: Model<any>,
  id: string | null | undefined,
  message: string,
): Promise<void> {
  if (id && !(await model.exists({ _id: id }))) throw new ApiError(400, message);
}

export function found<T>(doc: T, message: string): NonNullable<T> {
  if (doc == null) throw new ApiError(404, message);
  return doc;
}
