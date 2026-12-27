"use client";

import { useState } from "react";
import { PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import Widget from "@/components/ui/Widget";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

interface Grocery {
  id: string;
  itemName: string;
  category: string;
  quantity: string | null;
  isComplete: boolean;
}

interface GroceriesWidgetProps {
  isExpanded?: boolean;
  onExpandToggle?: () => void;
}

export default function GroceriesWidget({ isExpanded, onExpandToggle }: GroceriesWidgetProps = {}) {
  const queryClient = useQueryClient();
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    itemName: "",
    category: "Other",
    quantity: "",
  });
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [newItem, setNewItem] = useState({
    itemName: "",
    category: "Other",
    quantity: "",
  });

  const { data: groceries = [], isLoading } = useQuery<Grocery[]>({
    queryKey: ["groceries"],
    queryFn: async () => {
      const response = await fetch("/api/widgets/groceries");
      if (!response.ok) throw new Error("Failed to fetch groceries");
      return response.json();
    },
  });

  const createMutation = useMutation({
    mutationFn: async (item: Partial<Grocery>) => {
      const response = await fetch("/api/widgets/groceries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item),
      });
      if (!response.ok) throw new Error("Failed to create item");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["groceries"] });
      setShowAddForm(false);
      setNewItem({ itemName: "", category: "Other", quantity: "" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<Grocery> }) => {
      const response = await fetch(`/api/widgets/groceries/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!response.ok) throw new Error("Failed to update item");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["groceries"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/widgets/groceries/${id}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("Failed to delete item");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["groceries"] });
    },
  });

  const incompleteCount = groceries.filter((g) => !g.isComplete).length;
  const categories = Array.from(new Set(groceries.map((g) => g.category)));

  const groupedGroceries = groceries.reduce((acc, item) => {
    if (!acc[item.category]) {
      acc[item.category] = [];
    }
    acc[item.category].push(item);
    return acc;
  }, {} as Record<string, Grocery[]>);

  const currentContent = (
    <>
      <div
        className={`font-light leading-[1.08] tracking-[-0.035em] ${
          isExpanded ? "text-[6rem]" : "text-[3.5rem]"
        }`}
      >
        {incompleteCount}
      </div>
      <div className="mt-1.5 text-[1.0625rem] text-muted">
        {incompleteCount === 1 ? "item" : "items"} remaining
      </div>
    </>
  );

  const chipClass = (isSelected: boolean) =>
    `btn ${isSelected ? "bg-ink text-canvas" : "btn-secondary"}`;

  const expandedContent = (
    <div className="space-y-6">
      {showAddForm && (
        <div className="form-panel">
          <input
            type="text"
            placeholder="Item name"
            value={newItem.itemName}
            onChange={(e) => setNewItem({ ...newItem, itemName: e.target.value })}
            className="field"
          />
          <input
            type="text"
            placeholder="Category"
            value={newItem.category}
            onChange={(e) => setNewItem({ ...newItem, category: e.target.value })}
            className="field"
          />
          <input
            type="text"
            placeholder="Quantity (optional)"
            value={newItem.quantity}
            onChange={(e) => setNewItem({ ...newItem, quantity: e.target.value })}
            className="field"
          />
          <button
            type="button"
            onClick={() => createMutation.mutate(newItem)}
            disabled={!newItem.itemName || createMutation.isPending}
            className="btn btn-primary"
          >
            Add
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="text-lg text-muted">Loading...</div>
      ) : groceries.length === 0 ? (
        <div className="text-lg text-muted">No items in list</div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => setSelectedCategory(null)}
              className={chipClass(selectedCategory === null)}
              aria-pressed={selectedCategory === null}
            >
              All
            </button>
            {categories.map((cat) => (
              <button
                type="button"
                key={cat}
                onClick={() => setSelectedCategory(selectedCategory === cat ? null : cat)}
                className={chipClass(selectedCategory === cat)}
                aria-pressed={selectedCategory === cat}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="gap-10 md:columns-2">
            {Object.entries(groupedGroceries)
              .filter(([cat]) => !selectedCategory || cat === selectedCategory)
              .map(([category, items]) => (
                <section key={category} className="break-inside-avoid pb-8">
                  <h4 className="mb-2 text-lg font-semibold text-muted">{category}</h4>
                  <ul>
                    {items.map((item) =>
                      editingId === item.id ? (
                        <li key={item.id} className="form-panel my-2">
                          <input
                            type="text"
                            placeholder="Item name"
                            value={editForm.itemName}
                            onChange={(e) => setEditForm((f) => ({ ...f, itemName: e.target.value }))}
                            className="field"
                          />
                          <input
                            type="text"
                            placeholder="Category"
                            value={editForm.category}
                            onChange={(e) => setEditForm((f) => ({ ...f, category: e.target.value }))}
                            className="field"
                          />
                          <input
                            type="text"
                            placeholder="Quantity (optional)"
                            value={editForm.quantity}
                            onChange={(e) => setEditForm((f) => ({ ...f, quantity: e.target.value }))}
                            className="field"
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                updateMutation.mutate(
                                  {
                                    id: item.id,
                                    data: {
                                      itemName: editForm.itemName.trim(),
                                      category: editForm.category.trim() || "Other",
                                      quantity: editForm.quantity.trim() || null,
                                    },
                                  },
                                  { onSuccess: () => setEditingId(null) }
                                );
                              }}
                              disabled={!editForm.itemName.trim() || updateMutation.isPending}
                              className="btn btn-primary"
                            >
                              Save
                            </button>
                            <button type="button" onClick={() => setEditingId(null)} className="btn btn-raised">
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteMutation.mutate(item.id)}
                              className="btn btn-danger"
                            >
                              Delete
                            </button>
                          </div>
                        </li>
                      ) : (
                        <li key={item.id} className="flex min-h-12 items-center border-t border-line">
                          <input
                            type="checkbox"
                            checked={item.isComplete}
                            onChange={() =>
                              updateMutation.mutate({
                                id: item.id,
                                data: { isComplete: !item.isComplete },
                              })
                            }
                            className="checkbox"
                            aria-label={item.itemName}
                          />
                          <div
                            className="flex min-w-0 flex-1 cursor-pointer flex-wrap items-baseline gap-x-3 py-2 pl-4"
                            onClick={() => {
                              setEditingId(item.id);
                              setEditForm({
                                itemName: item.itemName,
                                category: item.category,
                                quantity: item.quantity ?? "",
                              });
                            }}
                          >
                            <span
                              className={`min-w-0 break-words text-xl font-medium ${
                                item.isComplete ? "text-muted line-through" : ""
                              }`}
                            >
                              {item.itemName}
                            </span>
                            {item.quantity && (
                              <span className="text-[1.0625rem] text-muted">{item.quantity}</span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => deleteMutation.mutate(item.id)}
                            className="btn-icon -mr-3 hover:text-danger"
                            aria-label={`Delete ${item.itemName}`}
                          >
                            <TrashIcon className="h-[1.375rem] w-[1.375rem]" />
                          </button>
                        </li>
                      )
                    )}
                  </ul>
                </section>
              ))}
          </div>
        </>
      )}
    </div>
  );

  return (
    <Widget
      name="Groceries"
      expandedTitle="Grocery List"
      expandedActions={
        <button type="button" onClick={() => setShowAddForm(!showAddForm)} className="btn btn-primary">
          {showAddForm ? (
            "Cancel"
          ) : (
            <>
              <PlusIcon className="h-5 w-5 stroke-2" />
              Add Item
            </>
          )}
        </button>
      }
      expandedContent={expandedContent}
      isExpanded={isExpanded}
      onExpandToggle={onExpandToggle}
    >
      {currentContent}
    </Widget>
  );
}
