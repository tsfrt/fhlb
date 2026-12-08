import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CircleDollarSign,
  AppWindow,
  Database,
  ShieldCheck,
  Cpu,
  Server,
  Workflow,
  Radio,
  RefreshCw,
  PieChart as PieChartIcon,
  BarChart3,
  Table2,
  SlidersHorizontal,
  BellRing,
  Tags,
  LayoutDashboard,
  Gauge,
  CheckCircle2,
  Sparkles,
  AlertCircle,
} from "lucide-react";
import { Panel } from "@/components/common/panel";
import { BarChartView, DonutChartView } from "@/components/common/charts";
import { Skeleton } from "@/components/ui/skeleton";
import { CHART_COLORS } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/cost-controls")({ component: CostControlsView });

const BLUE = "0.72 0.14 233";
const TEAL = "0.74 0.13 205";
const PURPLE = "0.68 0.19 300";
const CORAL = "0.66 0.22 20";
const AMBER = "0.8 0.16 85";
const EMERALD = "0.75 0.15 155";

type CostScope = "fhlb" | "workspace";
type CostWindow = 7 | 30 | 90;
type ControlFilter = "all" | "active" | "option";

interface RowsResponse {
  columns: string[];
  rows: Record<string, unknown>[];
}

async function fetchRows(path: string, params: Record<string, string | number>): Promise<RowsResponse> {
  const qs = new URLSearchParams(
    Object.entries(params).map(([k, v]) => [k, String(v)]),
  ).toString();
  const res = await fetch(`${path}?${qs}`);
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json();
}

function fmtUsd(v: number): string {
  if (!Number.isFinite(v)) return "$0.00";
  if (v >= 1000) return `$${v.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
  return `$${v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtDbu(v: number): string {
  if (!Number.isFinite(v)) return "0";
  if (v >= 100) return v.toLocaleString(undefined, { maximumFractionDigits: 1 });
  return v.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

type CostLever = {
  title: string;
  knob: string;
  status: "active" | "option";
  impact: string;
};

type ControlPillar = {
  id: string;
  name: string;
  compute: string;
  accent: string;
  icon: ReactNode;
  levers: CostLever[];
  summary: string;
};

const CONTROL_PILLARS: ControlPillar[] = [
  {
    id: "apps",
    name: "Databricks Apps",
    compute: "fhlb-command-center · PR previews",
    accent: BLUE,
    icon: <AppWindow className="size-5" />,
    levers: [
      {
        title: "Auto-destroy PR preview apps",
        knob: "pr-cleanup.yml → bundle destroy",
        status: "active",
        impact: "Tears down ephemeral preview compute the moment a PR merges or closes.",
      },
      {
        title: "Right-sized worker footprint",
        knob: "app.yml → --workers 2",
        status: "active",
        impact: "Matches FastAPI concurrency to executive cockpit traffic without over-provisioning.",
      },
      {
        title: "CI concurrency cancellation",
        knob: "cancel-in-progress: true",
        status: "active",
        impact: "Cancels superseded PR builds/deploys so rapid commits never stack compute.",
      },
      {
        title: "Off-hours stop schedule",
        knob: "Apps API / Workflow stop-start",
        status: "option",
        impact: "Stop non-production or demo apps overnight and on weekends (~65% compute savings).",
      },
    ],
    summary: "Zero orphaned preview apps",
  },
  {
    id: "warehouse",
    name: "SQL Warehouse",
    compute: "Serverless SQL · Statement Execution",
    accent: TEAL,
    icon: <Database className="size-5" />,
    levers: [
      {
        title: "Serverless auto-stop idle shutdown",
        knob: "auto_stop_mins: 5–10",
        status: "active",
        impact: "Suspends SQL compute minutes after the last cockpit query; instant sub-second resume.",
      },
      {
        title: "Client + result-set caching",
        knob: "React Query + DBSQL cache",
        status: "active",
        impact: "Reuses warehouse result cache and client cache across repeated tab switches.",
      },
      {
        title: "Right-sized cluster & max scaling cap",
        knob: "2X-Small / X-Small · max_clusters",
        status: "option",
        impact: "Caps peak concurrency scale-out so ad-hoc spikes stay within predictable DBU bounds.",
      },
      {
        title: "Query timeout & statement guardrails",
        knob: "wait_timeout + warehouse policy",
        status: "option",
        impact: "Aborts runaway ad-hoc or Genie queries before they consume unbounded warehouse time.",
      },
    ],
    summary: "Pay only for active query seconds",
  },
  {
    id: "gateway",
    name: "AI Gateway & LLMs",
    compute: "fhlb-governed-llm · Genie Agent",
    accent: PURPLE,
    icon: <ShieldCheck className="size-5" />,
    levers: [
      {
        title: "Daily briefing & anomaly caching",
        knob: "Lakebase briefing_cache · anomaly_scan",
        status: "active",
        impact: "Runs expensive LLM & Genie deep research once/day per persona; serves cached reads all day.",
      },
      {
        title: "Gateway rate limits & token caps",
        knob: "ai_gateway.rate_limits + max_tokens",
        status: "active",
        impact: "Enforces QPM/TPM limits per caller and caps completion length (200–400 tokens).",
      },
      {
        title: "Usage tracking & inference tables",
        knob: "usage_tracking_config + ai_narrative_audit",
        status: "active",
        impact: "Logs every prompt, token count, and latency for per-persona spend attribution.",
      },
      {
        title: "Tiered model routing",
        knob: "AI Gateway route / fallback",
        status: "option",
        impact: "Route lightweight follow-up suggestions to smaller models; reserve Sonnet for board briefings.",
      },
    ],
    summary: "Bounded token spend per persona",
  },
  {
    id: "serving",
    name: "Model Serving (ML)",
    compute: "fhlb-member-credit-risk (XGBoost)",
    accent: CORAL,
    icon: <Cpu className="size-5" />,
    levers: [
      {
        title: "Daily cached scoring pass",
        knob: "Lakebase early_warning_cache",
        status: "active",
        impact: "Scores the full member portfolio once/day and caches results with on-demand Rescore.",
      },
      {
        title: "CPU-only Small workload tier",
        knob: "workload_size: Small (CPU)",
        status: "active",
        impact: "Serves classical XGBoost PD inference on low-cost CPU rather than GPU instances.",
      },
      {
        title: "Scale-to-zero on idle endpoints",
        knob: "scale_to_zero_enabled: true",
        status: "option",
        impact: "Drops endpoint replicas to zero between scoring passes to eliminate idle serving DBUs.",
      },
      {
        title: "Batch scoring job for non-interactive runs",
        knob: "Scheduled Lakeflow Job + UC table",
        status: "option",
        impact: "Replace always-on REST endpoints with nightly batch scoring when live scoring isn't required.",
      },
    ],
    summary: "Eliminate idle inference burn",
  },
  {
    id: "lakebase",
    name: "Lakebase Autoscaling",
    compute: "Managed Postgres · projects/fhlb",
    accent: AMBER,
    icon: <Server className="size-5" />,
    levers: [
      {
        title: "Copy-on-write PR database branching",
        knob: "databricks postgres create-branch",
        status: "active",
        impact: "PR branches share storage pages with production — zero duplicated storage charges.",
      },
      {
        title: "Automatic PR branch teardown",
        knob: "pr-cleanup.yml → delete-branch",
        status: "active",
        impact: "Deletes ephemeral branch compute and endpoints as soon as a PR closes or merges.",
      },
      {
        title: "Autoscaling CU bounds & scale-to-zero",
        knob: "min_cu / max_cu + suspend_timeout",
        status: "option",
        impact: "Caps max Postgres compute units and suspends idle branch endpoints automatically.",
      },
      {
        title: "Branch TTL expiry fallback",
        knob: "spec.expires_at (e.g. 7d TTL)",
        status: "option",
        impact: "Auto-expires abandoned feature branches even if a cleanup workflow is skipped.",
      },
    ],
    summary: "Zero storage duplication across PRs",
  },
  {
    id: "pipeline",
    name: "Lakeflow Pipeline & Storage",
    compute: "fhlb-data-pipeline · Unity Catalog",
    accent: EMERALD,
    icon: <Workflow className="size-5" />,
    levers: [
      {
        title: "Triggered Serverless execution",
        knob: "continuous: false · serverless: true",
        status: "active",
        impact: "Compute spins up solely for scheduled refreshes and terminates immediately afterward.",
      },
      {
        title: "PR validation without full rebuilds",
        knob: "bundle validate / --validate-only",
        status: "active",
        impact: "Verifies the 38-table DAG on every PR without spending DBUs rebuilding lakehouse tables.",
      },
      {
        title: "Incremental / CDC materialized views",
        knob: "SDP incremental refresh",
        status: "option",
        impact: "Processes only changed rows on daily runs instead of full-table recomputation.",
      },
      {
        title: "Predictive Optimization & VACUUM TTL",
        knob: "UC managed tables + retention policy",
        status: "option",
        impact: "Automates compaction and purges stale Delta history to keep cloud storage lean.",
      },
    ],
    summary: "No always-on ETL clusters",
  },
];

const PLATFORM_GUARDRAILS = [
  {
    icon: <SlidersHorizontal className="size-4" />,
    title: "Serverless Budget Policies",
    detail: "Attach workspace/user budget policies to Serverless SQL, Apps, and Jobs to tag usage and enforce spend caps.",
    accent: BLUE,
  },
  {
    icon: <BellRing className="size-4" />,
    title: "Account Budget Alerts",
    detail: "Configure monthly USD thresholds with email/Slack notifications at 50%, 80%, and 100% of target spend.",
    accent: CORAL,
  },
  {
    icon: <Tags className="size-4" />,
    title: "Custom Chargeback Tags",
    detail: "Tag DABs resources by app, environment (prod vs. pr-<N>), and cost center for system.billing attribution.",
    accent: AMBER,
  },
  {
    icon: <LayoutDashboard className="size-4" />,
    title: "AI/BI Cost Dashboard",
    detail: "Version-controlled Lakeview dashboard in dashboards/fhlb_app_cost.lvdash.json for executive FinOps reviews.",
    accent: EMERALD,
  },
];

function SectionHeading({
  kicker,
  title,
  icon,
  accent = BLUE,
}: {
  kicker: string;
  title: string;
  icon: ReactNode;
  accent?: string;
}) {
  return (
    <div
      className="animate-fade-up flex items-center gap-2 pt-3"
      style={{ ["--persona" as string]: `oklch(${accent})` }}
    >
      <span className="persona-bg-soft persona-text grid size-8 place-items-center rounded-lg">
        {icon}
      </span>
      <div>
        <div className="persona-text text-[10.5px] font-semibold uppercase tracking-[0.14em]">
          {kicker}
        </div>
        <h3 className="text-base font-semibold leading-tight">{title}</h3>
      </div>
    </div>
  );
}

function MetricCard({
  label,
  value,
  sub,
  accent,
  icon,
}: {
  label: string;
  value: string;
  sub: string;
  accent: string;
  icon: ReactNode;
}) {
  return (
    <div
      className="animate-fade-up glass-persona flex flex-col gap-1.5 rounded-2xl p-4"
      style={{ ["--persona" as string]: `oklch(${accent})` }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
        <span className="persona-bg-soft persona-text grid size-7 place-items-center rounded-lg">
          {icon}
        </span>
      </div>
      <div className="tnum text-2xl font-semibold tracking-tight text-foreground">{value}</div>
      <div className="truncate text-[11.5px] text-muted-foreground">{sub}</div>
    </div>
  );
}

function ControlPillarCard({
  pillar,
  filter,
  index,
}: {
  pillar: ControlPillar;
  filter: ControlFilter;
  index: number;
}) {
  const levers = pillar.levers.filter((l) => filter === "all" || l.status === filter);
  return (
    <div
      className="animate-fade-up glass-persona flex flex-col gap-3 rounded-2xl p-4"
      style={{
        ["--persona" as string]: `oklch(${pillar.accent})`,
        animationDelay: `${100 + index * 70}ms`,
      }}
    >
      <div className="flex items-center gap-3">
        <div className="persona-bg-soft persona-text arch-float grid size-10 shrink-0 place-items-center rounded-xl">
          {pillar.icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">{pillar.name}</div>
          <div className="truncate text-[11px] text-muted-foreground">{pillar.compute}</div>
        </div>
      </div>

      <div className="space-y-2">
        {levers.map((l) => (
          <div
            key={l.title}
            className="rounded-xl border border-border/50 bg-background/45 p-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="text-xs font-medium leading-snug text-foreground/95">{l.title}</div>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                  l.status === "active"
                    ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                    : "border border-border/70 bg-background/60 text-muted-foreground",
                )}
              >
                {l.status === "active" ? "Active" : "Option"}
              </span>
            </div>
            <code className="mt-1 block truncate font-mono text-[10.5px] text-[var(--persona)]">
              {l.knob}
            </code>
            <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{l.impact}</p>
          </div>
        ))}
      </div>

      <div className="persona-text mt-auto pt-0.5 text-xs font-semibold">{pillar.summary}</div>
    </div>
  );
}

function CostControlsView() {
  const [scope, setScope] = useState<CostScope>("fhlb");
  const [days, setDays] = useState<CostWindow>(30);
  const [controlFilter, setControlFilter] = useState<ControlFilter>("all");

  const computeQuery = useQuery({
    queryKey: ["cost", "by-compute", scope, days],
    queryFn: () => fetchRows("/api/cost/by-compute", { scope, days }),
    staleTime: 60_000,
    retry: 1,
  });

  const trendQuery = useQuery({
    queryKey: ["cost", "daily-trend", scope, days],
    queryFn: () => fetchRows("/api/cost/daily-trend", { scope, days }),
    staleTime: 60_000,
    retry: 1,
  });

  const isLoading = computeQuery.isLoading || trendQuery.isLoading;
  const isFetching = computeQuery.isFetching || trendQuery.isFetching;
  const error = computeQuery.error || trendQuery.error;

  const {
    totalUsd,
    totalDbus,
    dailyRunRate,
    topDriver,
    byComputeType,
    skuRows,
    trendSeries,
    trendKeys,
  } = useMemo(() => {
    const rawRows = computeQuery.data?.rows ?? [];
    const grouped = new Map<string, { compute_type: string; cost_usd: number; dbus: number }>();
    let sumUsd = 0;
    let sumDbus = 0;

    for (const r of rawRows) {
      const ct = String(r.compute_type ?? "Other");
      const usd = Number(r.cost_usd) || 0;
      const dbu = Number(r.dbus) || 0;
      sumUsd += usd;
      sumDbus += dbu;
      const prev = grouped.get(ct) ?? { compute_type: ct, cost_usd: 0, dbus: 0 };
      prev.cost_usd = Number((prev.cost_usd + usd).toFixed(2));
      prev.dbus = Number((prev.dbus + dbu).toFixed(3));
      grouped.set(ct, prev);
    }

    const sortedTypes = Array.from(grouped.values()).sort(
      (a, b) => b.cost_usd - a.cost_usd || b.dbus - a.dbus,
    );

    // Trend pivot by usage_date, grouping smaller compute types into "Other" if > 6
    const rawTrend = trendQuery.data?.rows ?? [];
    const topNames = sortedTypes.slice(0, 6).map((x) => x.compute_type);
    const topSet = new Set(topNames);
    const byDate = new Map<string, Record<string, string | number>>();
    let hasOther = false;

    for (const r of rawTrend) {
      const dt = String(r.usage_date ?? "");
      const ctRaw = String(r.compute_type ?? "Other");
      const ct = topSet.has(ctRaw) ? ctRaw : "Other";
      if (ct === "Other") hasOther = true;
      const usd = Number(r.cost_usd) || 0;
      const entry = byDate.get(dt) ?? { date: dt.slice(5) };
      entry[ct] = Number(((Number(entry[ct]) || 0) + usd).toFixed(2));
      byDate.set(dt, entry);
    }

    const activeDaysCount = byDate.size || 1;
    const keys = hasOther ? [...topNames, "Other"] : topNames;
    const top = sortedTypes[0];

    const enrichedSkus = rawRows.map((r) => {
      const usd = Number(r.cost_usd) || 0;
      return {
        compute_type: String(r.compute_type ?? ""),
        product: String(r.product ?? ""),
        sku_name: String(r.sku_name ?? ""),
        active_days: Number(r.active_days) || 0,
        dbus: Number(r.dbus) || 0,
        cost_usd: usd,
        share_pct: sumUsd > 0 ? (usd / sumUsd) * 100 : 0,
      };
    });

    return {
      totalUsd: sumUsd,
      totalDbus: sumDbus,
      dailyRunRate: sumUsd / activeDaysCount,
      topDriver: top
        ? {
            name: top.compute_type,
            pct: sumUsd > 0 ? Math.round((top.cost_usd / sumUsd) * 100) : 0,
            usd: top.cost_usd,
          }
        : null,
      byComputeType: sortedTypes,
      skuRows: enrichedSkus,
      trendSeries: Array.from(byDate.values()),
      trendKeys: keys,
    };
  }, [computeQuery.data, trendQuery.data]);

  const activeControlCount = CONTROL_PILLARS.reduce(
    (n, p) => n + p.levers.filter((l) => l.status === "active").length,
    0,
  );
  const totalControlCount = CONTROL_PILLARS.reduce((n, p) => n + p.levers.length, 0);

  return (
    <div
      className="mx-auto max-w-6xl space-y-4"
      style={{ ["--persona" as string]: `oklch(${BLUE})` }}
    >
      {/* Intro */}
      <div className="animate-fade-up text-center">
        <div className="persona-text mb-1 flex items-center justify-center gap-1.5 text-xs font-semibold uppercase tracking-widest">
          <Radio className="size-3.5" /> FinOps · live billing telemetry
        </div>
        <h2 className="gradient-text text-2xl font-semibold tracking-tight">
          Compute cost visibility &amp; architectural cost controls
        </h2>
        <p className="mx-auto mt-1 max-w-2xl text-sm text-muted-foreground">
          Track real list-price spend across every compute type from{" "}
          <code className="text-foreground/90">system.billing.usage</code>, paired with concrete
          cost-control levers across Apps, SQL Warehouse, AI Gateway, Model Serving, Lakebase, and
          Lakeflow pipelines.
        </p>
      </div>

      {/* Dashboard controls bar */}
      <div
        className="animate-fade-up glass flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3"
        style={{ animationDelay: "50ms" }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Scope
          </span>
          <div className="inline-flex rounded-xl border border-border/60 bg-background/50 p-0.5">
            {(
              [
                { id: "fhlb", label: "FHLB App Stack" },
                { id: "workspace", label: "All Workspace Compute" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScope(opt.id)}
                className={cn(
                  "rounded-lg px-3 py-1 text-xs font-medium transition",
                  scope === opt.id
                    ? "persona-bg-soft persona-text"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <span className="ml-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Window
          </span>
          <div className="inline-flex rounded-xl border border-border/60 bg-background/50 p-0.5">
            {([7, 30, 90] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setDays(w)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-xs font-medium transition",
                  days === w
                    ? "persona-bg-soft persona-text"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {w}d
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background/50 px-2.5 py-1 text-[11px] text-muted-foreground">
            <span className="live-dot size-1.5 rounded-full bg-emerald-400" />
            system.billing.usage × list_prices
          </span>
          <button
            type="button"
            onClick={() => {
              void computeQuery.refetch();
              void trendQuery.refetch();
            }}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 bg-background/50 px-2.5 py-1 text-xs text-muted-foreground transition hover:text-foreground disabled:opacity-50"
          >
            <RefreshCw className={cn("size-3.5", isFetching && "animate-spin")} /> Refresh
          </button>
        </div>
      </div>

      {/* Error state if billing table unavailable */}
      {error && (
        <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl border-destructive/40 p-4 text-xs">
          <div className="flex items-center gap-2 text-destructive">
            <AlertCircle className="size-4 shrink-0" />
            <span>
              Unable to query <code className="font-mono">system.billing.usage</code>:{" "}
              {error instanceof Error ? error.message : String(error)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              void computeQuery.refetch();
              void trendQuery.refetch();
            }}
            className="rounded-lg border border-border/60 bg-background/60 px-3 py-1 text-xs font-medium text-foreground hover:bg-accent/40"
          >
            Retry
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-2xl" />
          ))
        ) : (
          <>
            <MetricCard
              label={`Est. spend (${days}d)`}
              value={fmtUsd(totalUsd)}
              sub={
                scope === "fhlb"
                  ? "List-price across FHLB compute components"
                  : "List-price across all workspace compute"
              }
              accent={BLUE}
              icon={<CircleDollarSign className="size-4" />}
            />
            <MetricCard
              label="Total usage"
              value={`${fmtDbu(totalDbus)} DBUs`}
              sub={`${byComputeType.length} compute ${byComputeType.length === 1 ? "type" : "types"} active`}
              accent={TEAL}
              icon={<Gauge className="size-4" />}
            />
            <MetricCard
              label="Avg daily run-rate"
              value={`${fmtUsd(dailyRunRate)}/day`}
              sub={`Across ${trendSeries.length || 1} active billing ${trendSeries.length === 1 ? "day" : "days"}`}
              accent={AMBER}
              icon={<BarChart3 className="size-4" />}
            />
            <MetricCard
              label="Top compute driver"
              value={topDriver ? `${topDriver.pct}%` : "—"}
              sub={
                topDriver
                  ? `${topDriver.name} (${fmtUsd(topDriver.usd)})`
                  : "No billable compute in window"
              }
              accent={EMERALD}
              icon={<Sparkles className="size-4" />}
            />
          </>
        )}
      </div>

      {/* Dashboard Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel
          title="Cost Share by Compute Type"
          subtitle={`List-price USD distribution · last ${days} days`}
          icon={<PieChartIcon className="size-4" />}
          persona
        >
          {isLoading ? (
            <Skeleton className="h-64 w-full rounded-xl" />
          ) : byComputeType.length === 0 ? (
            <p className="py-12 text-center text-xs text-muted-foreground">
              No compute billing records found in the selected window.
            </p>
          ) : (
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-[1fr_210px]">
              <DonutChartView
                data={byComputeType}
                nameKey="compute_type"
                valueKey="cost_usd"
                height={230}
                showLegend={false}
              />
              <div className="space-y-2">
                {byComputeType.slice(0, 7).map((item, idx) => {
                  const pct = totalUsd > 0 ? (item.cost_usd / totalUsd) * 100 : 0;
                  return (
                    <div key={item.compute_type} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span
                            className="size-2 shrink-0 rounded-full"
                            style={{ background: CHART_COLORS[idx % CHART_COLORS.length] }}
                          />
                          <span className="truncate text-foreground/90">{item.compute_type}</span>
                        </span>
                        <span className="tnum shrink-0 font-medium text-foreground">
                          {fmtUsd(item.cost_usd)}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted/50">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(pct, 2)}%`,
                            background: CHART_COLORS[idx % CHART_COLORS.length],
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Panel>

        <Panel
          title="Daily Cost by Compute Type"
          subtitle="Stacked estimated USD spend per billing day"
          icon={<BarChart3 className="size-4" />}
        >
          {isLoading ? (
            <Skeleton className="h-64 w-full rounded-xl" />
          ) : trendSeries.length === 0 ? (
            <p className="py-12 text-center text-xs text-muted-foreground">
              No daily cost trend data in the selected window.
            </p>
          ) : (
            <BarChartView
              data={trendSeries}
              x="date"
              stacked
              height={240}
              bars={trendKeys.map((k, i) => ({
                key: k,
                name: k,
                color: CHART_COLORS[i % CHART_COLORS.length],
              }))}
            />
          )}
        </Panel>
      </div>

      {/* SKU & Compute Breakdown Table */}
      <Panel
        title="Compute Type & SKU Breakdown"
        subtitle="Detailed usage and estimated list-price cost from system.billing.usage"
        icon={<Table2 className="size-4" />}
      >
        {isLoading ? (
          <Skeleton className="h-48 w-full rounded-xl" />
        ) : skuRows.length === 0 ? (
          <p className="py-8 text-center text-xs text-muted-foreground">
            No SKU rows in the selected window.
          </p>
        ) : (
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-card/95 text-[10.5px] uppercase tracking-wider text-muted-foreground backdrop-blur">
                <tr className="border-b border-border/60">
                  <th className="py-2 pr-3 font-medium">Compute Type</th>
                  <th className="py-2 pr-3 font-medium">Product</th>
                  <th className="py-2 pr-3 font-medium">SKU</th>
                  <th className="py-2 pr-3 text-right font-medium">Days</th>
                  <th className="py-2 pr-3 text-right font-medium">DBUs / Units</th>
                  <th className="py-2 pr-3 text-right font-medium">Est. Cost</th>
                  <th className="py-2 text-right font-medium">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {skuRows.map((r, i) => (
                  <tr key={`${r.compute_type}-${r.sku_name}-${i}`} className="hover:bg-accent/20">
                    <td className="py-2 pr-3 font-medium text-foreground">{r.compute_type}</td>
                    <td className="py-2 pr-3">
                      <code className="rounded bg-background/60 px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground">
                        {r.product}
                      </code>
                    </td>
                    <td className="max-w-xs truncate py-2 pr-3 font-mono text-[10.5px] text-muted-foreground">
                      {r.sku_name}
                    </td>
                    <td className="tnum py-2 pr-3 text-right text-muted-foreground">
                      {r.active_days}
                    </td>
                    <td className="tnum py-2 pr-3 text-right text-foreground/90">
                      {fmtDbu(r.dbus)}
                    </td>
                    <td className="tnum py-2 pr-3 text-right font-semibold text-foreground">
                      {fmtUsd(r.cost_usd)}
                    </td>
                    <td className="tnum py-2 text-right text-muted-foreground">
                      {r.share_pct.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* Part 2: Cost Control Options Across the Architecture */}
      <div className="flex flex-wrap items-end justify-between gap-3 pt-2">
        <SectionHeading
          kicker="Architectural levers"
          title="Cost control options across every platform layer"
          icon={<SlidersHorizontal className="size-4" />}
          accent={EMERALD}
        />

        <div className="inline-flex rounded-xl border border-border/60 bg-background/50 p-0.5">
          {(
            [
              { id: "all", label: `All (${totalControlCount})` },
              { id: "active", label: `Active in FHLB (${activeControlCount})` },
              { id: "option", label: `Available levers (${totalControlCount - activeControlCount})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setControlFilter(f.id)}
              className={cn(
                "rounded-lg px-2.5 py-1 text-xs font-medium transition",
                controlFilter === f.id
                  ? "persona-bg-soft persona-text"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {CONTROL_PILLARS.map((pillar, i) => (
          <ControlPillarCard
            key={pillar.id}
            pillar={pillar}
            filter={controlFilter}
            index={i}
          />
        ))}
      </div>

      {/* Part 3: Platform-Wide FinOps Guardrails */}
      <SectionHeading
        kicker="Workspace & account FinOps"
        title="Cross-cutting budget policies, alerts, and chargeback"
        icon={<ShieldCheck className="size-4" />}
        accent={BLUE}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {PLATFORM_GUARDRAILS.map((g, i) => (
          <div
            key={g.title}
            className="animate-fade-up glass-persona flex flex-col gap-2 rounded-2xl p-4"
            style={{
              ["--persona" as string]: `oklch(${g.accent})`,
              animationDelay: `${120 + i * 60}ms`,
            }}
          >
            <div className="flex items-center gap-2.5">
              <span className="persona-bg-soft persona-text grid size-8 shrink-0 place-items-center rounded-lg">
                {g.icon}
              </span>
              <div className="text-xs font-semibold text-foreground">{g.title}</div>
            </div>
            <p className="text-[11.5px] leading-relaxed text-muted-foreground">{g.detail}</p>
          </div>
        ))}
      </div>

      {/* Bottom Governance Ribbon */}
      <div
        className="animate-fade-up glass mt-2 flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center"
        style={{ animationDelay: "260ms" }}
      >
        <div className="flex shrink-0 items-center gap-2 text-sm font-semibold">
          <CheckCircle2 className="size-4 text-emerald-400" /> Governed FinOps
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Serverless auto-stop, Lakebase copy-on-write PR branching, daily AI/ML result caching,
          and automated <code className="text-foreground/90">pr-cleanup.yml</code> teardown keep
          idle spend near zero. Every DBU flows into{" "}
          <code className="text-foreground/90">system.billing.usage</code> for real-time
          attribution by compute type, environment, and SKU.
        </p>
      </div>
    </div>
  );
}
