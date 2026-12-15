# Connecting to the Copy Their Style MCP server

<!-- Classification: INTERNAL. Never write the real token into this file. -->

| | Value |
| --- | --- |
| Endpoint | `https://<your-worker-host>/mcp/copytheirstyle` |
| Transport | MCP Streamable HTTP, stateless JSON (`POST` only) |
| Auth | `Authorization: Bearer <COPYTHEIRSTYLE_MCP_TOKEN>` |

The token is the production secret `COPYTHEIRSTYLE_MCP_TOKEN` set with `wrangler secret put`. It gives **full read and write access** to the workspace: share it only with people and tools you trust, keep it out of chats, repos and screenshots, and rotate it if it leaks. The Rawatlogi token does not work here, and this token does not work on Rawatlogi.

## Claude Code

Store the token in an environment variable first, so it never appears in your shell history as text you typed into a prompt:

```powershell
$env:CTS_TOKEN = [Net.NetworkCredential]::new("", (Read-Host -AsSecureString "Token")).Password
```

```powershell
claude mcp add --transport http --scope user copytheirstyle https://<your-worker-host>/mcp/copytheirstyle --header "Authorization: Bearer $env:CTS_TOKEN"
```

Check with `claude mcp list`. Then copy the `copytheirstyle-mcp` skill folder into `~/.claude/skills/` (or a project's `.claude/skills/`).

## Claude.ai / Claude Desktop custom connectors

ASSUMPTION (unverified): custom connectors expect OAuth and may not accept a static bearer header. A common workaround is an `mcp-remote` bridge that adds the header. Test before relying on it.

## Other MCP clients

Any client that supports remote HTTP MCP servers with a custom header works: set the URL above and the `Authorization` header. Give the model the contents of `SKILL.md` as its instructions (system prompt or project knowledge).

## Quick check without a client

```powershell
Invoke-RestMethod -Method Post -Uri https://<your-worker-host>/mcp/copytheirstyle -Headers @{ Authorization = "Bearer $env:CTS_TOKEN"; Accept = "application/json, text/event-stream" } -ContentType application/json -Body '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

A list of tools means it works. `401` means the token is wrong.
