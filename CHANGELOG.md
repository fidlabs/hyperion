# Changelog

## [1.10.0](https://github.com/fidlabs/hyperion/compare/v1.9.0...v1.10.0) (2026-12-30)


### Features

* add active clients count to clients statistics ([4a4b28f](https://github.com/fidlabs/hyperion/commit/4a4b28fdcf27b5f752edef338da58c705a8d1a60))
* add datasets aggregates query ([c55e9c3](https://github.com/fidlabs/hyperion/commit/c55e9c30b1d09c68757a15440eadf03b1646314e))
* add datasets list endpoint ([6762996](https://github.com/fidlabs/hyperion/commit/676299617cb093dbc377e5d620a6daf423ae5b72))
* add total datasets count to clients statistics ([1f14419](https://github.com/fidlabs/hyperion/commit/1f14419eaa1c1212c39ab1abe470fa19cf13474e))


### Bug Fixes

* include one-time payments in all settlement statistics ([4b0693e](https://github.com/fidlabs/hyperion/commit/4b0693e3ad2cd26865f4b9de5fcbfd443ace7e01))
* include one-time payments in economics statistics ([3116458](https://github.com/fidlabs/hyperion/commit/31164584a44b7182a7531bb367b35c5961bdb7c4))
* split economics statistics revenue into total, settled and predicted ([fb5fc0a](https://github.com/fidlabs/hyperion/commit/fb5fc0a1220f0d5b08167c7593ca84283224d441))

## [1.9.0](https://github.com/fidlabs/hyperion/compare/v1.8.0...v1.9.0) (2026-12-22)


### Features

* add cumulative transactions count to transactions history ([1abd868](https://github.com/fidlabs/hyperion/commit/1abd86839df4ed1a2c89a50e997425466e6d8e71))
* add economics statistics endpoint ([1c71e0d](https://github.com/fidlabs/hyperion/commit/1c71e0d051a23b7b38ae3b31e0e7880b2a27895e))


### Refactoring

* code review fixes ([339ef39](https://github.com/fidlabs/hyperion/commit/339ef39280b66a9878f33805efb9a910b94ea36d))
* refactor /po-rep-indexer structure ([28cb1aa](https://github.com/fidlabs/hyperion/commit/28cb1aa593e189a999cf485d7a98fc9e9d3fec58))

## [1.8.0](https://github.com/fidlabs/hyperion/compare/v1.7.0...v1.8.0) (2026-12-18)


### Features

* add client datasets history endpoint ([b8904f3](https://github.com/fidlabs/hyperion/commit/b8904f30887183783a926b8ace0a800881bc2529))
* add cumulative revenue to revenue history ([2600794](https://github.com/fidlabs/hyperion/commit/260079406fb41f5374331415274942298b8816c2))
* add fwss filecoin pay transaction count ([b2d125c](https://github.com/fidlabs/hyperion/commit/b2d125cf1b2fbda59974b50986d4af79b63fd7d5))
* add overview history series for transactions, volume, active clients and datasets ([#88](https://github.com/fidlabs/hyperion/issues/88)) ([79d134b](https://github.com/fidlabs/hyperion/commit/79d134be59bf984d3c159df6b6a9f710a4207dfc))
* add storage providers leaderboard endpoint ([#86](https://github.com/fidlabs/hyperion/issues/86)) ([ddf2105](https://github.com/fidlabs/hyperion/commit/ddf2105cb640f572cd6c4ee64c1096206930ff48))
* replace deals count with datasets count in client details ([58b65ac](https://github.com/fidlabs/hyperion/commit/58b65ac55f48ad5c2d24a06fab73b1227ac46b02))


### Refactoring

* return sla target once in client sla history ([62e6069](https://github.com/fidlabs/hyperion/commit/62e6069acc544a80a39cd5cdc1eeee8b675bd304))


### Maintenance

* conventional commits enforcement with husky + commitlint ([a4e3901](https://github.com/fidlabs/hyperion/commit/a4e3901661878562290597df32df5595d6bea926))

## [1.7.0](https://github.com/fidlabs/hyperion/compare/v1.6.0...v1.7.0) (2026-12-14)


### Features

* add per-token amounts next to stablecoin usd totals ([42650be](https://github.com/fidlabs/hyperion/commit/42650be58b51a4f024f76a66ae1ab63a2494e425))
* add service to filecoin pay rails and move client details endpoint ([ff0c270](https://github.com/fidlabs/hyperion/commit/ff0c27033afe88d6cd98da0f52fc6cc0a6305403))
* add wallet status to client details endpoint ([f78dd3c](https://github.com/fidlabs/hyperion/commit/f78dd3c6db14945c270bbde205a9e727c8acc779))
* count missing bms slis by url finder failure attribution ([be9ec47](https://github.com/fidlabs/hyperion/commit/be9ec479b56a5dceb862c119e376849b686d75f8))
* per-token economics and stablecoin-only usd totals ([4260c7e](https://github.com/fidlabs/hyperion/commit/4260c7e0fbea96cfe46bd44fa6989361b524d12a))
* sync URL Finder SLI measurements to database ([2d7fe8a](https://github.com/fidlabs/hyperion/commit/2d7fe8a9ec7a8c43b1757c2d032e1e851b718ae8))


### Bug Fixes

* count failed measurements as not met retrievability ([46e434f](https://github.com/fidlabs/hyperion/commit/46e434f9ab21395c3aa657a71394c5ea09de7cce))
* use stored measurement state in sli results ([913f3df](https://github.com/fidlabs/hyperion/commit/913f3dfef9735c75a63f8b91856c421e1475d693))


### Refactoring

* drop url finder sli sync table ([e577528](https://github.com/fidlabs/hyperion/commit/e577528a98064e2f72b4ef7293273ee1c20c42ff))
* join po rep deals in filecoin pay rails query ([cd3ea02](https://github.com/fidlabs/hyperion/commit/cd3ea02ddf9e733c0f789f7ffac0413567540cb9))
* return per-token amounts as token amount list with metadata ([fb2b978](https://github.com/fidlabs/hyperion/commit/fb2b9785d9a108718cef32d9730228321d35d9ad))

## [1.6.0](https://github.com/fidlabs/hyperion/compare/v1.5.0...v1.6.0) (2026-12-07)


### Features

* economics fee share history ([f8dc342](https://github.com/fidlabs/hyperion/commit/f8dc3425bb53bcbf9eb0710a3518f36644ebdf0e))
* economics revenue history and rails list ([5fbef06](https://github.com/fidlabs/hyperion/commit/5fbef060a0dc9f8dafb6827daba18b95cba3ba18))


### Refactoring

* move economics logic to economics service and token helpers to token services ([a9091db](https://github.com/fidlabs/hyperion/commit/a9091db7dbebc5ce050211f1777b0b740cf207a7))

## [1.5.0](https://github.com/fidlabs/hyperion/compare/v1.4.0...v1.5.0) (2026-12-02)


### Features

* add last deal date to PoRep providers list ([aaf5528](https://github.com/fidlabs/hyperion/commit/aaf5528dd817b0f32ae6bcb87df561ec6a9c0169))
* add onboarded datasets count to PoRep providers list ([33f0a61](https://github.com/fidlabs/hyperion/commit/33f0a6148ffe0c1fff0ca2f50f08a28832124cfa))
* add status with degraded state to PoRep providers list ([6448e73](https://github.com/fidlabs/hyperion/commit/6448e73499f32ac72952e7d0068506ccf33306ce))


### Maintenance

* **deps:** bump /workflow dependencies ([4d4b5a9](https://github.com/fidlabs/hyperion/commit/4d4b5a91db33188c18ccbea840ca6022d2609a7f))
* **deps:** bump googleapis/release-please-action from 4 to 5 ([4d4b5a9](https://github.com/fidlabs/hyperion/commit/4d4b5a91db33188c18ccbea840ca6022d2609a7f))

## [1.4.0](https://github.com/fidlabs/hyperion/compare/v1.3.1...v1.4.0) (2026-12-01)


### Features

* log indexer batch metrics and switch to pino logger ([347b377](https://github.com/fidlabs/hyperion/commit/347b37781ae540e62030e3e6c7798b07c39f6647))


### Bug Fixes

* limit viem retries for eth_getLogs to one ([6b6ab42](https://github.com/fidlabs/hyperion/commit/6b6ab42b95d29f9d0f05fae0132c40461217d46d))
* lower PoRep indexer batch size to 1440 blocks ([386543f](https://github.com/fidlabs/hyperion/commit/386543fd94fa2dd32e0c2d708d45eae48a4c7d61))


### Refactoring

* remove request logger middleware in favor of pino-http ([0953675](https://github.com/fidlabs/hyperion/commit/09536751691ebe7a17c9e80c6be1cd2555251b40))


### Maintenance

* log RPC request url and body at debug level ([44be1b4](https://github.com/fidlabs/hyperion/commit/44be1b4c087283138875a11ae6c90e3a722a0eda))

## [1.3.1](https://github.com/fidlabs/hyperion/compare/v1.3.0...v1.3.1) (2026-12-01)


### Bug Fixes

* add a timeout and size limit to deal manifest fetches ([090cac9](https://github.com/fidlabs/hyperion/commit/090cac93474c0bedd9303d28b8f6253e8b88789d))
* change the time IPNI reporting daily job runs ([c9d6b98](https://github.com/fidlabs/hyperion/commit/c9d6b98f0a6bee48478dfaa6080d27f7682be22e))
* handle errors on idle database connections instead of crashing ([f30168b](https://github.com/fidlabs/hyperion/commit/f30168b3206d9326947ae9eebb487cd1292effc5))
* keep third-party and job checks out of the load balancer health check ([76032f8](https://github.com/fidlabs/hyperion/commit/76032f89bac63f06af43718ff83082c05bf27ebd))
* limit indexer batch size on recent node ([adc643d](https://github.com/fidlabs/hyperion/commit/adc643d346c3d3de23312b6c618741b2159ce1e6))
* log one JSON line per entry in production and exit on fatal errors ([16fb707](https://github.com/fidlabs/hyperion/commit/16fb7079695f5d3cd018f9a4a3a81c23bab787fc))
* run the IPNI reporting daily job once a day ([47f7777](https://github.com/fidlabs/hyperion/commit/47f7777eff16251d1484cb527a2f29fe01b813a1))
* separate optional batch sizes for recent and archive node ([d5762b6](https://github.com/fidlabs/hyperion/commit/d5762b63c17fc33ad961a44285cf9646a3c52128))


### CI

* disable image build for PRs created by the dependabot ([01e3aaf](https://github.com/fidlabs/hyperion/commit/01e3aaff67887da7f612be405375c3271d0cb9e9))
* limit the number of GHA calls ([420858f](https://github.com/fidlabs/hyperion/commit/420858f8a9a74e3c550ebb61dfc33f994704eb99))


### Maintenance

* describe recent and archive node batch size env variables ([09efdae](https://github.com/fidlabs/hyperion/commit/09efdae8b371def63ae131fbb0865e0ecf199a70))

## [1.3.0](https://github.com/fidlabs/hyperion/compare/v1.2.0...v1.3.0) (2026-11-27)


### Features

* storage providers list ([e164e59](https://github.com/fidlabs/hyperion/commit/e164e59cf55c08fe1360e239305a29572ee5904b))


### Bug Fixes

* index batches in a loop instead of recursing ([5f37596](https://github.com/fidlabs/hyperion/commit/5f375965242d6c62dab03eb907d50c0d239e3fd6))
* retry indexer batches with smaller size on RPC timeout ([63684c5](https://github.com/fidlabs/hyperion/commit/63684c565e461becd54ab37fd5f8ef50e0a01e2c))


### Refactoring

* generate Filecoin Pay ids in the database ([c656070](https://github.com/fidlabs/hyperion/commit/c656070b8aa748ada8feeaedc40c3b16a585bb63))
* prepare clients list for multiple services ([580a910](https://github.com/fidlabs/hyperion/commit/580a910b7dc8564724ac9bca0c9a243e45550ad4))
* save indexed data in Kysely transactions ([2535109](https://github.com/fidlabs/hyperion/commit/25351096cf9bc774d2effd62819ba55adcd95d70))


### Maintenance

* deleted unnecessary comments ([7967f4e](https://github.com/fidlabs/hyperion/commit/7967f4e80ea13012ff2784f8589c7ffa3700867d))

## [1.2.0](https://github.com/fidlabs/hyperion/compare/v1.1.1...v1.2.0) (2026-11-25)


### Features

* client average SLA, first onboarded date, SLA history and deals SLA ([f307d41](https://github.com/fidlabs/hyperion/commit/f307d4124b0f7d330061ff61ee7332904f1df6a1))
* client deals history ([684a53a](https://github.com/fidlabs/hyperion/commit/684a53a8b9b669c44f2a91e30ef09cdeea2fa9d3))
* clients KPI statistics ([bff386c](https://github.com/fidlabs/hyperion/commit/bff386cf3e15e8a535e3c6ba0f08e3a20dc3e19b))
* clients over time and datasets per client history ([bf5bc21](https://github.com/fidlabs/hyperion/commit/bf5bc21c72617e836a09bf23909c21398650c4ea))
* per-client aggregates(payer wallet) ([e75ffad](https://github.com/fidlabs/hyperion/commit/e75ffada244e2b0187122011c3b03c042cb1901e))
* per-SP aggregates (miner ID) ([6a25d78](https://github.com/fidlabs/hyperion/commit/6a25d78de1609ea868e43151289262567893166c))
* returning clients history by action ([7b05fe7](https://github.com/fidlabs/hyperion/commit/7b05fe7822ce16705c30120a3df2aec88ff7a37a))
* revenue concentration history and client list with wallet status ([9aae28f](https://github.com/fidlabs/hyperion/commit/9aae28f4a1d2cc6c540f106b3f3fc01bcfeb1275))
* SP non-compliant deals count by SLI indicator ([d06bee9](https://github.com/fidlabs/hyperion/commit/d06bee9447f549c5eac128c5b3914c77403b87f7))


### Bug Fixes

* calculate rail fixed lockup ([7d5ca7e](https://github.com/fidlabs/hyperion/commit/7d5ca7ee2f4ddf5bcff0b4f402f0df4595b47395))
* drop always-null SLA totals and return SLA target once in SLA history ([507ca2b](https://github.com/fidlabs/hyperion/commit/507ca2b1b6e77a505ff9e43e6e271abc6faf60a6))
* guard client spend token data and return 404 for unknown client ([20c50fa](https://github.com/fidlabs/hyperion/commit/20c50fa73e9f199df2ba59f67cdcc7e272690f7e))
* index ManifestUpdated event ([65117ec](https://github.com/fidlabs/hyperion/commit/65117ec60784bb84f0f8372e7c56bb3f76d47ce1))
* make deal manifestHash required and resync indexer ([0a0d2ae](https://github.com/fidlabs/hyperion/commit/0a0d2ae7f20f48082b8114ec1ed73fd3ee907ad8))
* prevent concurrent indexer runs during catch-up ([c679552](https://github.com/fidlabs/hyperion/commit/c6795527c449f724f23230568b04018f649a7d05))
* rail activation epoch selected as string literal ([b95d0db](https://github.com/fidlabs/hyperion/commit/b95d0dba37ca0c3d11fc2c5feb44d46aee8d4aca))
* whitelist pagination query parameters ([f3f9347](https://github.com/fidlabs/hyperion/commit/f3f93470739c5f0642eefa17bd753313c91c2e7b))


### Refactoring

* derive Filecoin Pay account state from events ([58b6fe8](https://github.com/fidlabs/hyperion/commit/58b6fe82e84eaec70b4292eb2db8d9b1c611228d))
* index Filecoin Pay client accounts and rename dashboard types ([f7575f3](https://github.com/fidlabs/hyperion/commit/f7575f32d8feafd6b3df2d00133711f18d758786))
* limit client detail to dashboard fields ([d741d20](https://github.com/fidlabs/hyperion/commit/d741d2032023281f3841d4edfd0aeaca5b700e56))
* limit SP economics stats to dashboard fields ([085d335](https://github.com/fidlabs/hyperion/commit/085d335d3045fb91a5256a7573d888ce26acfc53))
* limit SP storage stats to dashboard fields ([0105352](https://github.com/fidlabs/hyperion/commit/01053525ff7442710e036429f577f055037279c0))
* remove SP list ported from CDP ([635ecb9](https://github.com/fidlabs/hyperion/commit/635ecb9ce2c8411d77d8890512032f46cccf9e96))
* skip client spend and SLA queries for unknown client ([b8aa1ec](https://github.com/fidlabs/hyperion/commit/b8aa1ec483e30d012492ada3ea81c14d5025c78a))
* store Filecoin Pay account state calculated from events ([50d2315](https://github.com/fidlabs/hyperion/commit/50d23158b396e75a9d44d0464c0bbbafd508f065))

## [1.1.1](https://github.com/fidlabs/hyperion/compare/v1.1.0...v1.1.1) (2026-11-13)


### CI

* Add release app to works with release-please action ([#24](https://github.com/fidlabs/hyperion/issues/24)) ([d39f626](https://github.com/fidlabs/hyperion/commit/d39f626b1a1c7dbe662bab59fbf95556959a54a0))

## [1.1.0](https://github.com/fidlabs/hyperion/compare/v1.0.0...v1.1.0) (2026-11-13)


### Features

* add deal type to PoRep deals ([#7](https://github.com/fidlabs/hyperion/issues/7)) ([6f647dc](https://github.com/fidlabs/hyperion/commit/6f647dc7228fc070bd270f70c5d37252c82912ea))


### Bug Fixes

* index only up to finalized tipset ([#12](https://github.com/fidlabs/hyperion/issues/12)) ([40c28c1](https://github.com/fidlabs/hyperion/commit/40c28c1f092b272fb39ef9089787c37ef3b804c8))
