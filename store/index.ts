import { create, type StateCreator } from "zustand";
import { devtools } from "zustand/middleware";
import { createGoalSlice, type GoalSlice } from "./goalSlice";
import { createTodoSlice, type TodoSlice } from "./todoSlice";
import { createWeeklySlice, type WeeklySlice } from "./weeklySlice";

export type StoreState = TodoSlice & WeeklySlice & GoalSlice;

export type SliceCreator<Slice> = StateCreator<
  StoreState,
  [["zustand/devtools", never]],
  [],
  Slice
>;

// Redux DevTools에서 todos, plans, goals 상태와 "todos/add" 같은 액션 이름을 볼 수 있다.
export const useStore = create<StoreState>()(
  devtools(
    (...args) => ({
      ...createTodoSlice(...args),
      ...createWeeklySlice(...args),
      ...createGoalSlice(...args),
    }),
    { name: "todo-planner" },
  ),
);
