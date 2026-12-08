import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  GitBranch,
  GitPullRequest,
  GitMerge,
  Tag,
  Rocket,
  Trash2,
  Package,
  Server,
  Database,
  ShieldCheck,
  Lock,
  Workflow,
  Radio,
  ArrowDown,
  ArrowRight,
  Layers,
  FileCode2,
  AppWindow,
  CheckCircle2,
  Blocks,
} from "lucide-react";

export const Route = createFileRoute("/cicd")({ component: CicdView });

const BLUE = "0.72 0.14 233";
const TEAL = "0.74 0.13 205";
const AMBER = "0.8 0.16 85";
const EMERALD = "0.75 0.15 155";
const CORAL = "0.66 0.22 20";
const PURPLE = "0.68 0.19 300";

const SOURCE_GATES = [
  "Feature branch → PR to main",
  "1+ approved review required",
  "Stale reviews dismissed · no force push",
  "Release tags v* verified on main",
];

const HUB_BADGES = [
  "app/databricks.yml",
  "pipeline/databricks.yml",
  "apx build + wheel",
  "Self-hosted runner · fork-PR guarded",
];

type WorkflowTrack = {
  id: string;
  name: string;
  file: string;
  trigger: string;
  target: string;
  accent: string;
  icon: ReactNode;
  steps: { label: string; detail: string }[];
  outcome: string;
};

const WORKFLOWS: WorkflowTrack[] = [
  {
    id: "preview",
    name: "PR Preview",
    file: "pr-preview.yml",
    trigger: "pull_request [opened, sync]",
    target: "-t preview --var pr=<N>",
    accent: TEAL,
    icon: <GitPullRequest className="size-5" />,
    steps: [
      { label: "Build & validate DABs", detail: "apx build · validate pipeline + app bundles" },
      { label: "Fork Lakebase branch", detail: "pr-<N> copy-on-write from production" },
      { label: "Run PR migrations", detail: "db/migrate.py applies only new Prisma SQL" },
      { label: "Deploy isolated app", detail: "fhlb-cc-pr-<N> wired to pr-<N> endpoint" },
      { label: "Grant SP & comment URL", detail: "UC + Genie + Postgres roles · PR link posted" },
    ],
    outcome: "Isolated preview per PR",
  },
  {
    id: "cleanup",
    name: "PR Cleanup",
    file: "pr-cleanup.yml",
    trigger: "pull_request [closed]",
    target: "bundle destroy -t preview",
    accent: CORAL,
    icon: <Trash2 className="size-5" />,
    steps: [
      { label: "Triggered on merge / close", detail: "Runs automatically when PR lifecycle ends" },
      { label: "Destroy preview app", detail: "bundle destroy tears down fhlb-cc-pr-<N>" },
      { label: "Remove Lakebase branch", detail: "Unprotect + delete projects/fhlb/branches/pr-<N>" },
      { label: "Clean bundle state", detail: "Ephemeral workspace bundle root removed" },
      { label: "Confirm on PR", detail: "Posts teardown confirmation comment" },
    ],
    outcome: "Zero orphaned resources",
  },
  {
    id: "release",
    name: "Production Release",
    file: "release.yml",
    trigger: "push tag v* (on main)",
    target: "-t s6slm9 (production)",
    accent: EMERALD,
    icon: <Rocket className="size-5" />,
    steps: [
      { label: "Verify tag on main", detail: "git merge-base --is-ancestor enforces lineage" },
      { label: "Migrate production DB", detail: "db/migrate.py updates Lakebase production" },
      { label: "Build release artifact", detail: "apx build produces React SPA + Python wheel" },
      { label: "Deploy & start prod app", detail: "bundle deploy + run → fhlb-command-center" },
      { label: "Publish GitHub Release", detail: "gh release create with generated notes" },
    ],
    outcome: "Versioned production deploy",
  },
];

type BundleComponent = {
  id: string;
  name: string;
  path: string;
  role: string;
  accent: string;
  icon: ReactNode;
  points: string[];
  chips: string[];
  footer: string;
};

const BUNDLE_COMPONENTS: BundleComponent[] = [
  {
    id: "app-bundle",
    name: "App Bundle",
    path: "app/databricks.yml",
    role: "Databricks App",
    accent: BLUE,
    icon: <AppWindow className="size-5" />,
    points: [
      "Builds React SPA + FastAPI wheel via apx build and syncs .build/",
      "Declares fhlb-command-center-app with least-privilege SP bindings",
      "Injects Warehouse, AI Gateway, and Model Serving via valueFrom",
      "Targets dev, labstat, s6slm9 (prod), and preview (--var pr=<N>)",
    ],
    chips: ["sql-warehouse · CAN_USE", "fhlb-governed-llm · CAN_QUERY", "fhlb-member-credit-risk · CAN_QUERY"],
    footer: "Fast app deploys on every PR & tag",
  },
  {
    id: "pipeline-bundle",
    name: "Pipeline Bundle",
    path: "pipeline/databricks.yml",
    role: "Lakeflow SDP",
    accent: PURPLE,
    icon: <Workflow className="size-5" />,
    points: [
      "Manages fhlb_data_pipeline as a serverless Lakeflow declarative pipeline",
      "Globs 11 Python modules in src/transformations/** → 38 materialized views",
      "Parameterizes Unity Catalog target: fhlb.des_moines vs. labstat.des_moines",
      "Validated on every PR (bundle validate) without triggering full rebuilds",
    ],
    chips: ["serverless: true", "channel: CURRENT", "38 materialized views"],
    footer: "Decoupled lakehouse builds",
  },
  {
    id: "companion-stack",
    name: "Companion Resources",
    path: "ci/ · db/ · ml/",
    role: "Wired by CI",
    accent: AMBER,
    icon: <Blocks className="size-5" />,
    points: [
      "Lakebase Autoscaling branched via CLI + migrated by db/migrate.py",
      "ci/grant_app_access.py grants preview SP Unity Catalog + 5 Genie spaces",
      "db/grant_app_role.py provisions the preview SP Postgres role on pr-<N>",
      "ML endpoint, AI Gateway, Genie spaces, and cost dashboard provisioned per workspace",
    ],
    chips: ["Lakebase pr-<N>", "UC + Genie grants", "Prisma SQL migrations"],
    footer: "Automated end-to-end wiring",
  },
];

type BundleTarget = {
  id: string;
  name: string;
  target: string;
  accent: string;
  icon: ReactNode;
  rows: { k: string; v: string }[];
  tag: string;
};

const BUNDLE_TARGETS: BundleTarget[] = [
  {
    id: "preview-target",
    name: "Preview Target",
    target: "-t preview --var pr=<N>",
    accent: TEAL,
    icon: <GitPullRequest className="size-5" />,
    rows: [
      { k: "App name", v: "fhlb-cc-pr-${var.pr}" },
      { k: "Bundle root", v: "/.bundle/fhlb-cc-preview/pr-${var.pr}" },
      { k: "Lakebase branch", v: "projects/fhlb/branches/pr-<N>" },
      { k: "App state", v: "Copy-on-write clone of production" },
      { k: "Lifecycle", v: "Created on PR open · destroyed on close" },
    ],
    tag: "ephemeral & isolated",
  },
  {
    id: "prod-target",
    name: "Production Target",
    target: "-t s6slm9",
    accent: EMERALD,
    icon: <AppWindow className="size-5" />,
    rows: [
      { k: "App name", v: "fhlb-command-center" },
      { k: "Trigger", v: "Signed-off merge to main + v* tag" },
      { k: "Lakebase branch", v: "projects/fhlb/branches/production" },
      { k: "Migrations", v: "Prisma SQL via db/migrate.py" },
      { k: "Bound resources", v: "SQL Warehouse · AI Gateway · Model Serving" },
    ],
    tag: "protected & versioned",
  },
];

function FlowConnector({
  accent = BLUE,
  height = "h-12",
  packets = 2,
}: {
  accent?: string;
  height?: string;
  packets?: number;
}) {
  return (
    <div
      className={`arch-line mx-auto ${height}`}
      style={{ ["--persona" as string]: `oklch(${accent})` }}
    >
      {Array.from({ length: packets }).map((_, i) => (
        <span
          key={i}
          className="arch-packet"
          style={{ animationDelay: `${i * 1.2}s` }}
        />
      ))}
    </div>
  );
}

function HorizontalConnector({
  accent = AMBER,
  packets = 2,
}: {
  accent?: string;
  packets?: number;
}) {
  return (
    <div
      className="arch-line-h w-full"
      style={{ ["--persona" as string]: `oklch(${accent})` }}
    >
      {Array.from({ length: packets }).map((_, i) => (
        <span
          key={i}
          className="arch-packet-h"
          style={{ animationDelay: `${i * 1.2}s` }}
        />
      ))}
    </div>
  );
}

function ApiLabel({ children, accent }: { children: ReactNode; accent: string }) {
  return (
    <div
      className="mx-auto w-fit rounded-full border border-border/60 bg-background/50 px-2.5 py-1 text-[10.5px] font-medium text-muted-foreground"
      style={{ ["--persona" as string]: `oklch(${accent})` }}
    >
      {children}
    </div>
  );
}

function Stat({ icon, value, label }: { icon: ReactNode; value: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="persona-text">{icon}</span>
      <div className="text-left leading-tight">
        <div className="text-sm font-semibold text-foreground">{value}</div>
        <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
      </div>
    </div>
  );
}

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

function WorkflowCard({ w, index }: { w: WorkflowTrack; index: number }) {
  return (
    <div
      className="animate-fade-up glass-persona flex flex-col gap-3 rounded-2xl p-4"
      style={{
        ["--persona" as string]: `oklch(${w.accent})`,
        animationDelay: `${260 + index * 90}ms`,
      }}
    >
      <div className="flex items-center gap-3">
        <div className="persona-bg-soft persona-text arch-float grid size-11 shrink-0 place-items-center rounded-xl">
          {w.icon}
        </div>
        <div className="min-w-0">
          <div className="text-sm font-semibold">{w.name}</div>
          <code className="block truncate font-mono text-[11px] text-muted-foreground">
            {w.file}
          </code>
        </div>
      </div>

      <div className="rounded-lg border border-border/50 bg-background/40 px-2.5 py-1.5 font-mono text-[10.5px] text-muted-foreground">
        <span className="persona-text font-semibold">DABs:</span> {w.target}
      </div>

      <ol className="space-y-2">
        {w.steps.map((s, i) => (
          <li key={s.label} className="flex items-start gap-2.5 text-xs">
            <span className="persona-bg-soft persona-text mt-0.5 grid size-4 shrink-0 place-items-center rounded-full text-[10px] font-semibold">
              {i + 1}
            </span>
            <div className="min-w-0 leading-snug">
              <div className="font-medium text-foreground/90">{s.label}</div>
              <div className="text-[11px] text-muted-foreground">{s.detail}</div>
            </div>
          </li>
        ))}
      </ol>

      <div className="persona-text mt-auto pt-1 text-xs font-semibold">{w.outcome}</div>
    </div>
  );
}

function CicdView() {
  return (
    <div
      className="mx-auto max-w-5xl space-y-4"
      style={{ ["--persona" as string]: `oklch(${BLUE})` }}
    >
      {/* Intro */}
      <div className="animate-fade-up text-center">
        <div className="persona-text mb-1 flex items-center justify-center gap-1.5 text-xs font-semibold uppercase tracking-widest">
          <Radio className="size-3.5" /> Automated · isolated · reproducible
        </div>
        <h2 className="gradient-text text-2xl font-semibold tracking-tight">
          How changes ship safely to Databricks
        </h2>
        <p className="mx-auto mt-1 max-w-2xl text-sm text-muted-foreground">
          <span className="text-foreground/90">GitHub Actions</span>,{" "}
          <span className="text-foreground/90">Databricks Asset Bundles</span>, and{" "}
          <span className="text-foreground/90">Lakebase branching</span> give every pull request
          its own preview app and copy-on-write Postgres branch — while gating production behind
          approved reviews and version tags.
        </p>
      </div>

      {/* Stat strip */}
      <div
        className="animate-fade-up glass mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-x-6 gap-y-2 rounded-2xl px-4 py-3 text-center"
        style={{ animationDelay: "60ms" }}
      >
        <Stat icon={<Workflow className="size-4" />} value="3" label="GitHub workflows" />
        <Stat icon={<Package className="size-4" />} value="2" label="DABs targets" />
        <Stat icon={<Server className="size-4" />} value="Copy-on-write" label="Lakebase branches" />
        <Stat icon={<ShieldCheck className="size-4" />} value="1+ PR" label="approval gate on main" />
      </div>

      {/* Primary CI/CD Flow Diagram (matches Architecture tab layout) */}
      <div className="space-y-2 pt-1">
        {/* Source & GitHub Governance node */}
        <div
          className="animate-fade-up glass mx-auto flex max-w-2xl flex-col items-center gap-2 rounded-2xl p-4"
          style={{ animationDelay: "100ms" }}
        >
          <div className="flex items-center gap-2 text-sm font-medium">
            <GitMerge className="persona-text size-4" /> GitHub Repository · Protected{" "}
            <code className="font-mono text-xs text-foreground">main</code>
          </div>
          <div className="flex flex-wrap justify-center gap-1.5">
            {SOURCE_GATES.map((g) => (
              <span
                key={g}
                className="rounded-full border border-border/60 bg-background/50 px-2.5 py-1 text-[11px] text-foreground/80"
              >
                {g}
              </span>
            ))}
          </div>
        </div>

        <FlowConnector height="h-10" />
        <ApiLabel accent={BLUE}>
          <span className="inline-flex items-center gap-1">
            <Lock className="size-3" /> GitHub Actions · DATABRICKS_HOST + TOKEN secrets
          </span>
        </ApiLabel>
        <FlowConnector height="h-10" />

        {/* Central Hub: GitHub Actions + DABs */}
        <div
          className="animate-fade-up glass-persona arch-glow mx-auto flex max-w-2xl flex-col items-center gap-3 rounded-2xl p-5 text-center"
          style={{ animationDelay: "180ms" }}
        >
          <div className="persona-bg-soft persona-text grid size-14 place-items-center rounded-2xl">
            <Package className="size-7" />
          </div>
          <div>
            <div className="text-lg font-semibold">
              GitHub Actions + Databricks Asset Bundles
            </div>
            <div className="text-xs text-muted-foreground">
              Declarative build, validation, migration, and deployment to the Databricks workspace
            </div>
          </div>
          <div className="flex flex-wrap justify-center gap-1.5">
            {HUB_BADGES.map((b) => (
              <span
                key={b}
                className="persona-bg-soft persona-text rounded-full px-2.5 py-1 text-[11px] font-medium"
              >
                {b}
              </span>
            ))}
          </div>
        </div>

        {/* Desktop 3-way fan-out */}
        <div className="hidden md:grid md:grid-cols-3 md:gap-4">
          {WORKFLOWS.map((w) => (
            <div key={w.id} className="space-y-1.5">
              <FlowConnector accent={w.accent} height="h-10" packets={2} />
              <ApiLabel accent={w.accent}>{w.trigger}</ApiLabel>
              <FlowConnector accent={w.accent} height="h-6" packets={1} />
            </div>
          ))}
        </div>

        {/* Mobile connector */}
        <div className="md:hidden">
          <FlowConnector height="h-10" />
          <div className="flex items-center justify-center gap-1 text-[11px] text-muted-foreground">
            <ArrowDown className="size-3.5" /> preview · cleanup · production release
          </div>
        </div>

        {/* Three CI/CD workflow tracks */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {WORKFLOWS.map((w, i) => (
            <WorkflowCard key={w.id} w={w} index={i} />
          ))}
        </div>
      </div>

      {/* Section B — Lakebase Branching & Prisma Migrations */}
      <SectionHeading
        kicker="Database branching"
        title="Lakebase Autoscaling: copy-on-write state per PR"
        icon={<Server className="size-4" />}
        accent={AMBER}
      />

      <div
        className="animate-fade-up glass-persona rounded-2xl p-4 sm:p-5"
        style={{ ["--persona" as string]: `oklch(${AMBER})`, animationDelay: "120ms" }}
      >
        <div className="grid grid-cols-1 items-center gap-4 lg:grid-cols-[1fr_140px_1fr]">
          {/* Production Branch */}
          <div
            className="rounded-xl border border-border/60 bg-background/50 p-4"
            style={{ ["--persona" as string]: `oklch(${EMERALD})` }}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="persona-bg-soft persona-text grid size-8 place-items-center rounded-lg">
                  <Database className="size-4" />
                </span>
                <div>
                  <div className="text-sm font-semibold">production branch</div>
                  <code className="font-mono text-[10.5px] text-muted-foreground">
                    projects/fhlb/branches/production
                  </code>
                </div>
              </div>
              <span className="persona-bg-soft persona-text rounded-full px-2 py-0.5 text-[10px] font-semibold">
                protected
              </span>
            </div>
            <ul className="space-y-1.5 text-xs text-foreground/85">
              <li className="flex items-start gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--persona)]" />
                <span>
                  Live app state (<code className="font-mono text-[11px]">fhlb_app</code>):
                  watchlists, exam packs, caches, audit logs
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--persona)]" />
                <span>
                  Tracks applied SQL in{" "}
                  <code className="font-mono text-[11px]">_fhlb_migrations</code>
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--persona)]" />
                <span>
                  Migrated only by <code className="font-mono text-[11px]">release.yml</code> on{" "}
                  <code className="font-mono text-[11px]">v*</code> tags
                </span>
              </li>
            </ul>
          </div>

          {/* Fork connector */}
          <div className="flex flex-col items-center gap-2 py-1">
            <div className="hidden w-full lg:block">
              <HorizontalConnector accent={AMBER} packets={2} />
            </div>
            <div className="lg:hidden">
              <FlowConnector accent={AMBER} height="h-8" packets={1} />
            </div>
            <span className="persona-bg-soft persona-text inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold">
              <GitBranch className="size-3" /> create-branch
            </span>
            <span className="text-center text-[10.5px] leading-tight text-muted-foreground">
              Copy-on-write fork · instant schema + data · own R/W endpoint
            </span>
          </div>

          {/* Ephemeral PR Branches */}
          <div
            className="rounded-xl border border-border/60 bg-background/50 p-4"
            style={{ ["--persona" as string]: `oklch(${TEAL})` }}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="persona-bg-soft persona-text grid size-8 place-items-center rounded-lg">
                  <GitBranch className="size-4" />
                </span>
                <div>
                  <div className="text-sm font-semibold">pr-&lt;N&gt; feature branches</div>
                  <code className="font-mono text-[10.5px] text-muted-foreground">
                    projects/fhlb/branches/pr-&lt;N&gt;
                  </code>
                </div>
              </div>
              <span className="persona-bg-soft persona-text rounded-full px-2 py-0.5 text-[10px] font-semibold">
                ephemeral
              </span>
            </div>
            <ul className="space-y-1.5 text-xs text-foreground/85">
              <li className="flex items-start gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--persona)]" />
                <span>
                  Inherits <code className="font-mono text-[11px]">_fhlb_migrations</code> so only
                  PR-added migrations run
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--persona)]" />
                <span>
                  Preview <code className="font-mono text-[11px]">app.yml</code> patched to branch
                  endpoint automatically
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--persona)]" />
                <span>Safe to test schema &amp; write changes without touching production</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Prisma migration strip */}
        <div
          className="mt-4 flex flex-col gap-2 rounded-xl border border-border/50 bg-background/40 p-3 sm:flex-row sm:items-center sm:justify-between"
          style={{ ["--persona" as string]: `oklch(${PURPLE})` }}
        >
          <div className="flex items-center gap-2.5 text-xs">
            <span className="persona-bg-soft persona-text grid size-7 shrink-0 place-items-center rounded-lg">
              <FileCode2 className="size-4" />
            </span>
            <div className="leading-snug text-muted-foreground">
              <span className="font-semibold text-foreground">Prisma schema → idempotent SQL:</span>{" "}
              <code className="font-mono text-[11px] text-foreground/90">db/prisma/schema.prisma</code>{" "}
              generates numbered migrations;{" "}
              <code className="font-mono text-[11px] text-foreground/90">db/migrate.py</code>{" "}
              authenticates with short-lived Lakebase OAuth tokens and applies unrecorded files once.
            </div>
          </div>
          <span className="persona-bg-soft persona-text inline-flex w-fit shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-medium">
            <CheckCircle2 className="size-3" /> OAuth · idempotent
          </span>
        </div>
      </div>

      {/* Section C — DABs Component Breakdown & Target Isolation */}
      <SectionHeading
        kicker="Declarative infrastructure"
        title="Databricks Asset Bundles: decoupled app & pipeline delivery"
        icon={<Layers className="size-4" />}
        accent={BLUE}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {BUNDLE_COMPONENTS.map((c, i) => (
          <div
            key={c.id}
            className="animate-fade-up glass-persona flex flex-col gap-3 rounded-2xl p-4"
            style={{
              ["--persona" as string]: `oklch(${c.accent})`,
              animationDelay: `${100 + i * 80}ms`,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="persona-bg-soft persona-text grid size-10 shrink-0 place-items-center rounded-xl">
                  {c.icon}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold">{c.name}</div>
                  <code className="block truncate font-mono text-[10.5px] text-muted-foreground">
                    {c.path}
                  </code>
                </div>
              </div>
              <span className="persona-bg-soft persona-text shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold">
                {c.role}
              </span>
            </div>

            <ul className="space-y-1.5 text-xs text-foreground/85">
              {c.points.map((pt) => (
                <li key={pt} className="flex items-start gap-2">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--persona)]" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {c.chips.map((chip) => (
                <span
                  key={chip}
                  className="rounded-md border border-border/60 bg-background/50 px-2 py-0.5 font-mono text-[10px] text-muted-foreground"
                >
                  {chip}
                </span>
              ))}
            </div>

            <div className="persona-text mt-auto pt-1 text-xs font-semibold">{c.footer}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {BUNDLE_TARGETS.map((t, i) => (
          <div
            key={t.id}
            className="animate-fade-up glass-persona flex flex-col gap-3 rounded-2xl p-4"
            style={{
              ["--persona" as string]: `oklch(${t.accent})`,
              animationDelay: `${140 + i * 80}ms`,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="persona-bg-soft persona-text grid size-10 shrink-0 place-items-center rounded-xl">
                  {t.icon}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold">{t.name}</div>
                  <code className="font-mono text-[11px] text-muted-foreground">{t.target}</code>
                </div>
              </div>
              <span className="persona-bg-soft persona-text shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-medium">
                {t.tag}
              </span>
            </div>

            <div className="space-y-1.5">
              {t.rows.map((r) => (
                <div
                  key={r.k}
                  className="flex items-baseline justify-between gap-3 rounded-lg border border-border/50 bg-background/40 px-3 py-1.5 text-xs"
                >
                  <span className="shrink-0 text-[11px] text-muted-foreground">{r.k}</span>
                  <code className="truncate font-mono text-[11px] text-foreground/90">{r.v}</code>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Governance ribbon */}
      <div
        className="animate-fade-up glass mt-2 flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center"
        style={{ animationDelay: "260ms" }}
      >
        <div className="flex shrink-0 items-center gap-2 text-sm font-semibold">
          <ShieldCheck className="size-4 text-emerald-400" /> Protected by design
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          <code className="text-foreground/90">main</code> requires an approved pull request before
          merge, workflows reject pull requests from external forks on the IP-allowlisted runner,
          each preview app gets its own least-privilege service principal, and production releases
          only ship from commits verified on <code className="text-foreground/90">main</code> via{" "}
          <code className="text-foreground/90">v*</code> tags.
        </p>
        <span className="persona-bg-soft persona-text inline-flex shrink-0 items-center gap-1.5 self-start rounded-full px-2.5 py-1 text-[11px] font-medium sm:self-center">
          <Tag className="size-3" /> PR <ArrowRight className="size-3" /> main{" "}
          <ArrowRight className="size-3" /> v*
        </span>
      </div>
    </div>
  );
}
