import { describe, expect, it } from "vitest";
import type { Todo } from "@/types";
import { ORDER_KEY_PATTERN, evenKeys, keyBetween, orderForDrop } from "./fractionalIndex";
import {
  addWeeks,
  columnTodos,
  compareOrder,
  getWeekDays,
  getWeekStart,
  isOverdue,
  percent,
  todayString,
  weekStartOf,
} from "./utils";

describe("주 계산", () => {
  it("KST 일요일 23:59와 월요일 00:00을 서로 다른 주로 계산한다", () => {
    // 2026-12-06(일) 23:59 KST = 14:59 UTC, 2026-12-07(월) 00:00 KST = 12-06 15:00 UTC
    expect(getWeekStart(new Date("2026-12-06T14:59:59Z"))).toBe("2026-11-30");
    expect(getWeekStart(new Date("2026-12-06T15:00:00Z"))).toBe("2026-12-07");
  });

  it("weekStartOf는 그 날짜가 속한 주의 월요일을 반환한다", () => {
    expect(weekStartOf("2026-11-30")).toBe("2026-11-30");
    expect(weekStartOf("2026-12-03")).toBe("2026-11-30");
    expect(weekStartOf("2026-12-06")).toBe("2026-11-30");
    expect(weekStartOf("2027-01-01")).toBe("2026-12-28");
  });

  it("getWeekDays는 월요일부터 7일, addWeeks는 주 단위로 이동한다", () => {
    expect(getWeekDays("2026-12-28")).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
    expect(addWeeks("2026-11-30", -3)).toBe("2026-11-09");
  });

  it("todayString은 한국 날짜를 반환한다", () => {
    expect(todayString(new Date("2026-12-01T15:30:00Z"))).toBe("2026-12-02");
  });
});

describe("percent", () => {
  it("4개 중 1개 완료는 25, 전체가 0이면 0", () => {
    expect(percent(1, 4)).toBe(25);
    expect(percent(0, 0)).toBe(0);
    expect(percent(2, 3)).toBe(67);
  });
});

describe("fractional index", () => {
  it("생성한 키는 두 이웃 사이에 놓인다", () => {
    const first = keyBetween(null, null);
    const last = keyBetween(first, null);
    const middle = keyBetween(first, last);
    const head = keyBetween(null, first);
    expect([last, middle, first, head].sort(compareOrder)).toEqual([head, first, middle, last]);
    for (const key of [first, last, middle, head]) expect(key).toMatch(ORDER_KEY_PATTERN);
  });

  it("같은 자리에 반복해서 끼워 넣어도 순서가 유지된다", () => {
    const low = keyBetween(null, null);
    let high = keyBetween(low, null);
    for (let i = 0; i < 50; i++) {
      const key = keyBetween(low, high);
      expect(compareOrder(low, key)).toBe(-1);
      expect(compareOrder(key, high)).toBe(-1);
      high = key;
    }
  });

  it("이웃 키가 뒤집혀 있어도 앞쪽 이웃 뒤의 키를 만든다", () => {
    expect(compareOrder(keyBetween("a5", "a1"), "a5")).toBe(1);
  });

  it("evenKeys는 정렬된 키 n개를 만든다", () => {
    const keys = evenKeys(5);
    expect(keys).toHaveLength(5);
    expect([...keys].sort(compareOrder)).toEqual(keys);
  });
});

const todo = (order: string, priority: Todo["priority"] = "medium", title = order) =>
  ({ order, priority, title, status: "todo" }) as Todo;

describe("칸반 컬럼 순서", () => {
  it("High를 위에 고정하고 그 안에서는 order 순으로 정렬한다", () => {
    const todos = [todo("a1"), todo("a3", "high"), todo("a0", "low"), todo("a2", "high")];
    expect(columnTodos(todos, "todo").map((t) => t.order)).toEqual(["a2", "a3", "a0", "a1"]);
    expect(columnTodos(todos, "done")).toEqual([]);
  });

  it("order는 로케일이 아니라 문자 코드 순서로 비교한다", () => {
    // fractional-indexing 키는 대문자가 소문자보다 앞이다.
    expect(compareOrder("Zz", "a0")).toBe(-1);
  });

  it("orderForDrop은 놓은 위치의 앞뒤 카드 사이 키를 만든다", () => {
    const column = [todo("a0"), todo("a1"), todo("a2")];
    const moving = todo("a9");
    const middle = orderForDrop(column, 1, moving);
    expect(compareOrder("a0", middle)).toBe(-1);
    expect(compareOrder(middle, "a1")).toBe(-1);
    expect(compareOrder(orderForDrop(column, 0, moving), "a0")).toBe(-1);
    expect(compareOrder(orderForDrop(column, 3, moving), "a2")).toBe(1);
    expect(orderForDrop([], 0, moving)).toMatch(ORDER_KEY_PATTERN);
  });

  it("같은 묶음의 이웃이 없으면 컬럼의 기존 키와 겹치지 않는다", () => {
    const column = [todo("a0"), todo("a1")];
    const key = orderForDrop(column, 0, todo("zz", "high"));
    expect(column.map((t) => t.order)).not.toContain(key);
    expect(compareOrder(key, "a1")).toBe(1);
  });

  it("orderForDrop은 같은 고정 묶음의 이웃만 기준으로 삼는다", () => {
    // 화면 순서: High(a5), High(a7), 일반(a1), 일반(a3)
    const column = [todo("a5", "high"), todo("a7", "high"), todo("a1"), todo("a3")];
    // 일반 카드를 High 카드들 사이에 놓으면 일반 묶음의 맨 앞이 된다.
    expect(compareOrder(orderForDrop(column, 1, todo("a9")), "a1")).toBe(-1);
    // High 카드를 일반 카드들 사이에 놓으면 High 묶음의 맨 뒤가 된다.
    expect(compareOrder(orderForDrop(column, 3, todo("a0", "high")), "a7")).toBe(1);
  });
});

describe("isOverdue", () => {
  const today = "2026-12-01";
  it("마감일이 오늘보다 앞이고 완료되지 않았으면 true", () => {
    expect(isOverdue({ dueDate: "2026-11-30T00:00:00.000Z", status: "todo" }, today)).toBe(true);
    expect(isOverdue({ dueDate: "2026-12-01T00:00:00.000Z", status: "todo" }, today)).toBe(false);
    expect(isOverdue({ dueDate: "2026-11-30T00:00:00.000Z", status: "done" }, today)).toBe(false);
    expect(isOverdue({ dueDate: null, status: "todo" }, today)).toBe(false);
  });
});
