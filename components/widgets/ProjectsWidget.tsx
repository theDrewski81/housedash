"use client";

import { useMemo, useState, useEffect, useCallback } from "react";
import Dialog from "@/components/ui/Dialog";
import FormSheet from "@/components/ui/FormSheet";
import Widget, { PhoneSummaryRow } from "@/components/ui/Widget";
import { useIsPhone } from "@/lib/hooks/useIsPhone";
import {
  format,
  parseISO,
  differenceInHours,
  differenceInDays,
  differenceInWeeks,
  differenceInMonths,
  differenceInYears,
} from "date-fns";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronRightIcon, TrashIcon } from "@heroicons/react/24/outline";
import {
  DndContext,
  type DragEndEvent,
  useDraggable,
  useDroppable,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  matchesKanbanFilters,
  type KanbanPriorityFilter,
} from "@/lib/kanban-todo-filters";

const DEFAULT_COLUMNS: { id: string; label: string; color: string }[] = [
  { id: "NOT_READY", label: "Step 0", color: "" },
  { id: "STARTING", label: "Step 1", color: "#93c5fd" },
  { id: "IN_PROGRESS", label: "Step 2", color: "#60a5fa" },
  { id: "COMPLETE", label: "Step 3", color: "#3b82f6" },
];

type ProjectTodoStatus = "NOT_READY" | "STARTING" | "IN_PROGRESS" | "COMPLETE";

interface ProjectTodo {
  id: string;
  title: string;
  priority: number;
  initialPriority: number | null;
  status: ProjectTodoStatus;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  ownerUserId: string | null;
  ownerFirstName: string | null;
  /** From owner user's Existing Users color; null if Shared or unset. */
  ownerAccentColor: string | null;
}

interface AssignableOwner {
  id: string;
  firstName: string | null;
}

function ownerSelectLabel(firstName: string | null): string {
  const t = firstName?.trim();
  return t && t.length > 0 ? t : "—";
}

interface ProjectsConfig {
  columns?: { id: string; label: string; color: string }[];
}

interface ProjectsWidgetProps {
  isExpanded?: boolean;
  onExpandToggle?: () => void;
}

function parseProjectsConfig(raw: unknown): { id: string; label: string; color: string }[] {
  const obj = raw as ProjectsConfig | null | undefined;
  if (!obj || !Array.isArray(obj.columns) || obj.columns.length === 0)
    return DEFAULT_COLUMNS;
  return obj.columns.map((c) => ({
    id: typeof c.id === "string" ? c.id : String(c.id ?? ""),
    label: typeof c.label === "string" ? c.label : String(c.id ?? ""),
    color: typeof c.color === "string" ? c.color : "",
  }));
}

const COLUMN_ID_PREFIX = "col-";

const COMPLETION_TABS = [
  { id: "list", label: "Completions" },
  { id: "priority", label: "By Priority" },
  { id: "time", label: "By Time" },
] as const;

/** Recharts takes colors as props; these follow the theme like the Tailwind classes do. */
const CHART_COLORS = {
  priority1: "rgb(var(--c-accent))",
  priority2: "#8CC3FF",
  priority3: "rgb(var(--c-success))",
  line: "rgb(var(--c-edge))",
};
const CHART_TICK = { fontSize: "0.9375rem", fill: "rgb(var(--c-muted))" };
const CHART_TOOLTIP = {
  contentStyle: {
    background: "rgb(var(--c-panel))",
    border: "1px solid rgb(var(--c-edge))",
    borderRadius: 12,
  },
  labelStyle: { color: "rgb(var(--c-ink))" },
  itemStyle: { color: "rgb(var(--c-ink))" },
  cursor: { fill: "rgb(var(--c-control))" },
};

/** Priority, creation date and owner. */
function TodoDetails({ todo }: { todo: ProjectTodo }) {
  return (
    <span className="mt-1 block text-[0.9375rem] text-muted">
      P{todo.priority} · {format(parseISO(todo.createdAt), "MMM d")}
      {todo.ownerUserId ? ` · ${ownerSelectLabel(todo.ownerFirstName)}` : null}
    </span>
  );
}

function ProjectCard({
  todo,
  onDelete,
  onBeginEdit,
  isCollapsing,
}: {
  todo: ProjectTodo;
  onDelete: (id: string) => void;
  onBeginEdit?: (todo: ProjectTodo) => void;
  isCollapsing?: boolean;
}) {
  const ownerStripe =
    todo.ownerUserId && todo.ownerAccentColor ? todo.ownerAccentColor : null;

  return (
    <div
      className={`flex rounded-[0.875rem] bg-control transition-all duration-500 ${
        isCollapsing ? "max-h-0 overflow-hidden opacity-0" : "min-h-[4.875rem]"
      }`}
    >
      {ownerStripe && (
        <div
          className="my-2.5 ml-2 w-[0.3125rem] shrink-0 rounded-full"
          style={{ backgroundColor: ownerStripe }}
          aria-hidden
        />
      )}
      <div
        className={`min-w-0 flex-1 select-none py-3 ${ownerStripe ? "pl-2.5" : "pl-4"}`}
        onDoubleClick={() => onBeginEdit?.(todo)}
        title="Double-click to edit"
      >
        <div className="break-words text-lg font-medium leading-tight">{todo.title}</div>
        <TodoDetails todo={todo} />
      </div>
      <button
        type="button"
        onClick={() => onDelete(todo.id)}
        className="btn-icon w-11 hover:text-danger"
        aria-label={`Delete ${todo.title}`}
      >
        <TrashIcon className="h-5 w-5" />
      </button>
    </div>
  );
}

function DraggableProjectCard({
  todo,
  onDelete,
  onBeginEdit,
  isCollapsing,
}: {
  todo: ProjectTodo;
  onDelete: (id: string) => void;
  onBeginEdit?: (todo: ProjectTodo) => void;
  isCollapsing?: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    isDragging,
  } = useDraggable({
    id: todo.id,
    data: { status: todo.status },
  });
  const style = transform
    ? { transform: CSS.Translate.toString(transform) }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      data-no-swipe
      className={`touch-none ${
        isDragging ? "relative z-10 cursor-grabbing opacity-80 drop-shadow-lg" : "cursor-grab"
      }`}
    >
      <ProjectCard
        todo={todo}
        onDelete={onDelete}
        onBeginEdit={onBeginEdit}
        isCollapsing={isCollapsing}
      />
    </div>
  );
}

/** A todo on phones: tap to edit, with a button that moves it one column on instead of dragging. */
function PhoneProjectCard({
  todo,
  nextColumn,
  onMove,
  onBeginEdit,
}: {
  todo: ProjectTodo;
  nextColumn?: string;
  onMove: () => void;
  onBeginEdit: (todo: ProjectTodo) => void;
}) {
  return (
    <li className="flex min-h-[4.375rem] items-center rounded-[0.875rem] bg-control pr-2">
      <span
        className="my-2.5 ml-2 w-[0.3125rem] shrink-0 self-stretch rounded-full"
        style={{ backgroundColor: (todo.ownerUserId && todo.ownerAccentColor) || undefined }}
        aria-hidden
      />
      <button
        type="button"
        onClick={() => onBeginEdit(todo)}
        className="min-w-0 flex-1 self-stretch px-2.5 py-2.5 text-left"
        aria-label={`Edit ${todo.title}`}
      >
        <span className="block break-words text-lg font-medium leading-tight">{todo.title}</span>
        <TodoDetails todo={todo} />
      </button>
      {nextColumn && (
        <button
          type="button"
          onClick={onMove}
          className="btn btn-raised h-11 max-w-[8.5rem] gap-1 pl-3.5 pr-2.5"
          aria-label={`Move ${todo.title} to ${nextColumn}`}
        >
          <span className="truncate">{nextColumn}</span>
          <ChevronRightIcon className="h-4 w-4 shrink-0 stroke-2" />
        </button>
      )}
    </li>
  );
}

function KanbanColumn({
  columnId,
  label,
  color,
  todos,
  onDelete,
  onBeginEdit,
  animatingOutIds,
}: {
  columnId: string;
  label: string;
  color: string;
  todos: ProjectTodo[];
  onDelete: (id: string) => void;
  onBeginEdit?: (todo: ProjectTodo) => void;
  animatingOutIds: Set<string>;
}) {
  const { isOver, setNodeRef } = useDroppable({
    id: `${COLUMN_ID_PREFIX}${columnId}`,
    data: { columnId },
  });

  return (
    <div
      ref={setNodeRef}
      className={`min-w-[11.25rem] flex-1 rounded-t-lg transition-colors ${isOver ? "bg-accent/10" : ""}`}
    >
      <h4
        className="border-b-[3px] border-edge pb-2.5 text-lg font-semibold"
        style={color ? { borderColor: color } : undefined}
      >
        {label}
      </h4>
      <div className="min-h-[7.5rem] space-y-3 py-3">
        {todos.map((todo) => (
          <DraggableProjectCard
            key={todo.id}
            todo={todo}
            onDelete={onDelete}
            onBeginEdit={onBeginEdit}
            isCollapsing={animatingOutIds.has(todo.id)}
          />
        ))}
      </div>
    </div>
  );
}

function quantizeDuration(createdAt: Date, completedAt: Date): string {
  const ms = completedAt.getTime() - createdAt.getTime();
  const hours = differenceInHours(completedAt, createdAt);
  const days = differenceInDays(completedAt, createdAt);
  const weeks = differenceInWeeks(completedAt, createdAt);
  const months = differenceInMonths(completedAt, createdAt);
  const years = differenceInYears(completedAt, createdAt);

  if (years >= 1) return `${years} Year${years > 1 ? "s" : ""}`;
  if (months >= 1) return `${months} Month${months > 1 ? "s" : ""}`;
  if (weeks >= 1) return `${weeks} Week${weeks > 1 ? "s" : ""}`;
  if (days >= 1) return `${days} Day${days > 1 ? "s" : ""}`;
  if (hours >= 1) return `${hours} Hour${hours > 1 ? "s" : ""}`;
  return "< 1 Hour";
}

export default function ProjectsWidget({
  isExpanded,
  onExpandToggle,
}: ProjectsWidgetProps = {}) {
  const queryClient = useQueryClient();
  const isPhone = useIsPhone();
  const [showFilters, setShowFilters] = useState(false);
  const [phoneColumnId, setPhoneColumnId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [view, setView] = useState<"kanban" | "completions">("kanban");
  const [completionsTab, setCompletionsTab] = useState<"list" | "priority" | "time">("list");
  const [completeWindowIds, setCompleteWindowIds] = useState<Set<string>>(new Set());
  const [animatingOutIds, setAnimatingOutIds] = useState<Set<string>>(new Set());
  const [priorityFilter, setPriorityFilter] =
    useState<KanbanPriorityFilter>("all");
  const [ownerFilter, setOwnerFilter] = useState<"all" | "shared" | string>(
    "all"
  );
  const [newTodo, setNewTodo] = useState({
    title: "",
    priority: 2,
    status: "NOT_READY" as ProjectTodoStatus,
    ownerUserId: "" as string,
  });
  const [editingTodo, setEditingTodo] = useState<ProjectTodo | null>(null);
  const [editDraft, setEditDraft] = useState<{
    title: string;
    priority: 1 | 2 | 3;
    status: ProjectTodoStatus;
    ownerUserId: string;
  }>({
    title: "",
    priority: 2,
    status: "NOT_READY",
    ownerUserId: "",
  });

  const { data: todos = [], isLoading } = useQuery<ProjectTodo[]>({
    queryKey: ["projects"],
    queryFn: async () => {
      const res = await fetch("/api/widgets/projects");
      if (!res.ok) throw new Error("Failed to fetch projects");
      return res.json();
    },
  });

  const { data: counts = {} } = useQuery<Record<string, number>>({
    queryKey: ["projects-counts"],
    queryFn: async () => {
      const res = await fetch("/api/widgets/projects?counts=true");
      if (!res.ok) throw new Error("Failed to fetch counts");
      return res.json();
    },
  });

  const { data: completions = [] } = useQuery<ProjectTodo[]>({
    queryKey: ["projects-completions"],
    queryFn: async () => {
      const res = await fetch("/api/widgets/projects/completions");
      if (!res.ok) throw new Error("Failed to fetch completions");
      return res.json();
    },
    enabled: view === "completions",
  });

  const { data: prefs } = useQuery<{ projectsConfig?: unknown }>({
    queryKey: ["user-preferences"],
    queryFn: async () => {
      const res = await fetch("/api/user/preferences");
      if (!res.ok) throw new Error("Failed to fetch preferences");
      return res.json();
    },
  });

  const { data: assignableOwners = [] } = useQuery<AssignableOwner[]>({
    queryKey: ["projects-assignable-owners"],
    queryFn: async () => {
      const res = await fetch("/api/widgets/projects/assignable-owners");
      if (!res.ok) throw new Error("Failed to load owners");
      return res.json();
    },
  });

  const columns = useMemo(
    () => parseProjectsConfig(prefs?.projectsConfig),
    [prefs?.projectsConfig]
  );

  const filteredTodos = useMemo(() => {
    return todos.filter((todo) =>
      matchesKanbanFilters(todo, priorityFilter, ownerFilter)
    );
  }, [todos, priorityFilter, ownerFilter]);

  const kanbanFiltersActive =
    priorityFilter !== "all" || ownerFilter !== "all";

  const clearKanbanFilters = useCallback(() => {
    setPriorityFilter("all");
    setOwnerFilter("all");
  }, []);

  const todosByStatus = useMemo(() => {
    const map: Record<string, ProjectTodo[]> = {};
    for (const col of columns) {
      let filtered = filteredTodos.filter((t) => t.status === col.id);
      if (col.id === "COMPLETE") {
        filtered = filtered.filter((t) => completeWindowIds.has(t.id));
      }
      map[col.id] = filtered.sort((a, b) => {
        if (a.priority !== b.priority) return a.priority - b.priority;
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      });
    }
    return map;
  }, [filteredTodos, columns, completeWindowIds]);

  const createMutation = useMutation({
    mutationFn: async (body: {
      title: string;
      priority: number;
      status: ProjectTodoStatus;
      ownerUserId: string | null;
    }) => {
      const res = await fetch("/api/widgets/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("Failed to create project");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["projects-counts"] });
      setShowAddForm(false);
      setNewTodo({
        title: "",
        priority: 2,
        status: "NOT_READY",
        ownerUserId: "",
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: {
        status?: ProjectTodoStatus;
        title?: string;
        priority?: number;
        ownerUserId?: string | null;
      };
    }) => {
      const res = await fetch(`/api/widgets/projects/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to update project");
      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["projects-counts"] });
      queryClient.invalidateQueries({ queryKey: ["projects-completions"] });
      if (variables.data.status === "COMPLETE") {
        setCompleteWindowIds((prev) => new Set(prev).add(variables.id));
        setTimeout(() => {
          setAnimatingOutIds((prev) => new Set(prev).add(variables.id));
          setTimeout(() => {
            setCompleteWindowIds((prev) => {
              const next = new Set(prev);
              next.delete(variables.id);
              return next;
            });
            setAnimatingOutIds((prev) => {
              const next = new Set(prev);
              next.delete(variables.id);
              return next;
            });
          }, 500);
        }, 5000);
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/widgets/projects/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete project");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["projects-counts"] });
      queryClient.invalidateQueries({ queryKey: ["projects-completions"] });
    },
  });

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    })
  );

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      const { active, over } = event;
      if (over == null || typeof over.id !== "string") return;
      if (!over.id.startsWith(COLUMN_ID_PREFIX)) return;
      const toColumnId = over.id.slice(COLUMN_ID_PREFIX.length);
      const fromStatus = active.data.current?.status as ProjectTodoStatus | undefined;
      if (!fromStatus || fromStatus === toColumnId) return;

      const todo = todos.find((t) => t.id === active.id);
      if (!todo) return;

      updateMutation.mutate({
        id: todo.id,
        data: { status: toColumnId as ProjectTodoStatus },
      });
    },
    [todos, updateMutation]
  );

  const handleAddTodo = () => {
    if (!newTodo.title.trim()) return;
    createMutation.mutate({
      title: newTodo.title.trim(),
      priority: newTodo.priority,
      status: newTodo.status,
      ownerUserId: newTodo.ownerUserId === "" ? null : newTodo.ownerUserId,
    });
  };

  const beginEditTodo = useCallback((todo: ProjectTodo) => {
    const p = todo.priority;
    const safeP = (p === 1 || p === 2 || p === 3 ? p : 2) as 1 | 2 | 3;
    setEditingTodo(todo);
    setEditDraft({
      title: todo.title,
      priority: safeP,
      status: todo.status,
      ownerUserId: todo.ownerUserId ?? "",
    });
  }, []);

  const handleSaveEdit = () => {
    if (!editingTodo || !editDraft.title.trim()) return;
    updateMutation.mutate(
      {
        id: editingTodo.id,
        data: {
          title: editDraft.title.trim(),
          priority: editDraft.priority,
          status: editDraft.status,
          ownerUserId:
            editDraft.ownerUserId === "" ? null : editDraft.ownerUserId,
        },
      },
      { onSuccess: () => setEditingTodo(null) }
    );
  };

  useEffect(() => {
    if (view !== "kanban") setEditingTodo(null);
  }, [view]);

  const priorityChartData = useMemo(() => {
    const byPriority: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
    for (const c of completions) {
      const p = c.priority;
      if ([1, 2, 3].includes(p)) byPriority[p]++;
    }
    return [
      { name: "Priority 1", value: byPriority[1], fill: CHART_COLORS.priority1 },
      { name: "Priority 2", value: byPriority[2], fill: CHART_COLORS.priority2 },
      { name: "Priority 3", value: byPriority[3], fill: CHART_COLORS.priority3 },
    ].filter((d) => d.value > 0);
  }, [completions]);

  const timeChartDataByPriority = useMemo(() => {
    const byPriority: Record<number, Record<string, number>> = {
      1: {},
      2: {},
      3: {},
    };
    for (const c of completions) {
      if (!c.completedAt) continue;
      const created = parseISO(c.createdAt);
      const completed = parseISO(c.completedAt);
      const label = quantizeDuration(created, completed);
      const p = c.priority;
      if ([1, 2, 3].includes(p)) {
        byPriority[p][label] = (byPriority[p][label] ?? 0) + 1;
      }
    }
    return {
      1: Object.entries(byPriority[1]).map(([name, count]) => ({ name, count })),
      2: Object.entries(byPriority[2]).map(([name, count]) => ({ name, count })),
      3: Object.entries(byPriority[3]).map(([name, count]) => ({ name, count })),
    };
  }, [completions]);

  /** The first column holds todos nobody has started, so the summary and phone tabs call it Projects. */
  const columnName = (col: { id: string; label: string }) =>
    col.id === "NOT_READY" ? "Projects" : col.label;

  const phoneColumnIndex = Math.max(0, columns.findIndex((col) => col.id === phoneColumnId));
  const phoneColumn = columns[phoneColumnIndex];
  const phoneNextColumn = columns[phoneColumnIndex + 1];
  const phoneTodos = todosByStatus[phoneColumn.id] ?? [];

  /** One column at a time: four side by side don't fit a phone, and neither does dragging between them. */
  const phoneBoard = (
    <div>
      <div className="flex" role="group" aria-label="Kanban columns">
        {columns.map((col, i) => (
          <button
            key={col.id}
            type="button"
            onClick={() => setPhoneColumnId(col.id)}
            aria-pressed={i === phoneColumnIndex}
            className={`min-w-0 flex-1 border-b-[3px] px-1 pb-2 ${
              i === phoneColumnIndex ? "border-accent" : "border-line text-muted"
            }`}
          >
            <span className="block text-[1.1875rem] font-semibold">{todosByStatus[col.id]?.length ?? 0}</span>
            <span className="block truncate text-[0.9375rem] font-semibold">{columnName(col)}</span>
          </button>
        ))}
      </div>
      {phoneTodos.length === 0 ? (
        <p className="mt-5 text-lg text-muted">
          {phoneColumn.id === "COMPLETE" ? "Finished todos move to Completions." : "Nothing here."}
        </p>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {phoneTodos.map((todo) => (
            <PhoneProjectCard
              key={todo.id}
              todo={todo}
              nextColumn={phoneNextColumn?.label}
              onMove={() =>
                updateMutation.mutate({
                  id: todo.id,
                  data: { status: phoneNextColumn.id as ProjectTodoStatus },
                })
              }
              onBeginEdit={beginEditTodo}
            />
          ))}
        </ul>
      )}
    </div>
  );

  const kanbanContent = (
    <>
    <div className="split:space-y-5">
      <div
        className={`mb-4 flex-wrap items-center gap-x-5 gap-y-2 split:mb-0 split:flex ${showFilters ? "flex" : "hidden"}`}
       
        role="group"
        aria-label="Kanban filters"
      >
        <label className="flex items-center gap-2.5 text-[1.0625rem] text-muted">
          Priority
          <select
            value={priorityFilter}
            onChange={(e) =>
              setPriorityFilter(e.target.value as KanbanPriorityFilter)
            }
            className="field-select"
            aria-label="Filter by priority"
          >
            <option value="all">All</option>
            <option value="1">1</option>
            <option value="2">2</option>
            <option value="3">3</option>
          </select>
        </label>
        <label className="flex items-center gap-2.5 text-[1.0625rem] text-muted">
          Owner
          <select
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            className="field-select"
            aria-label="Filter by owner"
          >
            <option value="all">All</option>
            <option value="shared">Shared</option>
            {assignableOwners.map((u) => (
              <option key={u.id} value={u.id}>
                {ownerSelectLabel(u.firstName)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={clearKanbanFilters}
          disabled={!kanbanFiltersActive}
          className="btn btn-text -ml-4 split:ml-0"
        >
          Clear filters
        </button>
      </div>

      {showAddForm && (
        <FormSheet title="Add a todo" onClose={() => setShowAddForm(false)}>
          <input
            type="text"
            placeholder="Project (title)"
            value={newTodo.title}
            onChange={(e) =>
              setNewTodo((t) => ({ ...t, title: e.target.value }))
            }
            className="field"
            aria-label="Project title"
          />
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2.5 text-[1.0625rem]">
              Priority:
              <select
                value={newTodo.priority}
                onChange={(e) =>
                  setNewTodo((t) => ({
                    ...t,
                    priority: Number(e.target.value) as 1 | 2 | 3,
                  }))
                }
                className="field-select"
              >
                <option value={1}>1</option>
                <option value={2}>2</option>
                <option value={3}>3</option>
              </select>
            </label>
            <label className="flex items-center gap-2.5 text-[1.0625rem]">
              Status:
              <select
                value={newTodo.status}
                onChange={(e) =>
                  setNewTodo((t) => ({
                    ...t,
                    status: e.target.value as ProjectTodoStatus,
                  }))
                }
                className="field-select"
              >
                {columns.map((col) => (
                  <option key={col.id} value={col.id}>
                    {col.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2.5 text-[1.0625rem]">
              Owner:
              <select
                value={newTodo.ownerUserId}
                onChange={(e) =>
                  setNewTodo((t) => ({ ...t, ownerUserId: e.target.value }))
                }
                className="field-select min-w-32"
                aria-label="Owner"
              >
                <option value="">Shared</option>
                {assignableOwners.map((u) => (
                  <option key={u.id} value={u.id}>
                    {ownerSelectLabel(u.firstName)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button
            type="button"
            onClick={handleAddTodo}
            disabled={!newTodo.title.trim() || createMutation.isPending}
            className="btn btn-primary"
          >
            Add
          </button>
        </FormSheet>
      )}

      {isLoading ? (
        <div className="text-lg text-muted">Loading...</div>
      ) : isPhone ? (
        phoneBoard
      ) : (
        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
          <div className="flex gap-3.5 overflow-x-auto pb-2">
            {columns.map((col) => (
              <KanbanColumn
                key={col.id}
                columnId={col.id}
                label={col.label}
                color={col.color}
                todos={todosByStatus[col.id] ?? []}
                onDelete={(id) => deleteMutation.mutate(id)}
                onBeginEdit={beginEditTodo}
                animatingOutIds={animatingOutIds}
              />
            ))}
          </div>
        </DndContext>
      )}
    </div>

    {editingTodo && (
      <Dialog label="Edit todo" onClose={() => setEditingTodo(null)}>
        <h4 className="text-xl font-semibold">Edit todo</h4>
        <input
          type="text"
          value={editDraft.title}
          onChange={(e) =>
            setEditDraft((d) => ({ ...d, title: e.target.value }))
          }
          className="field"
          aria-label="Todo title"
          autoFocus={!isPhone}
        />
        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2.5 text-[1.0625rem]">
            Priority:
            <select
              value={editDraft.priority}
              onChange={(e) =>
                setEditDraft((d) => ({
                  ...d,
                  priority: Number(e.target.value) as 1 | 2 | 3,
                }))
              }
              className="field-select"
            >
              <option value={1}>1</option>
              <option value={2}>2</option>
              <option value={3}>3</option>
            </select>
          </label>
          <label className="flex items-center gap-2.5 text-[1.0625rem]">
            Status:
            <select
              value={editDraft.status}
              onChange={(e) =>
                setEditDraft((d) => ({
                  ...d,
                  status: e.target.value as ProjectTodoStatus,
                }))
              }
              className="field-select"
            >
              {columns.map((col) => (
                <option key={col.id} value={col.id}>
                  {col.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2.5 text-[1.0625rem]">
            Owner:
            <select
              value={editDraft.ownerUserId}
              onChange={(e) =>
                setEditDraft((d) => ({ ...d, ownerUserId: e.target.value }))
              }
              className="field-select min-w-32"
              aria-label="Owner"
            >
              <option value="">Shared</option>
              {assignableOwners.map((u) => (
                <option key={u.id} value={u.id}>
                  {ownerSelectLabel(u.firstName)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              deleteMutation.mutate(editingTodo.id);
              setEditingTodo(null);
            }}
            className="btn-icon -ml-3 mr-auto text-danger split:hidden"
            aria-label={`Delete ${editingTodo.title}`}
          >
            <TrashIcon className="h-[1.375rem] w-[1.375rem]" />
          </button>
          <button
            type="button"
            onClick={() => setEditingTodo(null)}
            className="btn btn-raised"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSaveEdit}
            disabled={!editDraft.title.trim() || updateMutation.isPending}
            className="btn btn-primary"
          >
            Save
          </button>
        </div>
      </Dialog>
    )}
    </>
  );

  const completionsContent = (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2.5">
        {COMPLETION_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setCompletionsTab(tab.id)}
            aria-pressed={completionsTab === tab.id}
            className={`btn ${completionsTab === tab.id ? "bg-ink text-canvas" : "btn-secondary"}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {completionsTab === "list" && (
        <ul>
          {completions.length === 0 ? (
            <li className="text-lg text-muted">No completed projects yet.</li>
          ) : (
            completions.map((c) => {
              const initP = c.initialPriority ?? c.priority;
              const endP = c.priority;
              const priorityChange =
                initP !== endP
                  ? initP < endP
                    ? `${initP}↑${endP}`
                    : `${initP}↓${endP}`
                  : null;
              return (
                <li
                  key={c.id}
                  className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-1 border-t border-line py-2 text-base"
                >
                  <span className="text-[1.3125rem] font-medium">{c.title}</span>
                  <span className="text-muted">P{c.priority}</span>
                  <span className="text-muted">
                    {c.ownerUserId
                      ? ownerSelectLabel(c.ownerFirstName)
                      : "Shared"}
                  </span>
                  {priorityChange && (
                    <span className="text-accent">{priorityChange}</span>
                  )}
                  <span className="text-muted">
                    Created: {format(parseISO(c.createdAt), "MMM d, yyyy")}
                  </span>
                  <span className="text-muted">
                    Completed: {c.completedAt && format(parseISO(c.completedAt), "MMM d, yyyy")}
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteMutation.mutate(c.id)}
                    className="btn-icon -mr-3 ml-auto hover:text-danger"
                    aria-label={`Remove ${c.title} from completions`}
                  >
                    <TrashIcon className="h-[1.375rem] w-[1.375rem]" />
                  </button>
                </li>
              );
            })
          )}
        </ul>
      )}

      {completionsTab === "priority" && (
        <div className="h-80 text-[1.0625rem]">
          {priorityChartData.length === 0 ? (
            <p className="text-lg text-muted">No data for pie chart.</p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={priorityChartData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius="70%"
                  stroke="rgb(var(--c-canvas))"
                  isAnimationActive={false}
                  label={({ name, value }) => `${name}: ${value}`}
                >
                  {priorityChartData.map((entry, index) => (
                    <Cell key={index} fill={entry.fill} />
                  ))}
                </Pie>
                <Tooltip {...CHART_TOOLTIP} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      )}

      {completionsTab === "time" && (
        <div className="space-y-6">
          {([1, 2, 3] as const).map((p) => {
            const data = timeChartDataByPriority[p];
            if (!data || data.length === 0) return null;
            return (
              <div key={p}>
                <h4 className="mb-2 text-lg font-semibold text-muted">
                  Priority {p} completions by duration
                </h4>
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data} margin={{ top: 5, right: 5, left: 5, bottom: 5 }}>
                      <XAxis dataKey="name" tick={CHART_TICK} stroke={CHART_COLORS.line} />
                      <YAxis allowDecimals={false} tick={CHART_TICK} stroke={CHART_COLORS.line} />
                      <Tooltip {...CHART_TOOLTIP} />
                      <Bar dataKey="count" fill={CHART_COLORS.priority1} name="Count" maxBarSize={72} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            );
          })}
          {[1, 2, 3].every(
            (p) => !timeChartDataByPriority[p as 1 | 2 | 3]?.length
          ) && (
            <p className="text-lg text-muted">No duration data yet.</p>
          )}
        </div>
      )}
    </div>
  );

  const kanbanActions = (
    <>
      <button
        type="button"
        onClick={() => setShowFilters(!showFilters)}
        aria-expanded={showFilters}
        className={`btn split:hidden ${kanbanFiltersActive ? "bg-ink text-canvas" : "btn-secondary"}`}
      >
        Filter
      </button>
      <button type="button" onClick={() => setView("completions")} className="btn btn-secondary">
        <span>
          <span className="hidden split:inline">View </span>Completions
        </span>
      </button>
    </>
  );
  const completionsActions = (
    <button type="button" onClick={() => setView("kanban")} className="btn btn-secondary">
      Back to kanban
    </button>
  );

  const startedColumns = columns.filter((col) => col.id !== "NOT_READY" && col.id !== "COMPLETE");

  const summary = (
    <dl>
      {columns
        .filter((col) => col.id !== "COMPLETE")
        .map((col) => (
          <div
            key={col.id}
            className={`flex items-baseline justify-between gap-3 ${
              isExpanded ? "border-t border-edge text-xl leading-[3.125rem]" : "text-lg leading-[2.125rem]"
            }`}
          >
            <dt className="min-w-0 truncate text-muted">
              {columnName(col)}
            </dt>
            <dd className={`font-medium tabular-nums ${isExpanded ? "text-3xl" : "text-[1.625rem]"}`}>
              {counts[col.id] ?? 0}
            </dd>
          </div>
        ))}
    </dl>
  );

  return (
    <Widget
      name="Projects"
      expandedTitle={view === "completions" ? "Completions" : "Kanban"}
      expandedActions={view === "completions" ? completionsActions : kanbanActions}
      expandedContent={view === "completions" ? completionsContent : kanbanContent}
      addAction={
        view === "kanban"
          ? { label: "Add Todo", isOpen: showAddForm, onToggle: () => setShowAddForm(!showAddForm) }
          : undefined
      }
      phone={{
        tile: (
          <PhoneSummaryRow
            name="Projects"
            detail={startedColumns.map((col) => `${counts[col.id] ?? 0} in ${col.label}`).join(" · ")}
            value={counts.NOT_READY ?? 0}
          />
        ),
        title: view === "completions" ? "Completions" : "Projects",
        subtitle:
          view === "completions"
            ? undefined
            : `${startedColumns.reduce((sum, col) => sum + (counts[col.id] ?? 0), 0)} under way`,
      }}
      isExpanded={isExpanded}
      onExpandToggle={onExpandToggle}
    >
      {summary}
    </Widget>
  );
}
