"use client";

import { useMemo, useState } from "react";
import Widget from "@/components/ui/Widget";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  type BudgetExpense,
  type BudgetIncome,
  type ExpenseCategory,
  EXPENSE_CATEGORY_LABELS,
  dateKeyToStoredIso,
  dueDateKey,
  formatCurrency,
  formatDateKey,
  formatDueLabel,
  getUpcomingBills,
  isPaid,
  localDateKey,
  markPaidPayload,
  markUnpaidPayload,
  summarizeMonth,
  toAmount,
} from "@/lib/budget";

interface BudgetWidgetProps {
  isExpanded?: boolean;
  onExpandToggle?: () => void;
}

const EXPENSES_KEY = ["budget", "expenses"] as const;
const INCOME_KEY = ["budget", "income"] as const;
/** How far ahead the collapsed view looks for bills. */
const SOON_DAYS = 7;
/** How far ahead the expanded list looks for bills. */
const UPCOMING_DAYS = 30;

const emptyNewBill = () => ({
  source: "",
  amount: "",
  dueDate: localDateKey(new Date()),
  category: "bills" as ExpenseCategory,
});

export default function BudgetWidget({ isExpanded, onExpandToggle }: BudgetWidgetProps = {}) {
  const queryClient = useQueryClient();
  const [showAddForm, setShowAddForm] = useState(false);
  const [newBill, setNewBill] = useState(emptyNewBill);

  const expensesQuery = useQuery<BudgetExpense[]>({
    queryKey: EXPENSES_KEY,
    queryFn: async () => {
      const response = await fetch("/api/widgets/budget/expenses");
      if (!response.ok) throw new Error("Failed to fetch expenses");
      return response.json();
    },
  });

  const incomeQuery = useQuery<BudgetIncome[]>({
    queryKey: INCOME_KEY,
    queryFn: async () => {
      const response = await fetch("/api/widgets/budget/income");
      if (!response.ok) throw new Error("Failed to fetch income");
      return response.json();
    },
  });

  const expenses = useMemo(() => expensesQuery.data ?? [], [expensesQuery.data]);
  const incomes = useMemo(() => incomeQuery.data ?? [], [incomeQuery.data]);
  const isLoading = expensesQuery.isLoading || incomeQuery.isLoading;
  const isError = expensesQuery.isError || incomeQuery.isError;

  // Recomputed on each render; HourlyPageRefresh keeps "today" from going stale on the kiosk.
  const today = new Date();
  const todayKey = localDateKey(today);
  const summary = summarizeMonth(incomes, expenses, today);
  const upcoming = getUpcomingBills(expenses, today, UPCOMING_DAYS);
  const dueSoon = upcoming.filter((b) => b.daysUntilDue <= SOON_DAYS);
  const paidThisMonth = expenses
    .filter((e) => isPaid(e) && dueDateKey(e.dueDate).startsWith(todayKey.slice(0, 7)))
    .sort((a, b) => dueDateKey(a.dueDate).localeCompare(dueDateKey(b.dueDate)));

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, unknown> }) => {
      const response = await fetch(`/api/widgets/budget/expenses/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!response.ok) throw new Error("Failed to update expense");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: EXPENSES_KEY });
    },
  });

  const createMutation = useMutation({
    mutationFn: async (bill: ReturnType<typeof emptyNewBill>) => {
      const response = await fetch("/api/widgets/budget/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: bill.source.trim(),
          amount: Number(bill.amount),
          dueDate: dateKeyToStoredIso(bill.dueDate),
          category: bill.category,
        }),
      });
      if (!response.ok) throw new Error("Failed to create expense");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: EXPENSES_KEY });
      setShowAddForm(false);
      setNewBill(emptyNewBill());
    },
  });

  const newBillAmount = Number(newBill.amount);
  const canAddBill =
    newBill.source.trim() !== "" &&
    newBill.amount !== "" &&
    Number.isFinite(newBillAmount) &&
    newBillAmount > 0 &&
    newBill.dueDate !== "" &&
    !createMutation.isPending;

  const markPaid = (expense: BudgetExpense) =>
    updateMutation.mutate({ id: expense.id, data: markPaidPayload(expense, new Date()) });
  const markUnpaid = (expense: BudgetExpense) =>
    updateMutation.mutate({ id: expense.id, data: markUnpaidPayload() });
  const isUpdating = (id: string) => updateMutation.isPending && updateMutation.variables?.id === id;

  const currentContent = isLoading ? (
    <div className="text-gray-400">Loading...</div>
  ) : isError ? (
    <div className="text-red-400 text-sm">Couldn&apos;t load budget</div>
  ) : (
    <div className="space-y-2">
      <div className={`text-3xl font-bold ${summary.leftOver < 0 ? "text-red-400" : ""}`}>
        {formatCurrency(summary.leftOver)}
      </div>
      <div className="text-sm text-gray-400">left over this month</div>
      <div className="text-sm">
        {summary.overdueCount > 0 && (
          <span className="text-red-400">{summary.overdueCount} overdue · </span>
        )}
        {dueSoon.length === 0
          ? `No bills due in the next ${SOON_DAYS} days`
          : `${dueSoon.length} ${dueSoon.length === 1 ? "bill" : "bills"} due in the next ${SOON_DAYS} days`}
      </div>
    </div>
  );

  const summaryRows: { label: string; value: number; className?: string }[] = [
    { label: "Income (est.)", value: summary.incomeEstimate },
    { label: "Due this month", value: summary.dueTotal },
    { label: "Paid", value: summary.paidTotal, className: "text-green-400" },
    { label: "Still to pay", value: summary.remainingTotal },
  ];

  const expandedContent = (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        {summaryRows.map((row) => (
          <div key={row.label} className="bg-gray-700 rounded p-2">
            <div className="text-xs text-gray-400">{row.label}</div>
            <div className={`font-semibold ${row.className ?? ""}`}>{formatCurrency(row.value)}</div>
          </div>
        ))}
      </div>
      {incomes.length === 0 && !isLoading && (
        <div className="text-xs text-gray-400">No income sources yet, so income shows as $0.</div>
      )}

      <div className="flex justify-between items-center">
        <h3 className="font-semibold">Upcoming bills</h3>
        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="text-sm bg-blue-600 hover:bg-blue-700 px-3 py-1 rounded"
        >
          {showAddForm ? "Cancel" : "Add Bill"}
        </button>
      </div>

      {showAddForm && (
        <div className="bg-gray-700 rounded p-3 space-y-2">
          <input
            type="text"
            placeholder="Name (e.g. Electric)"
            value={newBill.source}
            onChange={(e) => setNewBill({ ...newBill, source: e.target.value })}
            className="w-full bg-gray-600 rounded px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              placeholder="Amount"
              value={newBill.amount}
              onChange={(e) => setNewBill({ ...newBill, amount: e.target.value })}
              className="w-1/2 bg-gray-600 rounded px-3 py-2 text-sm"
            />
            <input
              type="date"
              value={newBill.dueDate}
              onChange={(e) => setNewBill({ ...newBill, dueDate: e.target.value })}
              className="w-1/2 bg-gray-600 rounded px-3 py-2 text-sm"
            />
          </div>
          <select
            value={newBill.category}
            onChange={(e) => setNewBill({ ...newBill, category: e.target.value as ExpenseCategory })}
            className="w-full bg-gray-600 rounded px-3 py-2 text-sm"
          >
            {(Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]).map((c) => (
              <option key={c} value={c}>
                {EXPENSE_CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
          <button
            onClick={() => createMutation.mutate(newBill)}
            disabled={!canAddBill}
            className="w-full bg-green-600 hover:bg-green-700 px-3 py-2 rounded text-sm disabled:opacity-50"
          >
            Add
          </button>
          {createMutation.isError && (
            <div className="text-red-400 text-xs">Couldn&apos;t add the bill. Try again.</div>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="text-gray-400">Loading...</div>
      ) : upcoming.length === 0 ? (
        <div className="text-gray-400 text-sm">Nothing due in the next {UPCOMING_DAYS} days</div>
      ) : (
        <ul className="space-y-2">
          {upcoming.map((bill) => (
            <li key={bill.id} className="bg-gray-700 rounded p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium truncate">
                  {bill.source}
                  <span className="ml-2 text-xs text-gray-400">
                    {EXPENSE_CATEGORY_LABELS[bill.category as ExpenseCategory] ?? bill.category}
                  </span>
                </div>
                <div className={`text-xs ${bill.isOverdue ? "text-red-400" : "text-gray-400"}`}>
                  {formatDateKey(bill.dueDateKey)} · {formatDueLabel(bill.daysUntilDue)}
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <div className="font-semibold">{formatCurrency(bill.remaining)}</div>
                  {toAmount(bill.paidAmount) > 0 && (
                    <div className="text-xs text-gray-400">of {formatCurrency(toAmount(bill.amount))}</div>
                  )}
                </div>
                <button
                  onClick={() => markPaid(bill)}
                  disabled={isUpdating(bill.id)}
                  className="text-sm bg-green-600 hover:bg-green-700 px-3 py-1 rounded disabled:opacity-50"
                >
                  Paid
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {updateMutation.isError && (
        <div className="text-red-400 text-xs">Couldn&apos;t update the bill. Try again.</div>
      )}

      {paidThisMonth.length > 0 && (
        <div>
          <h3 className="font-semibold text-sm text-gray-300 mb-2">Paid this month</h3>
          <ul className="space-y-1">
            {paidThisMonth.map((e) => (
              <li key={e.id} className="flex items-center justify-between text-sm text-gray-400">
                <span className="truncate">
                  {e.source} · {formatCurrency(toAmount(e.amount))}
                </span>
                <button
                  onClick={() => markUnpaid(e)}
                  disabled={isUpdating(e.id)}
                  className="text-xs hover:text-white underline disabled:opacity-50 shrink-0 ml-2"
                >
                  Undo
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );

  return (
    <Widget
      title="Budget"
      expandedContent={expandedContent}
      isExpanded={isExpanded}
      onExpandToggle={onExpandToggle}
    >
      {currentContent}
    </Widget>
  );
}
