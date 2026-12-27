"use client";

import { useMemo, useState, useCallback } from "react";
import Dialog from "@/components/ui/Dialog";
import FormSheet from "@/components/ui/FormSheet";
import Widget from "@/components/ui/Widget";
import { format, addDays, parseISO } from "date-fns";
import { getClientTimeContext } from "@/lib/timezone-eval";
import { useIsPhone } from "@/lib/hooks/useIsPhone";
import { useLocalToday } from "@/lib/hooks/useLocalToday";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  TrashIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@heroicons/react/24/outline";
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
import { parseIngredientsText } from "@/lib/parse-ingredient";

interface Dinner {
  id: string;
  date: string;
  mealName: string;
  description: string | null;
  url: string | null;
  ingredients: string | null;
  isComplete: boolean;
  orderIndex: number;
  linkedDinnerId: string | null;
}

interface RotationItem {
  id: string;
  mealName: string;
  description: string | null;
  url: string | null;
  ingredients: string | null;
}

/** The details a meal carries between the weekly plan, Recent and Rotation. */
interface MealDetails {
  mealName: string;
  description?: string;
  url?: string;
  ingredients?: string;
}

function isValidHttpUrl(s: string): boolean {
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function DraggableDinner({
  dinner,
  fromSlotIndex,
  onDelete,
  onEdit,
}: {
  dinner: Dinner;
  fromSlotIndex: number;
  onDelete: (id: string) => void;
  onEdit: (id: string) => void;
}) {
  const isPhone = useIsPhone();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    isDragging,
  } = useDraggable({
    id: dinner.id,
    data: { fromSlotIndex },
  });
  const style = transform
    ? { transform: CSS.Translate.toString(transform) }
    : undefined;

  const grip = (
    <svg viewBox="0 0 24 24" className="h-[1.375rem] w-[1.375rem] shrink-0 fill-muted" aria-hidden>
      {[6, 12, 18].flatMap((y) => [9, 15].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r={1.4} />))}
    </svg>
  );

  // On phones the list scrolls under the finger, so only the grip drags, and a tap edits.
  if (isPhone) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className={`flex h-full items-center rounded-xl ${isDragging ? "relative z-10 bg-raised shadow-lg" : ""}`}
      >
        <button
          type="button"
          onClick={() => onEdit(dinner.id)}
          className="flex min-w-0 flex-1 flex-col justify-center self-stretch py-2 pl-1 text-left"
          aria-label={`Edit ${dinner.mealName}`}
        >
          <span className="max-w-full break-words text-[1.1875rem] font-medium leading-snug">
            {dinner.mealName}
          </span>
          {dinner.description && (
            <span className="max-w-full truncate text-[0.9375rem] text-muted">{dinner.description}</span>
          )}
        </button>
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...listeners}
          {...attributes}
          data-no-swipe
          className="btn-icon touch-none"
          aria-label={`Move ${dinner.mealName} to another night`}
        >
          {grip}
        </button>
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onDoubleClick={() => onEdit(dinner.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target === e.currentTarget) onEdit(dinner.id);
      }}
      title="Double-click to edit"
      className={`flex h-full touch-none select-none items-center gap-4 rounded-xl ${
        isDragging ? "relative z-10 cursor-grabbing bg-raised shadow-lg" : "cursor-grab"
      }`}
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-4 pl-3">
        <span className="min-w-0 break-words text-[1.3125rem] font-medium leading-snug">
          {dinner.mealName}
        </span>
        {dinner.description && (
          <span className="min-w-0 truncate text-[1.0625rem] text-muted">{dinner.description}</span>
        )}
      </div>
      {grip}
      <button
        type="button"
        onClick={() => onDelete(dinner.id)}
        onDoubleClick={(e) => e.stopPropagation()}
        className="btn-icon hover:text-danger"
        aria-label={`Delete ${dinner.mealName}`}
      >
        <TrashIcon className="h-[1.375rem] w-[1.375rem]" />
      </button>
    </div>
  );
}

const SLOT_ID_PREFIX = "slot-";

function SlotRow({
  slotIndex,
  date,
  dinner,
  onDelete,
  onDoubleClick,
}: {
  slotIndex: number;
  date: Date;
  dinner: Dinner | null;
  onDelete: (id: string) => void;
  onDoubleClick: (id: string) => void;
}) {
  const { isOver, setNodeRef } = useDroppable({
    id: `${SLOT_ID_PREFIX}${slotIndex}`,
    data: { slotIndex },
  });

  return (
    <div className="flex min-h-[4.375rem] items-center border-t border-line first:border-t-0 split:min-h-16 split:flex-1 split:first:border-t split:max-h-[5.25rem]">
      <div className="w-[3.375rem] shrink-0 split:flex split:w-28 split:items-center">
        <div
          className={`text-[1.0625rem] font-semibold split:w-14 split:text-[1.3125rem] ${slotIndex === 0 ? "text-accent" : ""}`}
        >
          {format(date, "EEE")}
        </div>
        <div className="text-[0.9375rem] text-muted split:text-[1.0625rem]">{format(date, "M/d")}</div>
      </div>
      <div
        ref={setNodeRef}
        className={`min-w-0 flex-1 self-stretch rounded-xl transition-colors ${isOver ? "bg-accent/20" : ""}`}
      >
        {dinner ? (
          <DraggableDinner
            dinner={dinner}
            fromSlotIndex={slotIndex}
            onDelete={onDelete}
            onEdit={onDoubleClick}
          />
        ) : (
          <div className="flex h-full items-center pl-1 text-[1.0625rem] text-muted split:pl-3 split:text-lg">Empty</div>
        )}
      </div>
    </div>
  );
}

interface DinnersWidgetProps {
  isExpanded?: boolean;
  onExpandToggle?: () => void;
}

export default function DinnersWidget({
  isExpanded,
  onExpandToggle,
}: DinnersWidgetProps = {}) {
  const queryClient = useQueryClient();
  const isPhone = useIsPhone();
  const [showAddForm, setShowAddForm] = useState(false);
  const [newMeal, setNewMeal] = useState({
    mealName: "",
    description: "",
    url: "",
    ingredients: "",
  });
  const [view, setView] = useState<"weekly" | "edit" | "rotation" | "recent">("weekly");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    mealName: "",
    description: "",
    url: "",
    ingredients: "",
  });
  const [addToDinnerDialogItem, setAddToDinnerDialogItem] =
    useState<RotationItem | null>(null);
  const [removeFromRotationId, setRemoveFromRotationId] = useState<string | null>(null);
  const [selectedRecentDinner, setSelectedRecentDinner] = useState<Dinner | null>(null);

  // Rolls over at local midnight so the 7-day window never goes stale on an open page.
  const today = useLocalToday();

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    })
  );
  const dates = useMemo(
    () => [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(today, i)),
    [today]
  );

  const { data: dinners = [], isLoading } = useQuery<Dinner[]>({
    queryKey: ["dinners", format(today, "yyyy-MM-dd")],
    queryFn: async () => {
      const startDate = format(today, "yyyy-MM-dd");
      const endDate = format(addDays(today, 6), "yyyy-MM-dd");
      const ctx = getClientTimeContext();
      const res = await fetch(
        `/api/widgets/dinners?startDate=${startDate}&endDate=${endDate}&timezone=${encodeURIComponent(ctx.timezone)}`
      );
      if (!res.ok) throw new Error("Failed to fetch dinners");
      return res.json();
    },
  });

  const { data: rotationItems = [] } = useQuery<RotationItem[]>({
    queryKey: ["dinners-rotation"],
    queryFn: async () => {
      const res = await fetch("/api/widgets/dinners/rotation");
      if (!res.ok) throw new Error("Failed to fetch rotation");
      return res.json();
    },
  });

  const { data: recentDinners = [] } = useQuery<Dinner[]>({
    queryKey: ["dinners-recent", format(today, "yyyy-MM-dd")],
    queryFn: async () => {
      const asOf = format(today, "yyyy-MM-dd");
      const ctx = getClientTimeContext();
      const res = await fetch(
        `/api/widgets/dinners/recent?asOf=${asOf}&timezone=${encodeURIComponent(ctx.timezone)}`
      );
      if (!res.ok) throw new Error("Failed to fetch recent dinners");
      return res.json();
    },
    enabled: view === "recent",
  });

  const slots = useMemo(() => {
    const toLocalDateStr = (d: Dinner) =>
      format(parseISO(d.date), "yyyy-MM-dd");
    return dates.map((dt) => {
      const target = format(dt, "yyyy-MM-dd");
      const candidates = dinners
        .filter((d) => toLocalDateStr(d) === target)
        .sort((a, b) => a.orderIndex - b.orderIndex);
      return candidates[0] ?? null;
    });
  }, [dinners, dates]);

  const createMutation = useMutation({
    mutationFn: async (body: {
      mealName: string;
      description?: string;
      url?: string | null;
      ingredients?: string | null;
      date: string;
    }) => {
      const res = await fetch("/api/widgets/dinners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("Failed to create dinner");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dinners"] });
      setShowAddForm(false);
      setNewMeal({
        mealName: "",
        description: "",
        url: "",
        ingredients: "",
      });
      setAddToDinnerDialogItem(null);
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: Partial<Dinner>;
    }) => {
      const res = await fetch(`/api/widgets/dinners/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to update dinner");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dinners"] });
      setEditingId(null);
      setView("weekly");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/widgets/dinners/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to delete dinner");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dinners"] });
    },
  });

  const addToRotationMutation = useMutation({
    mutationFn: async (body: MealDetails) => {
      const res = await fetch("/api/widgets/dinners/rotation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("Failed to add to rotation");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dinners-rotation"] });
    },
  });

  const removeFromRotationMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/widgets/dinners/rotation/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to remove from rotation");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dinners-rotation"] });
      setRemoveFromRotationId(null);
    },
  });

  const sendToGroceriesMutation = useMutation({
    mutationFn: async (ingredientsText: string) => {
      const parsed = parseIngredientsText(ingredientsText);
      if (parsed.length === 0) throw new Error("No ingredients to add");
      for (const p of parsed) {
        const res = await fetch("/api/widgets/groceries", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            itemName: p.item,
            category: "Other",
            quantity: p.quantity,
          }),
        });
        if (!res.ok) throw new Error("Failed to add to groceries");
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["groceries"] });
    },
  });

  /**
   * First empty night in the 7-day window, or null when every night is planned.
   * Never stack a second meal on a night: the plan shows one meal per night, so it would be hidden.
   */
  const getNextAvailableDate = (): string | null => {
    const firstEmpty = slots.findIndex((s) => s === null);
    return firstEmpty >= 0 ? format(dates[firstEmpty], "yyyy-MM-dd") : null;
  };
  const weekIsFull = slots.every((s) => s !== null);
  const weekFullNote = (
    <p className="text-base text-accent">
      All 7 nights are planned. Remove or move a meal to free a night.
    </p>
  );

  const handleAddMeal = () => {
    if (!newMeal.mealName.trim()) return;
    const date = getNextAvailableDate();
    if (!date) return;
    createMutation.mutate({
      mealName: newMeal.mealName.trim(),
      description: newMeal.description.trim() || undefined,
      url: newMeal.url.trim() || undefined,
      ingredients: newMeal.ingredients.trim() || undefined,
      date,
    });
  };

  const handleAddFromRotation = () => {
    if (!addToDinnerDialogItem) return;
    const date = getNextAvailableDate();
    if (!date) return;
    createMutation.mutate({
      mealName: addToDinnerDialogItem.mealName,
      description: addToDinnerDialogItem.description ?? undefined,
      url: addToDinnerDialogItem.url ?? undefined,
      ingredients: addToDinnerDialogItem.ingredients ?? undefined,
      date,
    });
  };

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      const { active, over } = event;
      if (over == null || typeof over.id !== "string") return;
      const fromSlot = active.data.current?.fromSlotIndex as number | undefined;
      if (typeof fromSlot !== "number" || fromSlot < 0) return;

      let toSlot: number;
      if (over.id.startsWith(SLOT_ID_PREFIX)) {
        toSlot = parseInt(over.id.slice(SLOT_ID_PREFIX.length), 10);
      } else {
        toSlot = slots.findIndex((s) => s?.id === over.id);
      }
      if (Number.isNaN(toSlot) || toSlot < 0) return;
      if (fromSlot === toSlot) return;

      const movedDinner = slots[fromSlot] ?? null;
      if (!movedDinner) return;
      const occupant = slots[toSlot] ?? null;

      const updates: { id: string; date: string }[] = [
        { id: movedDinner.id, date: format(dates[toSlot], "yyyy-MM-dd") },
      ];
      if (occupant) {
        updates.push({
          id: occupant.id,
          date: format(dates[fromSlot], "yyyy-MM-dd"),
        });
      }

      for (const { id, date } of updates) {
        await updateMutation.mutateAsync({ id, data: { date } });
      }
      queryClient.invalidateQueries({ queryKey: ["dinners"] });
    },
    [slots, dates, updateMutation, queryClient]
  );

  const loadDinnerIntoEditForm = (d: Dinner) => {
    setEditingId(d.id);
    setEditForm({
      mealName: d.mealName,
      description: d.description ?? "",
      url: d.url ?? "",
      ingredients: d.ingredients ?? "",
    });
    setView("edit");
  };

  const handleDoubleClick = (id: string) => {
    const d = dinners.find((x) => x.id === id);
    if (d) loadDinnerIntoEditForm(d);
  };

  const currentSlotIndex = editingId
    ? slots.findIndex((s) => s?.id === editingId)
    : -1;
  const prevSlotIndex =
    currentSlotIndex > 0
      ? (() => {
          for (let i = currentSlotIndex - 1; i >= 0; i--) {
            if (slots[i] !== null) return i;
          }
          return -1;
        })()
      : -1;
  const nextSlotIndex =
    currentSlotIndex >= 0 && currentSlotIndex < slots.length - 1
      ? (() => {
          for (let i = currentSlotIndex + 1; i < slots.length; i++) {
            if (slots[i] !== null) return i;
          }
          return -1;
        })()
      : -1;

  const handlePrevDinner = () => {
    if (prevSlotIndex < 0) return;
    const d = slots[prevSlotIndex];
    if (d) loadDinnerIntoEditForm(d);
  };

  const handleNextDinner = () => {
    if (nextSlotIndex < 0) return;
    const d = slots[nextSlotIndex];
    if (d) loadDinnerIntoEditForm(d);
  };

  const handleSaveEdit = () => {
    if (!editingId) return;
    updateMutation.mutate({
      id: editingId,
      data: {
        mealName: editForm.mealName.trim(),
        description: editForm.description.trim() || null,
        url: editForm.url.trim() || null,
        ingredients: editForm.ingredients.trim() || null,
      },
    });
  };

  const handleAddToRotationFromEdit = async () => {
    if (!editForm.mealName.trim()) return;
    try {
      await addToRotationMutation.mutateAsync({
        mealName: editForm.mealName.trim(),
        description: editForm.description.trim() || undefined,
        url: editForm.url.trim() || undefined,
        ingredients: editForm.ingredients.trim() || undefined,
      });
      await queryClient.refetchQueries({ queryKey: ["dinners-rotation"] });
      setEditingId(null);
      setView("rotation");
    } catch {
      // Mutation already surfaces error
    }
  };

  const tonightDinner = slots[0] ?? null;

  const currentContent = (
    <>
      <div className="text-base font-semibold text-accent split:text-lg">Tonight&apos;s meal</div>
      {tonightDinner ? (
        <>
          <div
            className={`mt-1 break-words font-medium tracking-[-0.025em] ${
              isExpanded ? "text-4xl leading-[1.14]" : "text-[1.8125rem] leading-[1.2] split:text-5xl split:leading-[1.12]"
            }`}
          >
            {tonightDinner.mealName}
          </div>
          {tonightDinner.description && (
            <div className={`text-muted split:text-[1.1875rem] ${isExpanded ? "mt-3" : "mt-0.5 split:mt-1.5"}`}>
              {tonightDinner.description}
            </div>
          )}
        </>
      ) : (
        <div className="mt-1.5 text-[1.3125rem] text-muted">No dinner planned for tonight</div>
      )}
    </>
  );

  const closeEdit = () => {
    setEditingId(null);
    setView("weekly");
  };
  const dinnerStepButtons = (
    <>
      <button
        type="button"
        onClick={handlePrevDinner}
        disabled={prevSlotIndex < 0}
        className={isPhone ? "btn-icon" : "btn btn-secondary px-3.5"}
        aria-label="Previous dinner"
      >
        <ChevronLeftIcon className="h-5 w-5" />
      </button>
      <button
        type="button"
        onClick={handleNextDinner}
        disabled={nextSlotIndex < 0}
        className={isPhone ? "btn-icon" : "btn btn-secondary px-3.5"}
        aria-label="Next dinner"
      >
        <ChevronRightIcon className="h-5 w-5" />
      </button>
    </>
  );
  const phoneEditActions = editingId && (
    <>
      {dinnerStepButtons}
      <button
        type="button"
        onClick={() => {
          deleteMutation.mutate(editingId);
          closeEdit();
        }}
        className="btn-icon -mr-3 text-danger"
        aria-label={`Delete ${editForm.mealName}`}
      >
        <TrashIcon className="h-[1.375rem] w-[1.375rem]" />
      </button>
    </>
  );

  const editViewContent = editingId && (
    <FormSheet
      title={currentSlotIndex >= 0 ? `${format(dates[currentSlotIndex], "EEEE")}'s dinner` : "Edit dinner"}
      titleActions={phoneEditActions}
      onClose={closeEdit}
    >
      <input
        type="text"
        placeholder="Meal name"
        value={editForm.mealName}
        onChange={(e) =>
          setEditForm((f) => ({ ...f, mealName: e.target.value }))
        }
        className="field"
      />
      <input
        type="text"
        placeholder="Description (optional)"
        value={editForm.description}
        onChange={(e) =>
          setEditForm((f) => ({ ...f, description: e.target.value }))
        }
        className="field"
      />
      <input
        type="url"
        placeholder="Recipe URL (optional)"
        value={editForm.url}
        onChange={(e) => setEditForm((f) => ({ ...f, url: e.target.value }))}
        className="field"
      />
      {editForm.url.trim() && isValidHttpUrl(editForm.url.trim()) && (
        <a
          href={editForm.url.trim()}
          target="_blank"
          rel="noopener noreferrer"
          className="self-start text-[1.0625rem] font-semibold text-accent hover:text-accent/80"
        >
          Open recipe in new window
        </a>
      )}
      <textarea
        placeholder="Ingredients (optional — for grocery list later)"
        value={editForm.ingredients}
        onChange={(e) =>
          setEditForm((f) => ({ ...f, ingredients: e.target.value }))
        }
        rows={3}
        className="field min-h-24 resize-y"
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleSaveEdit}
          disabled={!editForm.mealName.trim() || updateMutation.isPending}
          className="btn btn-primary"
        >
          Save
        </button>
        <button
          type="button"
          onClick={handleAddToRotationFromEdit}
          disabled={!editForm.mealName.trim() || addToRotationMutation.isPending}
          className="btn btn-raised"
        >
          Add to Rotation
        </button>
        <button
          type="button"
          onClick={() => sendToGroceriesMutation.mutate(editForm.ingredients)}
          disabled={
            !editForm.ingredients.trim() || sendToGroceriesMutation.isPending
          }
          className="btn btn-raised"
        >
          Send to Groceries
        </button>
        <button
          type="button"
          onClick={closeEdit}
          className="btn btn-raised"
        >
          Cancel
        </button>
      </div>
    </FormSheet>
  );

  const rotationViewContent =
    rotationItems.length === 0 ? (
      <p className="text-lg text-muted">No items in rotation yet.</p>
    ) : (
      <ul className="grid grid-cols-1 gap-3 split:grid-cols-3">
        {rotationItems.map((item) => (
          <li
            key={item.id}
            className="flex min-h-[4.875rem] min-w-0 cursor-pointer items-center rounded-[0.875rem] bg-control pl-4 transition-colors hover:bg-raised"
            onClick={() => setAddToDinnerDialogItem(item)}
          >
            <div className="min-w-0 flex-1 py-3">
              <div className="truncate text-lg font-medium">{item.mealName}</div>
              {item.description && (
                <div className="mt-0.5 truncate text-base text-muted">{item.description}</div>
              )}
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setRemoveFromRotationId(item.id);
              }}
              className="btn-icon hover:text-danger"
              aria-label={`Remove ${item.mealName} from rotation`}
            >
              <TrashIcon className="h-5 w-5" />
            </button>
          </li>
        ))}
      </ul>
    );

  const handleAddBackFromRecent = () => {
    if (!selectedRecentDinner) return;
    const date = getNextAvailableDate();
    if (!date) return;
    updateMutation.mutate(
      { id: selectedRecentDinner.id, data: { date } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["dinners-recent"] });
          setSelectedRecentDinner(null);
          setView("weekly");
        },
      }
    );
  };

  const handleAddToRotationFromRecent = async () => {
    if (!selectedRecentDinner) return;
    try {
      await addToRotationMutation.mutateAsync({
        mealName: selectedRecentDinner.mealName,
        description: selectedRecentDinner.description ?? undefined,
        url: selectedRecentDinner.url ?? undefined,
        ingredients: selectedRecentDinner.ingredients ?? undefined,
      });
      setSelectedRecentDinner(null);
    } catch {
      // Mutation already surfaces error
    }
  };

  const recentViewContent = (
    <>
      <p className="mb-4 text-[1.0625rem] text-muted">
        Meals from the past 7 days. {isPhone ? "Tap a meal" : "Double-click"} to add back or add to rotation.
      </p>
      <ul>
        {recentDinners.map((dinner) => (
          <li
            key={dinner.id}
            className="flex min-h-16 cursor-pointer select-none items-center gap-4 border-t border-line hover:bg-control/50"
            onClick={isPhone ? () => setSelectedRecentDinner(dinner) : undefined}
            onDoubleClick={() => setSelectedRecentDinner(dinner)}
          >
            <span className="w-24 shrink-0 text-[1.0625rem] split:w-28 text-muted">
              {format(parseISO(dinner.date), "EEE M/d")}
            </span>
            <span className="min-w-0 break-words text-[1.3125rem] font-medium">{dinner.mealName}</span>
            {dinner.description && (
              <span className="hidden min-w-0 truncate text-[1.0625rem] text-muted split:inline">
                {dinner.description}
              </span>
            )}
          </li>
        ))}
      </ul>
      {recentDinners.length === 0 && <p className="text-lg text-muted">No recent meals.</p>}
    </>
  );

  const weeklyContent = (
    <div className="flex flex-1 flex-col gap-4">
      {showAddForm && (
        <FormSheet title="Add a meal" onClose={() => setShowAddForm(false)}>
          <input
            type="text"
            placeholder="Meal name"
            value={newMeal.mealName}
            onChange={(e) =>
              setNewMeal((m) => ({ ...m, mealName: e.target.value }))
            }
            className="field"
          />
          <input
            type="text"
            placeholder="Description (optional)"
            value={newMeal.description}
            onChange={(e) =>
              setNewMeal((m) => ({ ...m, description: e.target.value }))
            }
            className="field"
          />
          <input
            type="url"
            placeholder="Recipe URL (optional)"
            value={newMeal.url}
            onChange={(e) =>
              setNewMeal((m) => ({ ...m, url: e.target.value }))
            }
            className="field"
          />
          {newMeal.url.trim() && isValidHttpUrl(newMeal.url.trim()) && (
            <a
              href={newMeal.url.trim()}
              target="_blank"
              rel="noopener noreferrer"
              className="self-start text-[1.0625rem] font-semibold text-accent hover:text-accent/80"
            >
              Open recipe in new window
            </a>
          )}
          <textarea
            placeholder="Ingredients (optional — for grocery list later)"
            value={newMeal.ingredients}
            onChange={(e) =>
              setNewMeal((m) => ({ ...m, ingredients: e.target.value }))
            }
            rows={3}
            className="field min-h-24 resize-y"
          />
          {weekIsFull && weekFullNote}
          <button
            type="button"
            onClick={handleAddMeal}
            disabled={
              !newMeal.mealName.trim() || createMutation.isPending || weekIsFull
            }
            className="btn btn-primary"
          >
            Add
          </button>
        </FormSheet>
      )}

      {isLoading ? (
        <div className="text-lg text-muted">Loading...</div>
      ) : (
        <DndContext
          sensors={sensors}
          onDragEnd={handleDragEnd}
        >
          <div className="flex flex-1 flex-col">
            {dates.map((date, i) => (
              <SlotRow
                key={format(date, "yyyy-MM-dd")}
                slotIndex={i}
                date={date}
                dinner={slots[i] ?? null}
                onDelete={(id) => deleteMutation.mutate(id)}
                onDoubleClick={handleDoubleClick}
              />
            ))}
          </div>
        </DndContext>
      )}
    </div>
  );

  const backButton = (
    <button type="button" onClick={() => setView("weekly")} className="btn btn-secondary">
      Back to weekly plan
    </button>
  );
  const views = {
    weekly: {
      title: "Weekly Plan",
      actions: (
        <>
          <button type="button" onClick={() => setView("recent")} className="btn btn-secondary">
            Recent
          </button>
          <button type="button" onClick={() => setView("rotation")} className="btn btn-secondary">
            Rotation
          </button>
        </>
      ),
      content: weeklyContent,
    },
    edit: {
      title: "Edit dinner",
      actions: dinnerStepButtons,
      content: editViewContent,
    },
    rotation: { title: "Rotation", actions: backButton, content: rotationViewContent },
    recent: { title: "Recent", actions: backButton, content: recentViewContent },
  };

  // On phones, editing happens in a sheet over the weekly plan.
  const shownView = isPhone && view === "edit" ? "weekly" : view;

  return (
    <>
      <Widget
        name="Dinners"
        expandedTitle={views[shownView].title}
        expandedActions={views[shownView].actions}
        addAction={
          shownView === "weekly"
            ? { label: "Add Meal", isOpen: showAddForm, onToggle: () => setShowAddForm(!showAddForm) }
            : undefined
        }
        expandedContent={
          <>
            {views[shownView].content}
            {isPhone && editViewContent}
          </>
        }
        phone={{
          tile: <div className="pb-3.5 pt-4">{currentContent}</div>,
          title: shownView === "weekly" ? "Dinners" : views[shownView].title,
          subtitle: shownView === "weekly" ? "Weekly plan" : undefined,
        }}
        isExpanded={isExpanded}
        onExpandToggle={onExpandToggle}
      >
        {currentContent}
      </Widget>

      {addToDinnerDialogItem && (
        <Dialog label="Add to dinner list" onClose={() => setAddToDinnerDialogItem(null)}>
          <p>
            Add &quot;{addToDinnerDialogItem.mealName}&quot; to the dinner list?
          </p>
          {weekIsFull && weekFullNote}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setAddToDinnerDialogItem(null)}
              className="btn btn-raised"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleAddFromRotation}
              disabled={createMutation.isPending || weekIsFull}
              className="btn btn-primary"
            >
              Add to Dinner List
            </button>
          </div>
        </Dialog>
      )}

      {removeFromRotationId && (
        <Dialog label="Remove from rotation" onClose={() => setRemoveFromRotationId(null)}>
          <p>Remove this item from the rotation?</p>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setRemoveFromRotationId(null)}
              className="btn btn-raised"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() =>
                removeFromRotationMutation.mutate(removeFromRotationId)
              }
              disabled={removeFromRotationMutation.isPending}
              className="btn btn-danger"
            >
              Remove from Rotation
            </button>
          </div>
        </Dialog>
      )}

      {selectedRecentDinner && (
        <Dialog label="Recent meal" onClose={() => setSelectedRecentDinner(null)}>
          <p>
            &quot;{selectedRecentDinner.mealName}&quot;
          </p>
          {weekIsFull && weekFullNote}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setSelectedRecentDinner(null)}
              className="btn btn-raised"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleAddBackFromRecent}
              disabled={updateMutation.isPending || weekIsFull}
              className="btn btn-primary"
            >
              Add Back
            </button>
            <button
              type="button"
              onClick={handleAddToRotationFromRecent}
              disabled={addToRotationMutation.isPending}
              className="btn btn-raised"
            >
              Add to Rotation
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
