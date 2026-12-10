---
name: Supabase MCP migration versions
description: How to verify migrations applied through the connected Supabase MCP server.
---

When applying a migration through the Supabase MCP server, do not assume the remote migration version equals the timestamp in the local filename. The server may record the supplied migration name with a newly generated version.

**Why:** Applying the ELIXIR Favorites migration recorded the requested migration name with a later server-generated version.

**How to apply:** After every MCP migration, inspect the remote migration history and table/policy state; use the recorded name and version rather than inferring status from the local filename.
