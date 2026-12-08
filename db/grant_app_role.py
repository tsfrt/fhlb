"""Provision + grant the app service principal's Postgres role on a Lakebase branch.

Autoscaling tier: creates a SERVICE_PRINCIPAL-backed Postgres role on the branch
(via the Postgres API) and then grants it least-privilege DML on the app database.
Provisioned tier: the role is auto-created by the app's `database` resource, so
this only runs the SQL grants.

Reused by CI for PR preview branches. Env:
  FHLB_PROFILE               Databricks CLI profile
  FHLB_APP_SP_CLIENT_ID      the app's service principal client id (the pg role)
  FHLB_LAKEBASE_DB           app database (default: fhlb_app)
  FHLB_LAKEBASE_ENDPOINT     autoscaling endpoint path (enables autoscaling mode)
  FHLB_LAKEBASE_INSTANCE     provisioned instance name (fallback)

Usage:
  uv run python db/grant_app_role.py
"""
from __future__ import annotations

import json
import os
import subprocess
import sys

import migrate  # local module: connection + CLI helpers

SP = os.environ["FHLB_APP_SP_CLIENT_ID"]
APP_DB = os.environ.get("FHLB_LAKEBASE_DB", "fhlb_app")


def ensure_role_autoscale() -> None:
    """Create a SERVICE_PRINCIPAL-backed Postgres role on the branch (idempotent)."""
    branch = migrate.ENDPOINT.rsplit("/endpoints/", 1)[0]
    spec = {
        "spec": {
            "identity_type": "SERVICE_PRINCIPAL",
            "postgres_role": SP,
            "auth_method": "LAKEBASE_OAUTH_V1",
        }
    }
    # The Lakebase role *resource* id must start with a letter; the Postgres role
    # name (postgres_role) can be the SP client id. Keep them distinct.
    role_id = os.environ.get("FHLB_PG_ROLE_ID", f"app-{SP.split('-')[0]}")
    cmd = [
        migrate.DBX, "postgres", "create-role", branch,
        "--role-id", role_id, "--replace-existing", "--json", json.dumps(spec),
    ]
    if migrate.PROFILE:
        cmd += ["-p", migrate.PROFILE]
    out = subprocess.run(cmd, capture_output=True, text=True, env=migrate._ENV)
    if out.returncode != 0:
        raise RuntimeError(f"create-role failed:\n{out.stderr or out.stdout}")
    print(f"ensured pg role {SP} on {branch}")


def main() -> None:
    if not migrate.ENDPOINT and not migrate.INSTANCE:
        sys.exit("Set FHLB_LAKEBASE_ENDPOINT (autoscaling) or FHLB_LAKEBASE_INSTANCE.")

    if migrate.ENDPOINT:
        ensure_role_autoscale()
        host, token, _ = migrate._resolve_autoscale()
    else:
        host, token, _ = migrate._resolve_provisioned()

    user = os.environ.get("FHLB_DB_USER") or migrate._current_user()
    role = f'"{SP}"'
    stmts = [
        f"GRANT USAGE ON SCHEMA public TO {role}",
        f"GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO {role}",
        f"GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO {role}",
        f"ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO {role}",
        f"ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO {role}",
    ]
    with migrate._connect(host, token, APP_DB, user) as conn, conn.cursor() as cur:
        cur.execute("SELECT 1 FROM pg_roles WHERE rolname = %s", (SP,))
        print("pg role present:", cur.fetchone() is not None, SP)
        for s in stmts:
            try:
                cur.execute(s)
                print("OK:", s)
            except Exception as e:  # noqa: BLE001
                print("ERR:", s, "->", e)


if __name__ == "__main__":
    main()
