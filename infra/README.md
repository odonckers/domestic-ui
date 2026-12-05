# Docs hosting

The docs site moves from GitHub Pages (`https://odonckers.github.io/domestic-ui/`) to
`https://docs.odonckers.dev/domestic-ui/`: a shared Cloudflare host for every odonckers project, one path per
repository. The path stays the same as on GitHub Pages, so only the host changes.

## How it works

- `docs.odonckers.dev` is a proxied DNS record in the `odonckers.dev` Cloudflare zone. It points nowhere by
  itself; [Workers routes](https://developers.cloudflare.com/workers/configuration/routing/routes/) decide what
  answers each path.
- Each project deploys its own assets-only [Cloudflare Worker](https://developers.cloudflare.com/workers/static-assets/)
  on its own routes, `docs.odonckers.dev/<project>` and `docs.odonckers.dev/<project>/*`, with
  [`assets.base_path`](https://developers.cloudflare.com/workers/static-assets/routing/advanced/serving-a-subdirectory/)
  set to `/<project>`. Projects never touch each other's files, and adding one changes nothing shared.
- For domestic-ui that is [`docs/wrangler.jsonc`](docs/wrangler.jsonc) (Worker `docs-domestic-ui`) and the
  `cloudflare` job in `.github/workflows/pages.yml`, which builds `_site/`, adds a `_redirects` file that sends
  `/domestic-ui/` to `index.html`, and runs `wrangler deploy` on every push to `main`.

**Our choice:** one shared host with a Worker per path, instead of a subdomain per project, so a new project
needs no new DNS record or certificate. Cloudflare's [Universal SSL](https://developers.cloudflare.com/ssl/edge-certificates/universal-ssl/)
already covers `docs.odonckers.dev`.

**Our choice:** `html_handling: "none"`, so `page.html` is served as is, like GitHub Pages. Every link the site
writes ends in `.html`, and Cloudflare's default would redirect each one to the extensionless URL.

## Set up the host (once)

1. In Cloudflare, `odonckers.dev`, DNS, add `AAAA docs 100::`, **Proxied** (orange cloud). `100::` is the
   [discard address Cloudflare documents](https://developers.cloudflare.com/workers/configuration/routing/routes/#subdomains-must-have-a-dns-record)
   for hostnames that only Workers answer.

The host root (`https://docs.odonckers.dev/`) has no Worker yet and returns a Cloudflare error page.

## Add a project

1. Create an API token (My Profile, API Tokens, Create Token, Custom token) with two permissions:
   **Account, Workers Scripts, Edit** for your account, and **Zone, Workers Routes, Edit** for `odonckers.dev`.
   One token can serve every project repository.
2. In the repository's Settings, Secrets and variables, Actions:
   - secret `CLOUDFLARE_API_TOKEN`: the token;
   - variable `CLOUDFLARE_ACCOUNT_ID`: the account ID from the Cloudflare dashboard's overview page (an
     identifier, not a secret).
3. Copy `infra/docs/wrangler.jsonc` and the `cloudflare` job, and change the Worker name, `base_path`, routes and
   redirects to the project's path. The job is skipped until `CLOUDFLARE_ACCOUNT_ID` is set.
4. Optional hardening: in Settings, Environments, `docs`, limit deployment branches to `main`, and move the
   token to an environment secret there.

Check a config locally without deploying: `node site/build.mjs`, then in `infra/docs`, `npx wrangler deploy
--dry-run`, or `npx wrangler dev` and open `http://localhost:8787/domestic-ui/index.html`.

## Cost

On the Workers free plan, [requests for static assets are free and unlimited](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/).
Only requests that run a Worker script are billed, and these Workers have none.
