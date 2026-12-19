"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PencilSquareIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import {
  type BudgetExpense,
  type BudgetIncome,
  type ExpenseCategory,
  EXPENSE_CATEGORY_LABELS,
  dateKeyToStoredIso,
  describeSchedule,
  dueDateKey,
  formatCurrency,
  formatDateKey,
  isPaid,
  localDateKey,
  monthlyPayDays,
  parsePayDays,
  toAmount,
} from "@/lib/budget";

const EXPENSES_KEY = ["budget", "expenses"] as const;
const INCOME_KEY = ["budget", "income"] as const;

const inputClass =
  "w-full rounded border border-gray-600 bg-gray-700 px-3 py-2 text-white placeholder-gray-500";
const labelClass = "block text-sm text-gray-300 mb-1";
const primaryButton =
  "px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed";
const secondaryButton = "px-4 py-2 rounded bg-gray-600 text-white hover:bg-gray-500";

async function sendJson(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data;
}

function useList<T>(key: readonly string[], url: string) {
  return useQuery<T[]>({
    queryKey: key,
    queryFn: async () => {
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to load");
      return res.json();
    },
  });
}

/** Two-click delete so a stray tap doesn't remove anything. */
function DeleteButton({ onConfirm, disabled }: { onConfirm: () => void; disabled?: boolean }) {
  const [armed, setArmed] = useState(false);
  return armed ? (
    <span className="flex gap-2 text-sm">
      <button type="button" onClick={onConfirm} disabled={disabled} className="text-red-400 hover:text-red-300">
        Delete
      </button>
      <button type="button" onClick={() => setArmed(false)} className="text-gray-400 hover:text-white">
        Cancel
      </button>
    </span>
  ) : (
    <button
      type="button"
      onClick={() => setArmed(true)}
      className="text-gray-400 hover:text-red-400"
      aria-label="Delete"
    >
      <TrashIcon className="h-5 w-5" />
    </button>
  );
}

/* ---------------------------------- Income ---------------------------------- */

type IncomeForm = {
  source: string;
  expectedPay: string;
  frequencyType: "monthly" | "weekly";
  /** Comma-separated days of the month, e.g. "1, 15" or "15, last". */
  days: string;
  everyWeeks: string;
  anchorDate: string;
};

const emptyIncomeForm = (): IncomeForm => ({
  source: "",
  expectedPay: "",
  frequencyType: "monthly",
  days: "",
  everyWeeks: "2",
  anchorDate: "",
});

function incomeToForm(i: BudgetIncome): IncomeForm {
  return {
    source: i.source,
    expectedPay: String(toAmount(i.expectedPay)),
    frequencyType: i.frequencyType === "weekly" ? "weekly" : "monthly",
    days: monthlyPayDays(i)
      .map((d) => (d === 31 ? "last" : String(d)))
      .join(", "),
    everyWeeks: String(i.frequencyValue || 1),
    anchorDate: i.anchorDate ? i.anchorDate.slice(0, 10) : "",
  };
}

function formToIncomeBody(f: IncomeForm) {
  return f.frequencyType === "monthly"
    ? {
        source: f.source.trim(),
        expectedPay: Number(f.expectedPay),
        frequencyType: "monthly",
        frequencyDays: parsePayDays(f.days) ?? [],
      }
    : {
        source: f.source.trim(),
        expectedPay: Number(f.expectedPay),
        frequencyType: "weekly",
        frequencyValue: Number(f.everyWeeks),
        anchorDate: f.anchorDate,
      };
}

function incomeFormProblem(f: IncomeForm): string | null {
  if (!f.source.trim()) return "Enter a name";
  const pay = Number(f.expectedPay);
  if (!f.expectedPay || !Number.isFinite(pay) || pay <= 0) return "Enter the pay per paycheck";
  if (f.frequencyType === "monthly") {
    if (!parsePayDays(f.days)) return 'Enter pay days like "1, 15" or "last"';
  } else {
    const n = Number(f.everyWeeks);
    if (!Number.isInteger(n) || n < 1 || n > 52) return "Enter how many weeks between paychecks";
    if (!f.anchorDate) return "Enter a recent payday";
  }
  return null;
}

function IncomeEditor({
  initial,
  onSave,
  onCancel,
  saving,
  error,
}: {
  initial: IncomeForm;
  onSave: (f: IncomeForm) => void;
  onCancel: () => void;
  saving: boolean;
  error: string | null;
}) {
  const [form, setForm] = useState(initial);
  const problem = incomeFormProblem(form);
  const [tried, setTried] = useState(false);
  return (
    <form
      className="bg-gray-700/50 rounded p-4 space-y-3 max-w-md"
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!problem) onSave(form);
      }}
    >
      <div>
        <label className={labelClass}>Name</label>
        <input
          className={inputClass}
          placeholder="e.g. Salary"
          value={form.source}
          onChange={(e) => setForm({ ...form, source: e.target.value })}
        />
      </div>
      <div>
        <label className={labelClass}>Take-home pay per paycheck</label>
        <input
          className={inputClass}
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          value={form.expectedPay}
          onChange={(e) => setForm({ ...form, expectedPay: e.target.value })}
        />
      </div>
      <div>
        <label className={labelClass}>Schedule</label>
        <select
          className={inputClass}
          value={form.frequencyType}
          onChange={(e) => setForm({ ...form, frequencyType: e.target.value as IncomeForm["frequencyType"] })}
        >
          <option value="monthly">Same days each month</option>
          <option value="weekly">Every few weeks</option>
        </select>
      </div>
      {form.frequencyType === "monthly" ? (
        <div>
          <label className={labelClass}>Pay days</label>
          <input
            className={inputClass}
            placeholder='e.g. "1, 15" or "15, last"'
            value={form.days}
            onChange={(e) => setForm({ ...form, days: e.target.value })}
          />
          <p className="text-xs text-gray-400 mt-1">
            Days past the end of a short month count on its last day.
          </p>
        </div>
      ) : (
        <div className="flex gap-3">
          <div className="w-1/3">
            <label className={labelClass}>Every</label>
            <select
              className={inputClass}
              value={form.everyWeeks}
              onChange={(e) => setForm({ ...form, everyWeeks: e.target.value })}
            >
              <option value="1">1 week</option>
              <option value="2">2 weeks</option>
              <option value="4">4 weeks</option>
            </select>
          </div>
          <div className="flex-1">
            <label className={labelClass}>A recent payday</label>
            <input
              className={inputClass}
              type="date"
              value={form.anchorDate}
              onChange={(e) => setForm({ ...form, anchorDate: e.target.value })}
            />
          </div>
        </div>
      )}
      {(error || (tried && problem)) && (
        <p className="text-sm text-red-400" role="alert">
          {error ?? problem}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className={primaryButton}>
          {saving ? "Saving..." : "Save"}
        </button>
        <button type="button" onClick={onCancel} className={secondaryButton}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function IncomeSettings() {
  const queryClient = useQueryClient();
  const { data: incomes = [], isLoading, isError } = useList<BudgetIncome>(INCOME_KEY, "/api/widgets/budget/income");
  const [editing, setEditing] = useState<string | "new" | null>(null);

  const save = useMutation({
    mutationFn: ({ id, form }: { id: string | "new"; form: IncomeForm }) =>
      id === "new"
        ? sendJson("/api/widgets/budget/income", "POST", formToIncomeBody(form))
        : sendJson(`/api/widgets/budget/income/${id}`, "PATCH", formToIncomeBody(form)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: INCOME_KEY });
      setEditing(null);
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => sendJson(`/api/widgets/budget/income/${id}`, "DELETE"),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: INCOME_KEY }),
  });

  const startEditing = (id: string | "new") => {
    save.reset();
    setEditing(id);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-white">Income</h3>
        {editing !== "new" && (
          <button
            type="button"
            onClick={() => startEditing("new")}
            className="flex items-center gap-1 text-sm text-blue-400 hover:text-blue-300"
          >
            <PlusIcon className="h-4 w-4" /> Add income
          </button>
        )}
      </div>
      {editing === "new" && (
        <IncomeEditor
          initial={emptyIncomeForm()}
          onSave={(form) => save.mutate({ id: "new", form })}
          onCancel={() => setEditing(null)}
          saving={save.isPending}
          error={save.error?.message ?? null}
        />
      )}
      {isLoading ? (
        <p className="text-gray-400 text-sm">Loading...</p>
      ) : isError ? (
        <p className="text-red-400 text-sm">Couldn&apos;t load income.</p>
      ) : incomes.length === 0 ? (
        <p className="text-gray-400 text-sm">No income sources yet.</p>
      ) : (
        <ul className="divide-y divide-gray-700">
          {incomes.map((i) =>
            editing === i.id ? (
              <li key={i.id} className="py-3">
                <IncomeEditor
                  initial={incomeToForm(i)}
                  onSave={(form) => save.mutate({ id: i.id, form })}
                  onCancel={() => setEditing(null)}
                  saving={save.isPending}
                  error={save.error?.message ?? null}
                />
              </li>
            ) : (
              <li key={i.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-white">{i.source}</div>
                  <div className="text-sm text-gray-400">
                    {formatCurrency(toAmount(i.expectedPay))} · {describeSchedule(i)}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => startEditing(i.id)}
                    className="text-gray-400 hover:text-white"
                    aria-label="Edit"
                  >
                    <PencilSquareIcon className="h-5 w-5" />
                  </button>
                  <DeleteButton onConfirm={() => remove.mutate(i.id)} disabled={remove.isPending} />
                </div>
              </li>
            )
          )}
        </ul>
      )}
      {remove.isError && <p className="text-sm text-red-400">{remove.error.message}</p>}
    </div>
  );
}

/* ----------------------------------- Bills ---------------------------------- */

type BillForm = { source: string; amount: string; dueDate: string; category: ExpenseCategory };

const emptyBillForm = (): BillForm => ({
  source: "",
  amount: "",
  dueDate: localDateKey(new Date()),
  category: "bills",
});

function billToForm(e: BudgetExpense): BillForm {
  return {
    source: e.source,
    amount: String(toAmount(e.amount)),
    dueDate: dueDateKey(e.dueDate),
    category: (e.category in EXPENSE_CATEGORY_LABELS ? e.category : "bills") as ExpenseCategory,
  };
}

function billFormProblem(f: BillForm): string | null {
  if (!f.source.trim()) return "Enter a name";
  const n = Number(f.amount);
  if (!f.amount || !Number.isFinite(n) || n <= 0) return "Enter an amount";
  if (!f.dueDate) return "Enter a due date";
  return null;
}

function BillEditor({
  initial,
  onSave,
  onCancel,
  saving,
  error,
}: {
  initial: BillForm;
  onSave: (f: BillForm) => void;
  onCancel: () => void;
  saving: boolean;
  error: string | null;
}) {
  const [form, setForm] = useState(initial);
  const problem = billFormProblem(form);
  const [tried, setTried] = useState(false);
  return (
    <form
      className="bg-gray-700/50 rounded p-4 space-y-3 max-w-md"
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!problem) onSave(form);
      }}
    >
      <div>
        <label className={labelClass}>Name</label>
        <input
          className={inputClass}
          placeholder="e.g. Electric"
          value={form.source}
          onChange={(e) => setForm({ ...form, source: e.target.value })}
        />
      </div>
      <div className="flex gap-3">
        <div className="w-1/2">
          <label className={labelClass}>Amount</label>
          <input
            className={inputClass}
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
          />
        </div>
        <div className="w-1/2">
          <label className={labelClass}>Due date</label>
          <input
            className={inputClass}
            type="date"
            value={form.dueDate}
            onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
          />
        </div>
      </div>
      <div>
        <label className={labelClass}>Type</label>
        <select
          className={inputClass}
          value={form.category}
          onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}
        >
          {(Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]).map((c) => (
            <option key={c} value={c}>
              {EXPENSE_CATEGORY_LABELS[c]}
            </option>
          ))}
        </select>
      </div>
      {(error || (tried && problem)) && (
        <p className="text-sm text-red-400" role="alert">
          {error ?? problem}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className={primaryButton}>
          {saving ? "Saving..." : "Save"}
        </button>
        <button type="button" onClick={onCancel} className={secondaryButton}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function BillSettings() {
  const queryClient = useQueryClient();
  const { data: bills = [], isLoading, isError } = useList<BudgetExpense>(
    EXPENSES_KEY,
    "/api/widgets/budget/expenses"
  );
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [showPaid, setShowPaid] = useState(false);

  const save = useMutation({
    mutationFn: ({ id, form }: { id: string | "new"; form: BillForm }) => {
      const body = {
        source: form.source.trim(),
        amount: Number(form.amount),
        dueDate: dateKeyToStoredIso(form.dueDate),
        category: form.category,
      };
      return id === "new"
        ? sendJson("/api/widgets/budget/expenses", "POST", body)
        : sendJson(`/api/widgets/budget/expenses/${id}`, "PATCH", body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: EXPENSES_KEY });
      setEditing(null);
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => sendJson(`/api/widgets/budget/expenses/${id}`, "DELETE"),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: EXPENSES_KEY }),
  });

  const startEditing = (id: string | "new") => {
    save.reset();
    setEditing(id);
  };

  const paidCount = bills.filter(isPaid).length;
  const visible = showPaid ? bills : bills.filter((b) => !isPaid(b));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-white">Bills</h3>
        {editing !== "new" && (
          <button
            type="button"
            onClick={() => startEditing("new")}
            className="flex items-center gap-1 text-sm text-blue-400 hover:text-blue-300"
          >
            <PlusIcon className="h-4 w-4" /> Add bill
          </button>
        )}
      </div>
      {editing === "new" && (
        <BillEditor
          initial={emptyBillForm()}
          onSave={(form) => save.mutate({ id: "new", form })}
          onCancel={() => setEditing(null)}
          saving={save.isPending}
          error={save.error?.message ?? null}
        />
      )}
      {isLoading ? (
        <p className="text-gray-400 text-sm">Loading...</p>
      ) : isError ? (
        <p className="text-red-400 text-sm">Couldn&apos;t load bills.</p>
      ) : visible.length === 0 ? (
        <p className="text-gray-400 text-sm">{bills.length === 0 ? "No bills yet." : "No unpaid bills."}</p>
      ) : (
        <ul className="divide-y divide-gray-700">
          {visible.map((b) =>
            editing === b.id ? (
              <li key={b.id} className="py-3">
                <BillEditor
                  initial={billToForm(b)}
                  onSave={(form) => save.mutate({ id: b.id, form })}
                  onCancel={() => setEditing(null)}
                  saving={save.isPending}
                  error={save.error?.message ?? null}
                />
              </li>
            ) : (
              <li key={b.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-white">
                    {b.source}
                    <span className="ml-2 text-xs text-gray-400">
                      {EXPENSE_CATEGORY_LABELS[b.category as ExpenseCategory] ?? b.category}
                    </span>
                  </div>
                  <div className="text-sm text-gray-400">
                    {formatCurrency(toAmount(b.amount))} · due {formatDateKey(dueDateKey(b.dueDate))}
                    {isPaid(b) && <span className="text-green-400"> · paid</span>}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => startEditing(b.id)}
                    className="text-gray-400 hover:text-white"
                    aria-label="Edit"
                  >
                    <PencilSquareIcon className="h-5 w-5" />
                  </button>
                  <DeleteButton onConfirm={() => remove.mutate(b.id)} disabled={remove.isPending} />
                </div>
              </li>
            )
          )}
        </ul>
      )}
      {paidCount > 0 && (
        <button
          type="button"
          onClick={() => setShowPaid((v) => !v)}
          className="text-sm text-gray-400 hover:text-white underline"
        >
          {showPaid ? "Hide paid bills" : `Show ${paidCount} paid ${paidCount === 1 ? "bill" : "bills"}`}
        </button>
      )}
      {remove.isError && <p className="text-sm text-red-400">{remove.error.message}</p>}
    </div>
  );
}

export default function BudgetSettings() {
  return (
    <div className="space-y-8">
      <p className="text-gray-400 text-sm">
        Income and bills shown on the Budget widget. Anyone signed in can mark a bill paid there; only
        admins can add, edit or delete here.
      </p>
      <IncomeSettings />
      <BillSettings />
    </div>
  );
}
