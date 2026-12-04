import { api, request } from "@/lib/client";
import type { Todo, TodoInput, TodoPatch, TodoStatus } from "@/types";
import type { SliceCreator } from "./index";

export interface TodoSlice {
  todos: Todo[];
  fetchTodos: () => Promise<void>;
  addTodo: (input: TodoInput) => Promise<Todo>;
  updateTodo: (id: string, input: TodoInput) => Promise<Todo>;
  deleteTodo: (id: string) => Promise<void>;
  /** 드래그 이동. 화면을 먼저 바꾸고 PATCH 1회로 저장하며, 실패하면 되돌린다. */
  reorderTodo: (id: string, status: TodoStatus, order: string) => Promise<void>;
  /** 요일 배치. 화면을 먼저 바꾸고, 실패하면 되돌린다. */
  placeTodo: (id: string, patch: Pick<TodoPatch, "dayOfWeek" | "weeklyPlanId">) => Promise<void>;
}

export const createTodoSlice: SliceCreator<TodoSlice> = (set, get) => {
  const replace = (todo: Todo) =>
    set(
      (state) => ({ todos: state.todos.map((t) => (t._id === todo._id ? todo : t)) }),
      false,
      "todos/replace",
    );

  /** 낙관적 변경 후 PATCH. 실패하면 이전 값으로 되돌리고 오류를 다시 던진다. */
  async function patchOptimistically(id: string, patch: TodoPatch): Promise<Headers | null> {
    const previous = get().todos.find((t) => t._id === id);
    if (!previous) return null;
    replace({ ...previous, ...patch });
    try {
      const { data, headers } = await request<Todo>(`/api/todos/${id}`, "PATCH", patch);
      replace(data);
      return headers;
    } catch (error) {
      replace(previous);
      throw error;
    }
  }

  return {
    todos: [],

    fetchTodos: async () => {
      const todos = await api<Todo[]>("/api/todos");
      set({ todos }, false, "todos/fetch");
    },

    addTodo: async (input) => {
      const todo = await api<Todo>("/api/todos", "POST", input);
      set((state) => ({ todos: [...state.todos, todo] }), false, "todos/add");
      return todo;
    },

    updateTodo: async (id, input) => {
      const todo = await api<Todo>(`/api/todos/${id}`, "PUT", input);
      replace(todo);
      return todo;
    },

    deleteTodo: async (id) => {
      await api(`/api/todos/${id}`, "DELETE");
      set((state) => ({ todos: state.todos.filter((t) => t._id !== id) }), false, "todos/delete");
    },

    reorderTodo: async (id, status, order) => {
      const headers = await patchOptimistically(id, { status, order });
      // 서버가 컬럼의 order를 전부 다시 매겼으면 목록을 새로 받는다.
      if (headers?.get("x-order-renormalized")) await get().fetchTodos();
    },

    placeTodo: async (id, patch) => {
      await patchOptimistically(id, patch);
    },
  };
};
