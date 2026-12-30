# Hyperion

Hyperion indexes on-chain activity of Filecoin storage services, combines it
with off-chain storage quality measurements and exposes the result as a
read-only REST API. It is the main data source for
[filecoin-tempo](https://github.com/fidlabs/filecoin-tempo) dashboards.

It covers two services, both paid through
[Filecoin Pay](https://github.com/FilOzone/filecoin-pay):

| Service | Full name | Contracts | Support |
| --- | --- | --- | --- |
| FCSS | Filecoin Cold Storage Service | [porep-market](https://github.com/fidlabs/porep-market): `PoRepMarket`, `SPRegistry` | Deals, providers, clients, payments and SLA |
| FWSS | Filecoin Warm Storage Service | [filecoin-services](https://github.com/FilOzone/filecoin-services): FWSS proxy | Payment transaction counts only |

## Data flow

```mermaid
flowchart LR
    subgraph chain["Filecoin (on-chain)"]
        FCSS["FCSS<br/>PoRepMarket + SPRegistry"]
        FWSS["FWSS<br/>Warm Storage proxy"]
        PAY["FilecoinPayV1"]
        FCSS -->|"deal payment rails"| PAY
        FWSS -->|"operates rails"| PAY
    end

    subgraph measurements["Storage measurements (off-chain)"]
        SP["Storage providers"]
        UF["URL Finder"]
        BMS["BMS"]
        UF -->|"retrievability checks"| SP
        UF -->|"creates bandwidth jobs"| BMS
        BMS -->|"downloads pieces"| SP
        BMS -->|"bandwidth, latency"| UF
    end

    subgraph hyperion["Hyperion"]
        POREPIDX["PoRep indexer"]
        PAYIDX["Filecoin Pay indexer"]
        FWSSIDX["FWSS indexer"]
        SLI["SLI sync job"]
        DB[("PostgreSQL")]
        API["REST API"]
        POREPIDX --> DB
        PAYIDX --> DB
        FWSSIDX -.-> DB
        SLI --> DB
        DB --> API
    end

    TEMPO["filecoin-tempo"]

    FCSS -->|"events, contract reads"| POREPIDX
    PAY -->|"events"| PAYIDX
    FWSS -.->|"events"| FWSSIDX
    UF -->|"SLI history per deal"| SLI
    API --> TEMPO
```

- [URL Finder](https://github.com/fidlabs/provider-sample-url-finder) measures
  retrievability of FCSS deals and uses BMS to measure bandwidth and latency.
  Hyperion never calls BMS directly, it reads BMS results from URL Finder.
- FWSS payments reach Hyperion through Filecoin Pay rails.

## Indexers

Indexers read contract events from the Filecoin network and save them to the
database. They start with the application, then run every hour and continue from
where the previous run ended. By default only finalized blocks are indexed, so
the data can be slightly behind the chain.

| | PoRep indexer | Filecoin Pay indexer | FWSS indexer |
| --- | --- | --- | --- |
| Source | `po-rep/po-rep-indexer.runner.ts` | `filecoin-pay/filecoin-pay-indexer.runner.ts` | `fwss/fwss-indexer.runner.ts` |
| Service | FCSS | Shared by FCSS and FWSS | FWSS |
| Contracts | `PoRepMarket`, `SPRegistry` | `FilecoinPayV1` | FWSS proxy |
| Origin block (mainnet) | 6337724 | 5421337 | 5459617 |
| Tables | `po_rep_*` | `filecoin_pay_*` | |

### FCSS

The PoRep indexer follows the whole life of a deal, from proposal to completion,
rejection or early termination. It also tracks storage providers, their capacity
and their offers.

Each deal has a manifest, a file that describes the stored data. When a new deal
appears, the indexer downloads its manifest and saves the list of pieces it
contains. If the manifest cannot be read, the deal is still indexed, but without
its pieces.

Payments are matched to deals through the payment rail assigned to each deal.

Once a day, Hyperion also fetches retrievability, bandwidth and latency
measurements of onboarded deals from URL Finder. SLA statistics are based on
these measurements.

### FWSS

FWSS payments are saved by the Filecoin Pay indexer. Payments from rails operated
by the FWSS contract are counted as FWSS transactions.

## REST API

Interactive OpenAPI documentation is served at `/docs`. The API requires no
authentication.

| Path | Data |
| --- | --- |
| `/po-rep` | FCSS deals, providers, payments and SLI compliance |
| `/storage-providers` | Provider statistics, history, SLA and leaderboard |
| `/clients` | Client list, details, statistics and history |
| `/economics` | Revenue, volume, fees, rails and tokens |
| `/filecoin-pay` | Rails, rail payments and transaction counts |
| `/ipni` | Weekly IPNI reporting status of storage providers |
| `/health` | Health of the application |
| `/health/dependencies` | Health of third-party services and scheduled jobs |

Prometheus metrics are available at `/metrics` and `/db-metrics` and require the
`PROMETHEUS_AUTH_TOKEN` bearer token.

## Local development

Requires Node.js 24 (see `.nvmrc`) and Docker.

```sh
npm ci
cp .env.example .env
docker compose up -d database
npm run migration:deploy
npm run migration:generate
npm run start:dev
```

Before starting the application, fill in the contract addresses in `.env`.
PoRep Market addresses are listed in the
[porep-market deployments](https://github.com/fidlabs/porep-market/tree/main/deployments).
The API listens on http://localhost:3000.

`npm run migration:generate` generates database types and needs a running
database with all migrations applied.

## Configuration

All variables are described in `.env.example`. These are required:

| Variable | Description |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `PO_REP_CHAIN_ID` | `314` for Mainnet, `314159` for Calibration |
| `PO_REP_ARCHIVE_RPC_URL` | Archive node RPC, used to index historical data |
| `PO_REP_MARKET_CONTRACT_ADDRESS` | `PoRepMarket` address |
| `SP_REGISTRY_CONTRACT_ADDRESS` | `SPRegistry` address |
| `FILECOIN_PAY_CONTRACT_ADDRESS` | `FilecoinPayV1` address |
| `FWSS_PROXY_CONTRACT_ADDRESS` | FWSS proxy address |
| `URL_FINDER_API_URL` | URL Finder API, source of SLI measurements |
| `GLIF_API_BASE_URL` | Lotus RPC |

Indexer origin blocks are hardcoded for Mainnet, so they need to be adjusted
before indexing Calibration.

## Deployment

The application is distributed as a Docker image. Building it requires access
to a database with all migrations applied. Export `DATABASE_URL`, which is
passed as a build secret, and run:

```sh
docker build --network host --secret id=DATABASE_URL -t hyperion .
```

The container does not run migrations. Run `npm run migration:deploy` against
the target database before starting a new version.

Publishing a GitHub release builds the image and deploys it to staging.
Production is deployed with the "Manually trigger deploy" workflow.

Run exactly one instance per database. Indexers and jobs run inside the
application process and are guarded against overlapping only within that
process, so two instances could index the same blocks twice.
