# Connecting to the Rawatlogi MCP server

<!-- Classification: INTERNAL. Never write the real token into this file. -->

| | Value |
| --- | --- |
| Endpoint | `https://<your-worker-host>/mcp/rawatlogi` |
| Transport | MCP Streamable HTTP, stateless JSON (`POST` only) |
| Auth | `Authorization: Bearer <MCP_TOKEN>` |

The token is the production secret `MCP_TOKEN` set with `wrangler secret put`. It gives **full read and write access**, including approving evidence and posts: share it only with people and tools you trust, keep it out of chats, repos and screenshots, and rotate it if it leaks. The Copy Their Style token does not work here, and this token does not work on Copy Their Style.

## Claude Code

Read the token without echoing it (works in Windows PowerShell 5.1 and PowerShell 7):

```powershell
$env:RAWATLOGI_TOKEN = [Net.NetworkCredential]::new("", (Read-Host -AsSecureString "Token")).Password
```

```powershell
claude mcp add --transport http --scope user rawatlogi https://<your-worker-host>/mcp/rawatlogi --header "Authorization: Bearer $env:RAWATLOGI_TOKEN"
```

Check with `claude mcp list`. Then copy the `rawatlogi-mcp` skill folder into `~/.claude/skills/` (or a project's `.claude/skills/`).

## Claude.ai / Claude Desktop custom connectors

ASSUMPTION (unverified): custom connectors expect OAuth and may not accept a static bearer header. A common workaround is an `mcp-remote` bridge that adds the header. Test before relying on it.

## Other MCP clients

Any client that supports remote HTTP MCP servers with a custom header works: set the URL above and the `Authorization` header. Give the model the contents of `SKILL.md` as its instructions (system prompt or project knowledge).

## Quick check without a client

```powershell
Invoke-RestMethod -Method Post -Uri https://<your-worker-host>/mcp/rawatlogi -Headers @{ Authorization = "Bearer $env:RAWATLOGI_TOKEN"; Accept = "application/json, text/event-stream" } -ContentType application/json -Body '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

A list of tools means it works. `401` means the token is wrong.
