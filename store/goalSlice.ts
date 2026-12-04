import { api } from "@/lib/client";
import type { Goal, GoalInput } from "@/types";
import type { SliceCreator } from "./index";

export interface GoalSlice {
  goals: Goal[];
  fetchGoals: () => Promise<void>;
  addGoal: (input: GoalInput) => Promise<Goal>;
  updateGoal: (id: string, input: GoalInput) => Promise<Goal>;
  deleteGoal: (id: string) => Promise<void>;
}

export const createGoalSlice: SliceCreator<GoalSlice> = (set) => ({
  goals: [],

  fetchGoals: async () => {
    const goals = await api<Goal[]>("/api/goals");
    set({ goals }, false, "goals/fetch");
  },

  addGoal: async (input) => {
    const goal = await api<Goal>("/api/goals", "POST", input);
    set((state) => ({ goals: [...state.goals, goal] }), false, "goals/add");
    return goal;
  },

  updateGoal: async (id, input) => {
    const goal = await api<Goal>(`/api/goals/${id}`, "PUT", input);
    set(
      (state) => ({ goals: state.goals.map((g) => (g._id === id ? goal : g)) }),
      false,
      "goals/update",
    );
    return goal;
  },

  deleteGoal: async (id) => {
    await api(`/api/goals/${id}`, "DELETE");
    set(
      (state) => ({
        goals: state.goals.filter((g) => g._id !== id),
        // 서버와 같게: 할 일과 주간 계획은 남기고 연결만 끊는다.
        todos: state.todos.map((t) => (t.goalId === id ? { ...t, goalId: null } : t)),
        plans: state.plans.map((p) => (p.goalId === id ? { ...p, goalId: null } : p)),
      }),
      false,
      "goals/delete",
    );
  },
});
