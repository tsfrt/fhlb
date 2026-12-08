"""Tier-aware Lakebase migration runner (idempotent).

Creates the application database if missing and applies, in order:
  prisma/migrations/init.sql, then 00[2-9]_*.sql

Works against either Lakebase tier:
  * Autoscaling (preferred): set FHLB_LAKEBASE_ENDPOINT to a full endpoint path,
    e.g. projects/fhlb/branches/production/endpoints/primary
  * Provisioned (legacy):    set FHLB_LAKEBASE_INSTANCE (e.g. fhlb-lakebase)

Common env:
  FHLB_PROFILE         Databricks CLI profile (default: DATABRICKS_CONFIG_PROFILE)
  FHLB_LAKEBASE_DB     target database name (default: fhlb_app)
  FHLB_DB_USER         Postgres role to connect as (default: current user email)

Migrations are tracked in a _fhlb_migrations table (like `prisma migrate
deploy`): each file runs at most once, and a branch forked from production
inherits the table so only PR-added migrations are applied. Run once with
--baseline against an already-provisioned database to record existing files
as applied without executing them.

Usage:
  uv run python db/migrate.py
  uv run python db/migrate.py --baseline
"""
from __future__ import annotations

import json
import os
import pathlib
import socket
import subprocess
import sys
import time

import psycopg

HERE = pathlib.Path(__file__).parent
MIGRATIONS = HERE / "prisma" / "migrations"
DBX = os.environ.get("DATABRICKS_CLI", "/opt/homebrew/bin/databricks")
PROFILE = os.environ.get("FHLB_PROFILE") or os.environ.get("DATABRICKS_CONFIG_PROFILE")
APP_DB = os.environ.get("FHLB_LAKEBASE_DB", "fhlb_app")
ENDPOINT = os.environ.get("FHLB_LAKEBASE_ENDPOINT")  # autoscaling
INSTANCE = os.environ.get("FHLB_LAKEBASE_INSTANCE")  # provisioned

_ENV = {**os.environ, "DATABRICKS_CLI_DO_NOT_EXECUTE_NEWER_VERSION": "1"}


def _dbx(*args: str) -> dict:
    cmd = [DBX, *args]
    if PROFILE:
        cmd += ["-p", PROFILE]
    cmd += ["-o", "json"]
    out = subprocess.run(cmd, capture_output=True, text=True, env=_ENV)
    if out.returncode != 0:
        raise RuntimeError(f"CLI failed: {' '.join(args)}\n{out.stderr or out.stdout}")
    return json.loads(out.stdout or "{}")


def _current_user() -> str:
    return _dbx("current-user", "me")["userName"]


def _resolve_autoscale() -> tuple[str, str, str]:
    """Return (host, token, admin_db) for an autoscaling endpoint."""
    branch = ENDPOINT.rsplit("/endpoints/", 1)[0]
    eps = _dbx("postgres", "list-endpoints", branch)
    eps = eps if isinstance(eps, list) else eps.get("endpoints", [])
    host = eps[0]["status"]["hosts"]["host"]
    cred = _dbx("postgres", "generate-database-credential", ENDPOINT)
    return host, cred["token"], "databricks_postgres"


def _resolve_provisioned() -> tuple[str, str, str]:
    """Return (host, token, admin_db) for a provisioned instance."""
    import uuid
    from databricks.sdk import WorkspaceClient

    w = WorkspaceClient(profile=PROFILE) if PROFILE else WorkspaceClient()
    inst = w.database.get_database_instance(name=INSTANCE)
    cred = w.database.generate_database_credential(
        request_id=str(uuid.uuid4()), instance_names=[INSTANCE]
    )
    return inst.read_write_dns, cred.token, "databricks_postgres"


def _connect(host: str, token: str, dbname: str, user: str):
    hostaddr = None
    for _ in range(5):
        try:
            hostaddr = socket.gethostbyname(host)
            break
        except socket.gaierror:
            time.sleep(2)
    addr = f"hostaddr={hostaddr} " if hostaddr else ""
    conn_str = (
        f"host={host} {addr}dbname={dbname} user={user} "
        f"password={token} sslmode=require"
    )
    return psycopg.connect(conn_str, autocommit=True)


def main() -> None:
    if not ENDPOINT and not INSTANCE:
        sys.exit("Set FHLB_LAKEBASE_ENDPOINT (autoscaling) or FHLB_LAKEBASE_INSTANCE (provisioned).")

    baseline = "--baseline" in sys.argv

    user = os.environ.get("FHLB_DB_USER") or _current_user()
    if ENDPOINT:
        host, token, admin_db = _resolve_autoscale()
        print(f"Autoscaling endpoint {ENDPOINT} @ {host}")
    else:
        host, token, admin_db = _resolve_provisioned()
        print(f"Provisioned instance {INSTANCE} @ {host}")

    # 1. Create the application database if it does not exist.
    with _connect(host, token, admin_db, user) as conn, conn.cursor() as cur:
        cur.execute("SELECT 1 FROM pg_database WHERE datname=%s", (APP_DB,))
        if cur.fetchone():
            print(f"database {APP_DB} already exists")
        else:
            cur.execute(f'CREATE DATABASE "{APP_DB}"')
            print(f"created database {APP_DB}")

    # 2. Apply init.sql then numbered migrations, in order, tracking which have
    #    already run in _fhlb_migrations (mirrors `prisma migrate deploy`). A
    #    Lakebase branch forked from production inherits this table, so only
    #    migrations added in the PR are applied; already-applied ones are skipped.
    #    --baseline records every current file as applied WITHOUT executing it,
    #    used once to onboard a database whose schema already exists.
    files = [MIGRATIONS / "init.sql"] + sorted(
        p for p in MIGRATIONS.glob("0[0-9][0-9]_*.sql")
    )
    with _connect(host, token, APP_DB, user) as conn, conn.cursor() as cur:
        cur.execute(
            "CREATE TABLE IF NOT EXISTS _fhlb_migrations ("
            "name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())"
        )
        cur.execute("SELECT name FROM _fhlb_migrations")
        done = {r[0] for r in cur.fetchall()}
        for f in files:
            if f.name in done:
                print(f"skip   {f.name} (already applied)")
                continue
            if baseline:
                print(f"baseline {f.name} (recorded, not executed)")
            else:
                cur.execute(f.read_text())
                print(f"applied {f.name}")
            cur.execute("INSERT INTO _fhlb_migrations(name) VALUES (%s)", (f.name,))
        cur.execute(
            "SELECT table_name FROM information_schema.tables "
            "WHERE table_schema='public' ORDER BY table_name"
        )
        print("tables:", [r[0] for r in cur.fetchall()])


if __name__ == "__main__":
    main()
