"""Grant a Databricks App service principal the Unity Catalog + Genie access it
needs to run (data read + Genie rooms). Reused for production and PR previews.

Reads the catalog + Genie space ids from app/app.yml so there is a single source
of truth. Postgres/Lakebase role grants are handled separately by
db/grant_app_role.py.

Env:
  FHLB_APP_SP_CLIENT_ID   the app's service principal client id (required)
  FHLB_WAREHOUSE_ID       warehouse to run GRANT statements (default: starter)
  FHLB_PROFILE            optional CLI profile; otherwise DATABRICKS_HOST/TOKEN

Usage:
  uv run python ci/grant_app_access.py
"""
from __future__ import annotations

import json
import os
import pathlib
import re
import subprocess
import sys

from databricks.sdk import WorkspaceClient

ROOT = pathlib.Path(__file__).resolve().parent.parent
APP_YML = ROOT / "app" / "app.yml"
DBX = os.environ.get("DATABRICKS_CLI", "/opt/homebrew/bin/databricks")
PROFILE = os.environ.get("FHLB_PROFILE")
SP = os.environ.get("FHLB_APP_SP_CLIENT_ID")
WAREHOUSE = os.environ.get("FHLB_WAREHOUSE_ID", "67dcea64290ee158")
_ENV = {**os.environ, "DATABRICKS_CLI_DO_NOT_EXECUTE_NEWER_VERSION": "1"}


def _parse_app_yml() -> tuple[str, dict[str, str]]:
    """Return (catalog, {persona: space_id}) from app.yml env entries."""
    text = APP_YML.read_text()
    catalog = "fhlb"
    m = re.search(r"FHLB_COMMAND_CENTER_CATALOG\s*\n\s*value:\s*\"?([^\"\n]+)", text)
    if m:
        catalog = m.group(1).strip()
    spaces = {}
    for persona in ("cro", "cfo", "cbo", "mission", "cio"):
        key = f"FHLB_COMMAND_CENTER_GENIE_{persona.upper()}"
        mm = re.search(rf"{key}\s*\n\s*value:\s*\"?([0-9a-f]+)", text)
        if mm:
            spaces[persona] = mm.group(1)
    return catalog, spaces


def _sql(w: WorkspaceClient, stmt: str) -> None:
    r = w.statement_execution.execute_statement(
        warehouse_id=WAREHOUSE, statement=stmt, wait_timeout="30s"
    )
    state = r.status.state.value if r.status else "?"
    err = r.status.error.message[:200] if (r.status and r.status.error) else ""
    print(f"  [{state}] {stmt[:70]}{'...' if len(stmt) > 70 else ''}{'  ' + err if err else ''}")


def _genie_grant(space_id: str) -> None:
    body = {"access_control_list": [{"service_principal_name": SP, "permission_level": "CAN_RUN"}]}
    cmd = [DBX, "api", "patch", f"/api/2.0/permissions/genie/{space_id}", "--json", json.dumps(body)]
    if PROFILE:
        cmd += ["-p", PROFILE]
    out = subprocess.run(cmd, capture_output=True, text=True, env=_ENV)
    print(f"  genie {space_id}: {'OK' if out.returncode == 0 else out.stderr[:160]}")


def main() -> None:
    if not SP:
        sys.exit("FHLB_APP_SP_CLIENT_ID is required")
    catalog, spaces = _parse_app_yml()
    w = WorkspaceClient(profile=PROFILE) if PROFILE else WorkspaceClient()

    print(f"Granting UC access on {catalog} to {SP}")
    _sql(w, f"GRANT USE CATALOG ON CATALOG {catalog} TO `{SP}`")
    _sql(w, f"GRANT USE SCHEMA, SELECT ON SCHEMA {catalog}.des_moines TO `{SP}`")
    _sql(w, f"GRANT USE SCHEMA, SELECT ON SCHEMA {catalog}.governance TO `{SP}`")

    print(f"Granting CAN_RUN on {len(spaces)} Genie spaces to {SP}")
    for persona, sid in spaces.items():
        _genie_grant(sid)


if __name__ == "__main__":
    main()
