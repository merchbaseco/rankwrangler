---
summary: Which host accepts which credential, how access is granted and revoked, and the rules that keep dashboard access separate.
read_when:
  - changing sign-in, admin access, hosts, or who may call an endpoint
  - a dashboard, API, MCP or extension request is rejected, or keeps working after access was removed
---

# Authentication

Cloudflare Access signs every request. The server verifies the signature and picks the expected audience
from the raw request host. A bearer prefix or forwarded-host header never decides privileges.

| Host | Accepts |
| --- | --- |
| `rankwrangler.merchbase.co` | People, for the dashboard. The MCP paths here take the suite's OAuth audience instead. |
| `rankwrangler-api.merchbase.co` | Customer keys, the CLI, Chrome and Safari sign-in, and MCP. Never dashboard or admin calls. |
| `rankwrangler-internal.merchbase.co` | Access snapshots from the authority service, and BidBeacon's Product lookup. |

Unknown hosts are refused. Health checks, OAuth discovery and Safari's callback are public, and callback
values stay out of the logs.

## Grants

- **A valid sign-in is not a grant.** Access comes from a local record that the authority service sends.
  Signing in never creates one or changes who owns an account.
- **Removed access can last up to five minutes** if another process wrote the change. Changes written by the
  server itself apply at once, and close open dashboard connections.
- **Losing access keeps the data.** Products, usage and connected credentials stay.
- **The WebSocket carries no credentials.** It closes when the sign-in or the grant expires, whichever is
  first.

## Clients

- **Chrome** keeps renewable credentials in storage that content scripts can't read. **Safari** keeps them in
  the Keychain.
- **The CLI and HTTP client** turn a versioned `MERCHBASE_API_KEY` into Cloudflare's client headers.
- **Development** signs in as one shared user and refuses to start against a remote database. The seed
  creates that user's grant; it won't undo a newer revocation.

## BidBeacon

BidBeacon may call only `POST /api/api.public.product.getMany` on the internal host, with its own Cloudflare
credential and `x-merchbase-user-id`. Each call is written to `access_delegation_audit` first, and if that
write fails the call is refused. The client must set `batch: false`, because batched calls are rejected.
