# Docs hosting

The docs site moves from GitHub Pages (`https://odonckers.github.io/domestic-ui/`) to
`https://domestic-ui.odonckers.dev`, served by [Amazon CloudFront](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Introduction.html)
from a private S3 bucket. [`docs-site.yml`](docs-site.yml) is the whole setup as one CloudFormation stack.

| Piece | What it does |
| --- | --- |
| S3 bucket | Holds the built `_site/`. Private, encrypted, no public access; only CloudFront reads it, through [origin access control](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html). |
| CloudFront distribution | HTTPS (TLS 1.2+), HTTP/2 and HTTP/3, compression, the managed `CachingOptimized` cache policy and `SecurityHeadersPolicy` response headers. `PriceClass_100` (North America and Europe edges) to keep cost down. |
| CloudFront Function | `/dir/` serves `/dir/index.html`; `/dir` redirects to `/dir/`. S3 has no directory index of its own. |
| ACM certificate | For `domestic-ui.odonckers.dev`, validated by DNS. Must live in `us-east-1` for CloudFront. |
| IAM OIDC provider and deploy role | [GitHub Actions OIDC](https://docs.github.com/en/actions/security-for-github-actions/security-hardening-your-deployments/configuring-openid-connect-in-amazon-web-services): the `aws` job in `.github/workflows/pages.yml` gets short-lived credentials, so no AWS keys are stored in GitHub. Only jobs in this repository's `docs` environment can assume the role, and it can only write this bucket and invalidate this distribution. |

DNS for `odonckers.dev` is on Cloudflare, so the two records below are added there by hand.

## First deploy

1. Deploy the stack in `us-east-1` (console: CloudFormation, Create stack, upload `docs-site.yml`; or the CLI):

   ```sh
   aws cloudformation deploy --region us-east-1 --stack-name domestic-ui-docs \
     --template-file infra/docs-site.yml --capabilities CAPABILITY_IAM
   ```

   If the account already has the `token.actions.githubusercontent.com` identity provider, add
   `--parameter-overrides CreateOidcProvider=false`.

2. While the stack waits on the certificate, open ACM in `us-east-1` (or the stack's Events tab) and copy the
   validation record. In Cloudflare, add it as a `CNAME`, **DNS only** (grey cloud). The stack continues once ACM
   sees it, usually within minutes.

3. When the stack finishes, add the site record in Cloudflare: `CNAME domestic-ui` → the `CloudFrontDomain`
   output, **DNS only**. Cloudflare's proxy in front of CloudFront would put two CDNs and two TLS hops in a row.

4. In GitHub, Settings, Secrets and variables, Actions, Variables, add three repository variables from the
   stack outputs. They are identifiers, not secrets:

   | Variable | Stack output |
   | --- | --- |
   | `DOCS_DEPLOY_ROLE_ARN` | `DeployRoleArn` |
   | `DOCS_BUCKET` | `BucketName` |
   | `DOCS_DISTRIBUTION_ID` | `DistributionId` |

5. Run the **Pages** workflow (Actions, Pages, Run workflow) or merge to `main`. The `aws` job is skipped until
   `DOCS_DEPLOY_ROLE_ARN` is set, then uploads the build and invalidates the cache on every push to `main`.

6. Optional hardening: in Settings, Environments, `docs`, limit deployment branches to `main`.

## Cost

S3 storage for a site this size is cents a month. CloudFront's
[always-free tier](https://aws.amazon.com/cloudfront/pricing/) covers 1 TB of transfer and 10 million requests a
month, and the first 1,000 invalidation paths each month are free (each deploy uses one, `/*`). ACM public
certificates used with CloudFront are free.

## Updating

Change `docs-site.yml` in a pull request, then run the same `aws cloudformation deploy` command. The bucket keeps
its contents.
