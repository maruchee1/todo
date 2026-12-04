// 브라우저에서 API Route를 호출하는 도구.

/** 실패한 응답은 서버가 보낸 메시지를 담은 Error로 던진다. */
export async function request<T>(
  url: string,
  method = "GET",
  body?: unknown,
): Promise<{ data: T; headers: Headers }> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error("서버에 연결하지 못했습니다");
  }
  const data = await response.json().catch(() => null);
  // 세션이 없거나 만료되었으면 로그인 화면으로 보낸다. 컴포넌트 밖의 모듈이라 라우터를 쓸 수 없고,
  // 이전 사용자의 클라이언트 상태(Zustand 스토어)도 버려야 하므로 전체 페이지를 다시 불러온다.
  if (response.status === 401 && typeof window !== "undefined") {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
  }
  if (!response.ok) {
    throw new Error(data?.error ?? "요청을 처리하지 못했습니다");
  }
  return { data: data as T, headers: response.headers };
}

export async function api<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  return (await request<T>(url, method, body)).data;
}

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "요청을 처리하지 못했습니다";
