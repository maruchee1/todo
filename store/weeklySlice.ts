import { api } from "@/lib/client";
import type { WeeklyPlan, WeeklyPlanInput, WeeklyPlanUpdate } from "@/types";
import type { SliceCreator } from "./index";

export interface WeeklySlice {
  /** 지금까지 불러온 주간 계획. 최신 주부터 정렬되어 있다. */
  plans: WeeklyPlan[];
  /** 주차 필터로 목록을 불러온다. weekStart: 그 주만, from: 그 주부터 이후. */
  fetchPlans: (filter?: { weekStart?: string; from?: string }) => Promise<WeeklyPlan[]>;
  fetchPlan: (id: string) => Promise<WeeklyPlan>;
  addPlan: (input: WeeklyPlanInput) => Promise<WeeklyPlan>;
  updatePlan: (id: string, input: WeeklyPlanUpdate) => Promise<WeeklyPlan>;
  deletePlan: (id: string) => Promise<void>;
  /** goals[index].done 토글. 화면을 먼저 바꾸고, 실패하면 되돌린다. */
  toggleGoal: (id: string, index: number, done: boolean) => Promise<void>;
}

/** 새로 받은 계획을 기존 목록에 합치고 최신 주부터 정렬한다. */
function merge(plans: WeeklyPlan[], incoming: WeeklyPlan[]): WeeklyPlan[] {
  const byId = new Map(plans.map((p) => [p._id, p]));
  for (const plan of incoming) byId.set(plan._id, plan);
  return [...byId.values()].sort((a, b) => (a.weekStart < b.weekStart ? 1 : -1));
}

export const createWeeklySlice: SliceCreator<WeeklySlice> = (set, get) => {
  const upsert = (incoming: WeeklyPlan[], action: string) =>
    set((state) => ({ plans: merge(state.plans, incoming) }), false, action);

  return {
    plans: [],

    fetchPlans: async (filter = {}) => {
      const query = new URLSearchParams(filter).toString();
      const plans = await api<WeeklyPlan[]>(`/api/weekly${query ? `?${query}` : ""}`);
      upsert(plans, "weekly/fetch");
      return plans;
    },

    fetchPlan: async (id) => {
      const plan = await api<WeeklyPlan>(`/api/weekly/${id}`);
      upsert([plan], "weekly/fetchOne");
      return plan;
    },

    addPlan: async (input) => {
      const plan = await api<WeeklyPlan>("/api/weekly", "POST", input);
      upsert([plan], "weekly/add");
      return plan;
    },

    updatePlan: async (id, input) => {
      const plan = await api<WeeklyPlan>(`/api/weekly/${id}`, "PUT", input);
      upsert([plan], "weekly/update");
      return plan;
    },

    deletePlan: async (id) => {
      await api(`/api/weekly/${id}`, "DELETE");
      set(
        (state) => ({
          plans: state.plans.filter((p) => p._id !== id),
          // 서버와 같게: 할 일은 남기고 연결과 요일 배치만 끊는다.
          todos: state.todos.map((t) =>
            t.weeklyPlanId === id ? { ...t, weeklyPlanId: null, dayOfWeek: null } : t,
          ),
        }),
        false,
        "weekly/delete",
      );
    },

    toggleGoal: async (id, index, done) => {
      const previous = get().plans.find((p) => p._id === id);
      if (!previous) return;
      upsert(
        [{ ...previous, goals: previous.goals.map((g, i) => (i === index ? { ...g, done } : g)) }],
        "weekly/toggleGoal",
      );
      try {
        const plan = await api<WeeklyPlan>(`/api/weekly/${id}`, "PATCH", { index, done });
        upsert([plan], "weekly/toggleGoal/saved");
      } catch (error) {
        upsert([previous], "weekly/toggleGoal/rollback");
        throw error;
      }
    },
  };
};
