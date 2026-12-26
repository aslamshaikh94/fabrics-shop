"use client";
import { useState, useEffect, useCallback } from "react";
import { supabase } from "../lib/supabase";
import {
  fetchAllRows,
  fetchAllRowsTolerant,
} from "../utils/pagedQuery";
import { buildSoldMeters } from "../utils/soldMeters";
import {
  formatINRMasked,
  formatDateShort,
  formatMonthName,
  MONTHS,
  pctChange,
} from "../utils/formatters";
import {
  netSaleAmount,
  monthKeyOf,
  buildYearRange,
} from "../utils/periods";
import { calculateAccountBalances } from "../utils/accountBalances";
import LoadingSpinner from "./shared/LoadingSpinner";
import {
  TrendingUp,
  TrendingDown,
  Package,
  DollarSign,
  Users,
  CreditCard,
  Receipt,
} from "lucide-react";
import { useShowAmount } from "./ShowAmountProvider";

function TrendSparkline({ values, label, className }) {
  const points = values.map(Number).filter(Number.isFinite);
  if (points.length < 2 || points.every((value) => value === 0)) return null;

  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min;
  const coords = points.map((value, index) => ({
    x: 2 + (index / (points.length - 1)) * 96,
    y: range === 0 ? 16 : 28 - ((value - min) / range) * 24,
  }));
  const linePath = coords
    .map(({ x, y }, index) => `${index === 0 ? "M" : "L"}${x},${y}`)
    .join(" ");
  const areaPath = `${linePath} L ${coords.at(-1).x},32 L ${coords[0].x},32 Z`;

  return (
    <svg
      viewBox="0 0 100 32"
      className={className}
      role="img"
      aria-label={label}
      preserveAspectRatio="none"
    >
      <path d={areaPath} fill="currentColor" fillOpacity="0.12" />
      <path
        d={linePath}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Dashboard() {
  const { showAmount } = useShowAmount();
  const [stats, setStats] = useState({
    thisMonthSales: 0,
    thisMonthProfit: 0,
    thisMonthCollected: 0,
    thisMonthToCollect: 0,
    pendingPurchasePayments: 0,
    paidPurchasePayments: 0,
    pendingSalePayments: 0,
    totalFabrics: 0,
    totalFabricMeters: 0,
    totalFabricQuantity: 0,
    totalCustomers: 0,
    totalPurchases: 0,
    collectedAmount: 0,
    reinvestedAmount: 0,
    freshAmount: 0,
    availableToReinvest: 0,
    inventoryValue: 0,
  });
  const [changes, setChanges] = useState({});
  const [monthlyTrends, setMonthlyTrends] = useState({
    sales: [],
    profit: [],
    collected: [],
    toCollect: [],
  });
  const [recentSales, setRecentSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedPeriod, setSelectedPeriod] = useState("month");
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
  const [periodStats, setPeriodStats] = useState({
    sales: 0,
    profit: 0,
    collected: 0,
    toCollect: 0,
  });
  const [availableYears, setAvailableYears] = useState([
    new Date().getFullYear(),
  ]);

  const fetchStats = useCallback(async () => {
    try {
      const now = new Date();
      const thisMonth = monthKeyOf(now);
      const prevMonth = monthKeyOf(
        new Date(now.getFullYear(), now.getMonth() - 1, 1),
      );
      const nextMonth = monthKeyOf(
        new Date(now.getFullYear(), now.getMonth() + 1, 1),
      );

      const [
        salesRes,
        purchasesRes,
        fabricsRes,
        customersRes,
        thisMoSales,
        prevMoSales,
        thisMoPayments,
        prevMoPayments,
        thisMoToCollect,
        prevMoToCollect,
        recentRes,
        allCustomersRes,
        yearsRes,
        purchasePayments,
        salePayments,
        partners,
        deposits,
        withdrawals,
        expenses,
      ] = await Promise.all([
        // All-time sales, column-tolerant: fabric_id (migration 023) is
        // preferred for attribution, falling back to fabric_name alone.
        fetchAllRowsTolerant(
          "sales:all",
          "sales",
          "sale_date, total_amount, remaining_amount, margin, discount_amount, meters, fabric_id, fabric_name",
          "sale_date, total_amount, remaining_amount, margin, discount_amount, meters, fabric_name",
        ),
        fetchAllRows((from, to) =>
          supabase
            .from("purchases")
            .select("total_amount, paid_amount, remaining_amount")
            .order("id")
            .range(from, to),
        ),
        fetchAllRows((from, to) =>
          supabase
            .from("fabrics")
            .select(
              "id, name, barcode, total_meters, available_meters, purchase_price_per_meter, quantity",
            )
            .order("id")
            .range(from, to),
        ),
        supabase.from("customers").select("id", { count: "exact", head: true }),
        supabase
          .from("sales")
          .select("total_amount, margin, discount_amount")
          .gte("sale_date", `${thisMonth}-01`),
        supabase
          .from("sales")
          .select("total_amount, margin, discount_amount")
          .gte("sale_date", `${prevMonth}-01`)
          .lt("sale_date", `${thisMonth}-01`),
        supabase
          .from("sale_payments")
          .select("amount")
          .gte("payment_date", `${thisMonth}-01`)
          .lt("payment_date", `${nextMonth}-01`),
        supabase
          .from("sale_payments")
          .select("amount")
          .gte("payment_date", `${prevMonth}-01`)
          .lt("payment_date", `${thisMonth}-01`),
        supabase
          .from("sales")
          .select("remaining_amount")
          .gte("sale_date", `${thisMonth}-01`),
        supabase
          .from("sales")
          .select("remaining_amount")
          .gte("sale_date", `${prevMonth}-01`)
          .lt("sale_date", `${thisMonth}-01`),
        supabase
          .from("sales")
          .select(
            "id, sale_date, total_amount, discount_amount, notes, fabric_name, customer_id, customer_name, sale_group_id, created_at",
          )
          .order("sale_date", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(20),
        supabase.from("customers").select("id, name"),
        supabase.from("sales").select("sale_date").order("sale_date").limit(1),
        fetchAllRows((from, to) =>
          supabase
            .from("purchase_payments")
            .select("id, partner_id, reinvested_amount, payment_date")
            .order("id")
            .range(from, to),
        ),
        fetchAllRows((from, to) =>
          supabase
            .from("sale_payments")
            .select("id, partner_id, amount, payment_date")
            .order("id")
            .range(from, to),
        ),
        fetchAllRowsTolerant(
          "account-balances:partners",
          "partners",
          "id, name, is_active, opening_balance, opening_balance_date",
          "id, name, is_active",
        ),
        fetchAllRows((from, to) =>
          supabase
            .from("cash_deposits")
            .select("id, partner_id, amount, deposit_date")
            .order("id")
            .range(from, to),
        ),
        fetchAllRows((from, to) =>
          supabase
            .from("withdrawals")
            .select("id, amount, withdrawal_date, withdrawn_by")
            .order("id")
            .range(from, to),
        ),
        fetchAllRows((from, to) =>
          supabase
            .from("expenses")
            .select("id, partner_id, amount, expense_date")
            .order("id")
            .range(from, to),
        ),
      ]);

      // Build available years
      if (yearsRes.data?.length) {
        setAvailableYears(
          buildYearRange(yearsRes.data[0].sale_date),
        );
      }

      // Build customer name lookup
      const customerNameMap = Object.fromEntries(
        (allCustomersRes.data || []).map((c) => [c.id, c.name]),
      );

      // Stock is derived as purchased − sold so it can never exceed purchases.
      // fabrics.available_meters drifts (sales without fabric_id don't
      // decrement it), so summing it inflates inventory value.
      // Attribution uses the shared helper, so it matches migration 041 and
      // the Reports Stock tab exactly — a duplicated fabric name can never be
      // subtracted from two rows at once.
      const { soldByFabricId } = buildSoldMeters(
        fabricsRes,
        salesRes,
      );
      const availableFor = (f) =>
        Math.max(
          0,
          (Number(f.total_meters) || 0) - (soldByFabricId.get(f.id) || 0),
        );
      const invValue = (fabricsRes || []).reduce(
        (s, f) =>
          s + availableFor(f) * (Number(f.purchase_price_per_meter) || 0),
        0,
      );
      const totalMeters = (fabricsRes || []).reduce(
        (s, f) => s + availableFor(f),
        0,
      );
      const totalQuantity =
        (fabricsRes || []).reduce((s, f) => {
          const num = parseFloat((f.quantity || "").replace(/[^0-9.]/g, ""));
          return s + (isNaN(num) ? 0 : num);
        }, 0);

      // Sales are stored pre-discount (total_amount = meters * price), so
      // net sales = total_amount - discount_amount to stay consistent with margin.
      const currSales =
        thisMoSales.data?.reduce(
          (s, r) => s + netSaleAmount(r),
          0,
        ) || 0;
      const prevSales =
        prevMoSales.data?.reduce(
          (s, r) => s + netSaleAmount(r),
          0,
        ) || 0;
      const currProfit =
        thisMoSales.data?.reduce((s, r) => s + (r.margin || 0), 0) || 0;
      const prevProfit =
        prevMoSales.data?.reduce((s, r) => s + (r.margin || 0), 0) || 0;
      // "Collected" = actual cash received during the month (payments by date)
      const currCollected =
        thisMoPayments.data?.reduce((s, r) => s + (r.amount || 0), 0) || 0;
      const prevCollected =
        prevMoPayments.data?.reduce((s, r) => s + (r.amount || 0), 0) || 0;
      // "To collect" = outstanding balance of sales made in this month
      const currToCollect =
        thisMoToCollect.data?.reduce(
          (s, r) => s + (r.remaining_amount || 0),
          0,
        ) || 0;
      const prevToCollect =
        prevMoToCollect.data?.reduce(
          (s, r) => s + (r.remaining_amount || 0),
          0,
        ) || 0;
      const totalRemaining = (salesRes || []).reduce(
        (s, r) => s + (Number(r.remaining_amount) || 0),
        0,
      );
      const totalPaidAmount = (salePayments || []).reduce(
        (s, r) => s + (Number(r.amount) || 0),
        0,
      );
      const availableToReinvest =
        Math.round(
          calculateAccountBalances({
            partners,
            salePayments,
            deposits,
            withdrawals,
            purchasePayments,
            expenses,
          }).reduce((sum, account) => sum + account.closing, 0) * 100,
        ) / 100;

      setStats({
        thisMonthSales: currSales,
        thisMonthProfit: currProfit,
        thisMonthCollected: currCollected,
        thisMonthToCollect: currToCollect,
        pendingSalePayments: totalRemaining,
        pendingPurchasePayments: (purchasesRes || []).reduce(
          (s, r) =>
            s +
            Math.max(
              (Number(r.total_amount) || 0) - (Number(r.paid_amount) || 0),
              0,
            ),
          0,
        ),
        paidPurchasePayments: (purchasesRes || []).reduce(
          (s, r) => s + (Number(r.paid_amount) || 0),
          0,
        ),
        totalFabrics: (fabricsRes || []).length,
        totalFabricMeters: totalMeters,
        totalFabricQuantity: totalQuantity,
        inventoryValue: invValue,
        totalCustomers: customersRes.count || 0,
        totalPurchases: (purchasesRes || []).reduce(
          (s, r) => s + (Number(r.total_amount) || 0),
          0,
        ),
        collectedAmount: totalPaidAmount,
        reinvestedAmount: (purchasePayments || []).reduce(
          (s, r) => s + (Number(r.reinvested_amount) || 0),
          0,
        ),
        freshAmount: Math.max(
          (purchasesRes || []).reduce(
            (s, r) => s + (Number(r.paid_amount) || 0),
            0,
          ) -
            (purchasePayments || []).reduce(
              (s, r) => s + (Number(r.reinvested_amount) || 0),
              0,
            ),
          0,
        ),
        availableToReinvest,
      });
      const toCollectChange = pctChange(currToCollect, prevToCollect);
      setChanges({
        sales: pctChange(currSales, prevSales),
        profit: pctChange(currProfit, prevProfit),
        collected: pctChange(currCollected, prevCollected),
        // An increase in "to collect" is bad news (more unpaid), so flag it as red
        toCollect:
          toCollectChange && {
            ...toCollectChange,
            good: !toCollectChange.good,
          },
      });

      const trendMonthKeys = Array.from({ length: 6 }, (_, index) =>
        monthKeyOf(new Date(now.getFullYear(), now.getMonth() - 5 + index, 1)),
      );
      const trendByMonth = new Map(
        trendMonthKeys.map((key) => [
          key,
          { sales: 0, profit: 0, collected: 0, toCollect: 0 },
        ]),
      );
      (salesRes || []).forEach((sale) => {
        if (!sale.sale_date) return;
        const trend = trendByMonth.get(monthKeyOf(sale.sale_date));
        if (!trend) return;
        trend.sales += netSaleAmount(sale);
        trend.profit += Number(sale.margin) || 0;
        trend.toCollect += Number(sale.remaining_amount) || 0;
      });
      (salePayments || []).forEach((payment) => {
        if (!payment.payment_date) return;
        const trend = trendByMonth.get(monthKeyOf(payment.payment_date));
        if (trend) trend.collected += Number(payment.amount) || 0;
      });
      setMonthlyTrends({
        sales: trendMonthKeys.map((key) => trendByMonth.get(key).sales),
        profit: trendMonthKeys.map((key) => trendByMonth.get(key).profit),
        collected: trendMonthKeys.map((key) => trendByMonth.get(key).collected),
        toCollect: trendMonthKeys.map((key) => trendByMonth.get(key).toCollect),
      });

      // Set initial period stats to current month
      setPeriodStats({
        sales: currSales,
        profit: currProfit,
        collected: currCollected,
        toCollect: currToCollect,
      });

      // Group recent sales
      const rawSales = recentRes.data || [];
      const groups = {};
      rawSales.forEach((sale) => {
        const key = sale.sale_group_id || sale.id;
        if (!groups[key]) {
          groups[key] = {
            id: key,
            sale_date: sale.sale_date,
            customer_id: sale.customer_id,
            customer_name:
              customerNameMap[sale.customer_id] ||
              sale.customer_name ||
              "Walk-in",
            firstFabricName: sale.fabric_name,
            total_amount: 0,
            createdAt: sale.created_at || sale.sale_date,
            items: [],
          };
        }
        groups[key].items.push(sale);
        groups[key].total_amount += netSaleAmount(sale);
        if (sale.fabric_name) groups[key].firstFabricName = sale.fabric_name;
        if (sale.created_at > groups[key].createdAt) {
          groups[key].createdAt = sale.created_at;
        }
      });

      const groupedRecentSales = Object.values(groups)
        .sort((a, b) => {
          const dateDiff = new Date(b.sale_date) - new Date(a.sale_date);
          if (dateDiff !== 0) return dateDiff;
          return new Date(b.createdAt) - new Date(a.createdAt);
        })
        .slice(0, 6);

      setRecentSales(groupedRecentSales);
    } catch (err) {
      console.error("Error fetching stats:", err);
      setError("Failed to load dashboard data. Please refresh.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const fetchPeriodStats = useCallback(async () => {
    try {
      let startDate, endDate;
      const now = new Date();

      if (selectedPeriod === "month") {
        const monthStr = String(selectedMonth + 1).padStart(2, "0");
        startDate = `${selectedYear}-${monthStr}-01`;
        // Calculate last day of the month
        const lastDay = new Date(selectedYear, selectedMonth + 1, 0).getDate();
        endDate = `${selectedYear}-${monthStr}-${lastDay}`;
      } else if (selectedPeriod === "year") {
        startDate = `${selectedYear}-01-01`;
        endDate = `${selectedYear}-12-31`;
      } else {
        // all time
        startDate = "2000-01-01";
        endDate = "2099-12-31";
      }

      // Paged: Supabase caps a single select at 1000 rows, so the "all time"
      // period would silently undercount. Each query is isolated so one
      // failure can't zero out the whole period view.
      // Every paged query MUST be ordered — offset paging without a stable
      // ORDER BY lets Postgres return rows in a different order per page,
      // which silently skips and duplicates rows across the page boundary.
      const safeAll = async (label, build) => {
        try {
          return await fetchAllRows((from, to) => build(from, to));
        } catch (e) {
          console.error(`Query failed [${label}]:`, e?.message || e);
          return [];
        }
      };

      const [periodSales, toCollectRows, collectRows] = await Promise.all([
        safeAll("sales:period", (from, to) =>
          supabase
            .from("sales")
            .select("total_amount, margin, discount_amount")
            .gte("sale_date", startDate)
            .lte("sale_date", endDate)
            .order("id")
            .range(from, to),
        ),
        safeAll("sales:period-toCollect", (from, to) =>
          supabase
            .from("sales")
            .select("remaining_amount")
            .gte("sale_date", startDate)
            .lte("sale_date", endDate)
            .order("id")
            .range(from, to),
        ),
        safeAll("sale_payments:period", (from, to) =>
          supabase
            .from("sale_payments")
            .select("amount")
            .gte("payment_date", startDate)
            .lte("payment_date", endDate)
            .order("id")
            .range(from, to),
        ),
      ]);

      setPeriodStats({
        // Sales are stored pre-discount, so net them for a revenue figure that
        // matches the margin-based gross profit below.
        sales: periodSales.reduce(
          (s, r) => s + netSaleAmount(r),
          0,
        ),
        // Gross profit only — this project has no net-profit concept.
        profit: periodSales.reduce((s, r) => s + (r.margin || 0), 0),
        // "Collected" is actual payments received in the period, never
        // sales.paid_amount (see AGENTS.md business rules).
        collected: collectRows.reduce((s, r) => s + (r.amount || 0), 0),
        toCollect: toCollectRows.reduce(
          (s, r) => s + (r.remaining_amount || 0),
          0,
        ),
      });
    } catch (err) {
      console.error("Error fetching period stats:", err);
    }
  }, [selectedPeriod, selectedYear, selectedMonth]);

  // Fetch period stats when selection changes (after initial load)
  useEffect(() => {
    if (loading) return;
    fetchPeriodStats();
  }, [fetchPeriodStats]);

  if (loading) {
    return <LoadingSpinner className="h-64" />;
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-red-500">{error}</p>
      </div>
    );
  }

  const now = new Date();
  const monthName = formatMonthName(now);

  const periodLabel =
    selectedPeriod === "month"
      ? `${MONTHS[selectedMonth]} ${selectedYear}`
      : selectedPeriod === "year"
        ? `${selectedYear}`
        : "All Time";

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500 mt-0.5 text-sm">
          {monthName} {now.getFullYear()} overview
        </p>
      </div>

      {/* This month stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            title: `${monthName} Sales`,
            value: stats.thisMonthSales,
            change: changes.sales,
            trend: monthlyTrends.sales,
            trendColor: "text-primary-500",
            trendLabel: "Net sales over the last six months",
            icon: TrendingUp,
            iconBg: "bg-primary-600",
            valueBg: "text-gray-900",
          },
          {
            title: `${monthName} Profit`,
            value: stats.thisMonthProfit,
            change: changes.profit,
            trend: monthlyTrends.profit,
            trendColor: "text-green-500",
            trendLabel: "Gross profit over the last six months",
            icon: DollarSign,
            iconBg: "bg-green-500",
            valueBg: "text-green-700",
          },
          {
            title: `${monthName} Collected`,
            value: stats.thisMonthCollected,
            change: changes.collected,
            trend: monthlyTrends.collected,
            trendColor: "text-emerald-500",
            trendLabel: "Payments received over the last six months",
            icon: Receipt,
            iconBg: "bg-green-500",
            valueBg: "text-green-600",
            subtitle: "Cash received this month",
          },
          {
            title: `${monthName} To Collect`,
            value: stats.thisMonthToCollect,
            change: changes.toCollect,
            trend: monthlyTrends.toCollect,
            trendColor: "text-gold-600",
            trendLabel:
              "Current outstanding balances for sales made in the last six months",
            icon: CreditCard,
            iconBg: "bg-gold-600",
            valueBg: "text-gold-700",
            subtitle: "Pending from customers",
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.title} className="card-hover p-4">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-medium text-gray-500 leading-tight">
                  {card.title}
                </p>
                <div className={`${card.iconBg} p-1.5 rounded-lg`}>
                  <Icon className="w-3.5 h-3.5 text-white" />
                </div>
              </div>
              <div className="flex items-end justify-between gap-2">
                <p className={`text-xl font-bold ${card.valueBg}`}>
                  {formatINRMasked(card.value, showAmount)}
                </p>
                <TrendSparkline
                  values={card.trend}
                  label={card.trendLabel}
                  className={`hidden h-8 w-16 shrink-0 sm:block xl:w-24 ${card.trendColor}`}
                />
              </div>
              <TrendSparkline
                values={card.trend}
                label={card.trendLabel}
                className={`mt-2 h-6 w-full sm:hidden ${card.trendColor}`}
              />
              {card.change && (
                <p
                  className={`text-xs mt-1 flex items-center gap-0.5 ${card.change.good ? "text-green-600" : "text-red-500"}`}
                >
                  {card.change.up ? (
                    <TrendingUp className="w-3 h-3" />
                  ) : (
                    <TrendingDown className="w-3 h-3" />
                  )}
                  {card.change.up ? "+" : "-"}
                      {card.change.value}% vs last month
                </p>
              )}
              {card.subtitle && (
                <p className="text-xs text-gray-400 mt-1">{card.subtitle}</p>
              )}
            </div>
          );
        })}
      </div>

      {/* Period selector */}
      <div className="flex items-center gap-3">
        <div className="flex bg-gray-100 rounded-lg p-0.5 text-xs">
          {[
            ["month", "Month"],
            ["year", "Year"],
            ["all", "All Time"],
          ].map(([v, l]) => (
            <button
              key={v}
              onClick={() => setSelectedPeriod(v)}
              className={`px-3 py-1.5 rounded-md font-medium transition-all ${selectedPeriod === v ? "bg-white shadow text-gray-900" : "text-gray-500"}`}
            >
              {l}
            </button>
          ))}
        </div>
        {selectedPeriod !== "all" && (
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="input w-24 text-xs"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        )}
        {selectedPeriod === "month" && (
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(Number(e.target.value))}
            className="input w-24 text-xs"
          >
            {MONTHS.map((m, i) => (
              <option key={i} value={i}>
                {m}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Period stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            title: `${periodLabel} Sales`,
            value: periodStats.sales,
            icon: TrendingUp,
            iconBg: "bg-primary-600",
            valueBg: "text-gray-900",
          },
          {
            title: `${periodLabel} Profit`,
            value: periodStats.profit,
            icon: DollarSign,
            iconBg: "bg-green-500",
            valueBg: "text-green-700",
          },
          {
            title: `${periodLabel} Collected`,
            value: periodStats.collected,
            icon: Receipt,
            iconBg: "bg-green-500",
            valueBg: "text-green-600",
          },
          {
            title: `${periodLabel} To Collect`,
            value: periodStats.toCollect,
            icon: CreditCard,
            iconBg: "bg-gold-600",
            valueBg: "text-gold-700",
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.title} className="card-hover p-4">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-medium text-gray-500 leading-tight">
                  {card.title}
                </p>
                <div className={`${card.iconBg} p-1.5 rounded-lg`}>
                  <Icon className="w-3.5 h-3.5 text-white" />
                </div>
              </div>
              <p className={`text-xl font-bold ${card.valueBg}`}>
                {formatINRMasked(card.value, showAmount)}
              </p>
            </div>
          );
        })}
      </div>

      {/* All-time totals */}
      <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
        Lifetime Summary
      </div>

      {/* Reinvestment & Supplier Payments row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Reinvestment widget */}
        <div className="card-hover p-4">
          <p className="text-xs font-medium text-gray-500 mb-3 uppercase tracking-wide">
            Collected vs Reinvested
          </p>
          <div className="grid grid-cols-2 gap-3 mb-3">
            <div>
              <p className="text-xs text-gray-400">Total Collected</p>
              <p className="text-sm font-bold text-primary-600 mt-0.5">
                {formatINRMasked(stats.collectedAmount, showAmount)}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-400">Reinvested</p>
              <p className="text-sm font-bold text-emerald-600 mt-0.5">
                {formatINRMasked(stats.reinvestedAmount, showAmount)}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-400">Fresh Capital</p>
              <p className="text-sm font-bold text-primary-600 mt-0.5">
                {formatINRMasked(stats.freshAmount, showAmount)}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-400">Available to Reinvest</p>
              <p
                className={`text-sm font-bold mt-0.5 ${
                  stats.availableToReinvest >= 0
                    ? "text-green-600"
                    : "text-red-500"
                }`}
              >
                {formatINRMasked(
                  stats.availableToReinvest,
                  showAmount,
                )}
              </p>
            </div>
          </div>
          {stats.collectedAmount > 0 && (
            <>
              <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden flex">
                <div
                  className="h-2.5 bg-emerald-500"
                  style={{
                    width: `${Math.min((stats.reinvestedAmount / stats.collectedAmount) * 100, 100)}%`,
                  }}
                />
              </div>
              <p className="text-xs text-gray-400 mt-1.5">
                {Math.round(
                  (stats.reinvestedAmount / stats.collectedAmount) * 100,
                )}
                % of collected amount reinvested
              </p>
            </>
          )}
        </div>

        {/* Supplier payment breakdown */}
        <div className="card-hover p-4">
          <p className="text-xs font-medium text-gray-500 mb-3 uppercase tracking-wide">
            Supplier Payments
          </p>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <p className="text-xs text-gray-400">Purchased</p>
              <p className="text-sm font-bold text-gray-900 mt-0.5">
                {formatINRMasked(stats.totalPurchases, showAmount)}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-400">Paid</p>
              <p className="text-sm font-bold text-green-600 mt-0.5">
                {formatINRMasked(stats.paidPurchasePayments, showAmount)}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-400">Pending</p>
              <p className="text-sm font-bold text-gold-700 mt-0.5">
                {formatINRMasked(stats.pendingPurchasePayments, showAmount)}
              </p>
            </div>
          </div>
          <div className="mt-3 h-2.5 bg-gray-100 rounded-full overflow-hidden flex">
            <div
              className="h-2.5 bg-green-500"
              style={{
                width:
                  stats.totalPurchases > 0
                    ? `${(stats.paidPurchasePayments / stats.totalPurchases) * 100}%`
                    : "0%",
              }}
            />
            <div
              className="h-2.5 bg-gold-500"
              style={{
                width:
                  stats.totalPurchases > 0
                    ? `${(stats.pendingPurchasePayments / stats.totalPurchases) * 100}%`
                    : "0%",
              }}
            />
          </div>
          <div className="flex items-center gap-3 mt-1.5">
            <span className="flex items-center gap-1 text-xs text-gray-400">
              <span className="w-2 h-2 rounded-full bg-green-500 inline-block"></span>
              {stats.totalPurchases > 0
                ? Math.round(
                    (stats.paidPurchasePayments / stats.totalPurchases) * 100,
                  )
                : 0}
              % paid
            </span>
            <span className="flex items-center gap-1 text-xs text-gray-400">
              <span className="w-2 h-2 rounded-full bg-gold-500 inline-block"></span>
              {stats.totalPurchases > 0
                ? Math.round(
                    (stats.pendingPurchasePayments / stats.totalPurchases) *
                      100,
                  )
                : 0}
              % pending
            </span>
          </div>
        </div>
      </div>

      {/* Inventory, Customers */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="card p-4 flex items-center gap-3">
          <div className="bg-primary-100 p-3 rounded-xl shrink-0">
            <Package className="w-6 h-6 text-primary-600" />
          </div>
          <div>
            <p className="text-xs text-gray-500">Total Fabrics</p>
            <p className="text-2xl font-bold text-gray-900">
              {stats.totalFabrics}
            </p>
          </div>
        </div>
        <div className="card p-4 flex items-center gap-3">
          <div className="bg-gold-100 p-3 rounded-xl shrink-0">
            <Package className="w-6 h-6 text-gold-700" />
          </div>
          <div>
            <p className="text-xs text-gray-500">Total Quantity</p>
            <p className="text-2xl font-bold text-gold-800">
              {stats.totalFabricQuantity}
            </p>
            <p className="text-xs text-gold-700 mt-0.5">units</p>
          </div>
        </div>
        <div className="card p-4 flex items-center gap-3">
          <div className="bg-primary-100 p-3 rounded-xl shrink-0">
            <Package className="w-6 h-6 text-primary-600" />
          </div>
          <div>
            <p className="text-xs text-gray-500">Total Stock</p>
            <p className="text-2xl font-bold text-primary-700">
              {stats.totalFabricMeters.toFixed(2)}
            </p>
            <p className="text-xs text-primary-600 mt-0.5">meters</p>
          </div>
        </div>
        <div className="card p-4 flex items-center gap-3">
          <div className="bg-accent-100 p-3 rounded-xl shrink-0">
            <Users className="w-6 h-6 text-accent-600" />
          </div>
          <div>
            <p className="text-xs text-gray-500">Customers</p>
            <p className="text-2xl font-bold text-gray-900">
              {stats.totalCustomers}
            </p>
          </div>
        </div>
      </div>

      {/* Recent Sales */}
      <div className="card">
        <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
          <h2 className="font-semibold text-gray-900">Recent Sales</h2>
          <span className="text-xs text-gray-400">Last 6</span>
        </div>
        {recentSales.length === 0 ? (
          <div className="py-10 text-center">
            <TrendingUp className="w-8 h-8 text-gray-300 mx-auto mb-2" />
            <p className="text-sm text-gray-400">No sales yet</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {recentSales.map((group) => (
              <div
                key={group.id}
                className="px-4 py-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="font-medium text-gray-900 text-sm truncate">
                    {group.customer_name}
                  </p>
                  <p className="text-xs text-gray-400 truncate">
                    {group.firstFabricName || "—"}
                    {group.items.length > 1 &&
                      ` (+${group.items.length - 1} more)`}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-semibold text-gray-900 text-sm">
                    {formatINRMasked(group.total_amount, showAmount)}
                  </p>
                  <p className="text-xs text-gray-400">
                    {formatDateShort(group.sale_date)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
