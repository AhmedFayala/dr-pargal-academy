# Internal release topology (2026-12-20)

```mermaid
flowchart LR
  Phone["Owner phone<br/>arm64-v8a APK"] -->|HTTPS| EdgeAPI["staging-api.ahmedsaleh.pro<br/>(proxied CNAME, no Access)"]
  EdgeAPI --> Tunnel["cloudflared tunnel<br/>drpargal-stg-ingress"]
  Tunnel --> Caddy["Caddy 127.0.0.1:18080"]
  Caddy -->|"/v1/* and /health/* only"| API["drpargal-stg api"]
  Caddy -. "404 for /v1/admin*, everything else" .-> Deny["refused"]
  Browser["Owner browser"] -->|HTTPS| EdgeDash["dashboard.ahmedsaleh.pro<br/>Cloudflare Access gate"]
  EdgeDash --> Tunnel
  Browser -->|HTTPS| EdgeStg["staging.ahmedsaleh.pro<br/>Cloudflare Access gate"]
  EdgeStg --> Tunnel
  Caddy -->|"/v1/admin/* still needs Access JWT"| Gate["API admin gate"]
  API --> PG[(staging postgres)]
  Phone -. "update gate" .-> API
  Phone -. "download via" .-> Site["pargal.ahmedsaleh.pro/downloads/<file>"]
  Serve["/srv/drpargal/releases/<file>"] -.->|identical SHA-256| Ghost["GitHub prerelease asset"]
  Serve -.->|identical SHA-256| Site
```

The app hostname is a distinct Cloudflare hostname with no Access application; the origin route
is allowlisted to the student/public API and health probes, refuses `/v1/admin/*` at Caddy, and
the API's in-process Access-JWT gate remains a second refusal for admin routes. The staging and
dashboard Access applications are unchanged.
