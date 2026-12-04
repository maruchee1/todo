import { generateKeyBetween, generateNKeysBetween } from "fractional-indexing";
import type { Todo } from "@/types";

/** 이보다 긴 키가 생기면 서버가 그 컬럼의 키를 처음부터 다시 매긴다. */
export const ORDER_KEY_MAX_LENGTH = 32;

export const ORDER_KEY_PATTERN = /^[0-9A-Za-z]+$/;

/** 두 키 사이의 키. null은 "맨 앞" 또는 "맨 뒤"를 뜻한다. */
export function keyBetween(before: string | null, after: string | null): string {
  // 이웃 키가 뒤집혀 있으면 사이 키를 만들 수 없으므로 앞쪽 이웃 바로 뒤에 둔다.
  if (before !== null && after !== null && before >= after) {
    return generateKeyBetween(before, null);
  }
  return generateKeyBetween(before, after);
}

/** 고르게 퍼진 키 n개. 컬럼 전체를 다시 매길 때 쓴다. */
export function evenKeys(count: number): string[] {
  return generateNKeysBetween(null, null, count);
}

type Orderable = Pick<Todo, "order" | "priority">;

const isPinned = (todo: Orderable) => todo.priority === "high";

/**
 * 카드를 컬럼의 index 위치에 놓을 때의 order.
 * column은 옮기는 카드를 뺀, 화면에 보이는 순서의 목록이다.
 * High 카드는 위에 고정되므로 같은 묶음(High 또는 나머지) 안의 이웃만 기준으로 삼는다.
 */
export function orderForDrop(column: Orderable[], index: number, moving: Orderable): string {
  const sameGroup = (todo: Orderable) => isPinned(todo) === isPinned(moving);
  const before = column.slice(0, index).filter(sameGroup).at(-1);
  const after = column.slice(index).find(sameGroup);
  if (!before && !after) {
    // 같은 묶음의 이웃이 없으면 컬럼의 가장 큰 키 뒤에 둔다. 다른 묶음의 키와 겹치지 않게 하기 위해서다.
    const last = column.map((todo) => todo.order).sort().at(-1);
    return keyBetween(last ?? null, null);
  }
  return keyBetween(before?.order ?? null, after?.order ?? null);
}
