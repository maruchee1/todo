// 테스트용 로그인: 사용자와 세션을 DB에 만들고, 요청에 붙일 쿠키 헤더와 사용자 컨텍스트를 돌려준다.
import { SESSION_COOKIE } from "@/lib/authCookies";
import { createSession } from "@/lib/session";
import { runAsUser, type AuthUser } from "@/lib/userScope";
import { User } from "@/models/User";

export interface TestLogin {
  user: AuthUser;
  /** Cookie 헤더 값 */
  cookie: string;
  /** 이 사용자로 모델을 직접 다룬다 (라우트를 거치지 않는 검증용). */
  as<T>(fn: () => PromiseLike<T>): Promise<T>;
}

export async function loginAs(githubId = 1, username = `user${githubId}`): Promise<TestLogin> {
  const doc = await User.create({ githubId, username, avatarUrl: `https://avatars.example/${githubId}` });
  const user: AuthUser = { id: doc._id, username: doc.username, avatarUrl: doc.avatarUrl };
  const token = await createSession(doc._id);
  return {
    user,
    cookie: `${SESSION_COOKIE}=${token}`,
    // Mongoose 쿼리는 await할 때 실행되므로 컨텍스트 안에서 await한다.
    as: (fn) => runAsUser(user, async () => await fn()),
  };
}
