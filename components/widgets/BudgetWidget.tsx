"use client";

import { useMemo } from "react";
import Widget, { PhoneSummaryRow } from "@/components/ui/Widget";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  type BudgetExpense,
  type BudgetIncome,
  type ExpenseCategory,
  EXPENSE_CATEGORY_LABELS,
  allPaydaysInMonth,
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

export default function BudgetWidget({ isExpanded, onExpandToggle }: BudgetWidgetProps = {}) {
  const queryClient = useQueryClient();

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
  const paydays = allPaydaysInMonth(incomes, todayKey);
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

  const markPaid = (expense: BudgetExpense) =>
    updateMutation.mutate({ id: expense.id, data: markPaidPayload(expense, new Date()) });
  const markUnpaid = (expense: BudgetExpense) =>
    updateMutation.mutate({ id: expense.id, data: markUnpaidPayload() });
  const isUpdating = (id: string) => updateMutation.isPending && updateMutation.variables?.id === id;

  const currentContent = isLoading ? (
    <div className="text-lg text-muted">Loading...</div>
  ) : isError ? (
    <div className="text-lg text-danger">Couldn&apos;t load budget</div>
  ) : (
    <>
      <div
        className={`text-[3.5rem] font-light leading-[1.08] tracking-[-0.035em] ${
          summary.leftOver < 0 ? "text-danger" : ""
        }`}
      >
        {formatCurrency(summary.leftOver)}
      </div>
      <div className="mt-1.5 text-[1.0625rem] text-muted">left over this month</div>
      <div className={isExpanded ? "mt-5 text-lg" : "mt-1.5 text-base"}>
        {summary.overdueCount > 0 && (
          <>
            <span className="font-bold text-danger">{summary.overdueCount} overdue</span>
            {isExpanded ? <br /> : " · "}
          </>
        )}
        {dueSoon.length === 0
          ? `No bills due in the next ${SOON_DAYS} days`
          : `${dueSoon.length} ${dueSoon.length === 1 ? "bill" : "bills"} due in the next ${SOON_DAYS} days`}
      </div>
    </>
  );

  const overdueNote = summary.overdueCount > 0 && (
    <span className="font-semibold text-danger">{summary.overdueCount} overdue</span>
  );
  const phoneTile = (
    <PhoneSummaryRow
      name="Budget"
      detail={
        isLoading ? (
          "Loading..."
        ) : isError ? (
          <span className="text-danger">Couldn&apos;t load budget</span>
        ) : (
          <>
            {overdueNote}
            {overdueNote && dueSoon.length > 0 && " · "}
            {dueSoon.length > 0
              ? `${dueSoon.length} ${dueSoon.length === 1 ? "bill" : "bills"} due soon`
              : !overdueNote && "left over this month"}
          </>
        )
      }
      value={
        isLoading || isError ? null : (
          <span className={summary.leftOver < 0 ? "text-danger" : ""}>{formatCurrency(summary.leftOver)}</span>
        )
      }
    />
  );
  const phoneHeader = (
    <>
      <h2 className="text-lg font-medium text-muted">Budget</h2>
      {isLoading ? (
        <div className="text-lg text-muted">Loading...</div>
      ) : isError ? (
        <div className="text-lg text-danger">Couldn&apos;t load budget</div>
      ) : (
        <>
          <div
            className={`text-[3.125rem] font-light leading-[1.15] tracking-[-0.04em] ${
              summary.leftOver < 0 ? "text-danger" : ""
            }`}
          >
            {formatCurrency(summary.leftOver)}
          </div>
          <div className="text-base text-muted">
            left over this month
            {overdueNote && <> · {overdueNote}</>}
          </div>
        </>
      )}
    </>
  );

  const summaryRows: { label: string; value: number; className?: string }[] = [
    { label: "Income this month", value: summary.incomeTotal },
    { label: "Due this month", value: summary.dueTotal },
    { label: "Paid", value: summary.paidTotal, className: "text-success" },
    { label: "Still to pay", value: summary.remainingTotal },
  ];

  const sectionTitleClass = "text-base split:text-lg font-semibold text-muted";

  const expandedContent = (
    <>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 split:grid-cols-4 split:gap-6">
        {summaryRows.map((row) => (
          <div key={row.label} className="border-line split:border-t split:pt-3">
            <dt className="text-[0.9375rem] text-muted split:text-[1.0625rem]">{row.label}</dt>
            <dd className={`text-[1.3125rem] font-medium tracking-[-0.02em] split:mt-0.5 split:text-[1.6875rem] ${row.className ?? ""}`}>
              {formatCurrency(row.value)}
            </dd>
          </div>
        ))}
      </dl>
      {incomes.length === 0 && !isLoading && (
        <div className="mt-4 text-base text-muted">
          No income set up yet. An admin can add it in Settings.
        </div>
      )}

      <div className="mt-6 grid gap-x-12 gap-y-8 split:mt-10 split:grid-cols-[minmax(0,1fr)_18.125rem]">
        <section>
          <h4 className={sectionTitleClass}>Upcoming bills</h4>
          {isLoading ? (
            <div className="mt-3 text-lg text-muted">Loading...</div>
          ) : upcoming.length === 0 ? (
            <div className="mt-3 text-lg text-muted">Nothing due in the next {UPCOMING_DAYS} days</div>
          ) : (
            <ul className="mt-3">
              {upcoming.map((bill) => (
                <li
                  key={bill.id}
                  className="flex min-h-[4.25rem] items-center gap-3 border-t border-line py-2 split:min-h-[4.875rem] split:gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-lg font-medium split:text-[1.3125rem]">
                      {bill.source}
                      <span className="ml-3 hidden text-base font-normal text-muted split:inline">
                        {EXPENSE_CATEGORY_LABELS[bill.category as ExpenseCategory] ?? bill.category}
                      </span>
                    </div>
                    <div className={`text-[0.9375rem] split:mt-0.5 split:text-[1.0625rem] ${bill.isOverdue ? "text-danger" : "text-muted"}`}>
                      {formatDateKey(bill.dueDateKey)} · {formatDueLabel(bill.daysUntilDue)}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-lg font-semibold split:text-[1.3125rem]">{formatCurrency(bill.remaining)}</div>
                    {toAmount(bill.paidAmount) > 0 && (
                      <div className="text-[0.9375rem] text-muted split:text-base">of {formatCurrency(toAmount(bill.amount))}</div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => markPaid(bill)}
                    disabled={isUpdating(bill.id)}
                    className="btn btn-secondary"
                  >
                    Paid
                  </button>
                </li>
              ))}
            </ul>
          )}
          {updateMutation.isError && (
            <div className="mt-3 text-base text-danger">Couldn&apos;t update the bill. Try again.</div>
          )}
        </section>

        <div className="space-y-8">
          {paydays.length > 0 && (
            <section>
              <h4 className={sectionTitleClass}>Paydays</h4>
              <ul className="mt-3 border-t border-line pt-1 text-[1.0625rem]">
                {paydays.map((p) => (
                  <li
                    key={`${p.incomeId}-${p.dateKey}`}
                    className={`flex min-h-10 items-center justify-between gap-3 ${
                      p.dateKey < todayKey ? "text-muted" : ""
                    }`}
                  >
                    <span className="min-w-0 truncate">
                      {formatDateKey(p.dateKey)} · {p.source}
                    </span>
                    <span className="shrink-0">{formatCurrency(p.amount)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {paidThisMonth.length > 0 && (
            <section>
              <h4 className={sectionTitleClass}>Paid this month</h4>
              <ul className="mt-3 text-[1.0625rem]">
                {paidThisMonth.map((e) => (
                  <li key={e.id} className="flex min-h-12 items-center justify-between border-t border-line">
                    <span className="min-w-0 truncate">
                      {e.source} · <span className="text-muted">{formatCurrency(toAmount(e.amount))}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => markUnpaid(e)}
                      disabled={isUpdating(e.id)}
                      className="btn btn-text -mr-3"
                    >
                      Undo
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  );

  return (
    <Widget
      name="Budget"
      expandedTitle="This month"
      expandedContent={expandedContent}
      phone={{ tile: phoneTile, header: phoneHeader }}
      isExpanded={isExpanded}
      onExpandToggle={onExpandToggle}
    >
      {currentContent}
    </Widget>
  );
}
