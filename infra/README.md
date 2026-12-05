# Docs hosting

The docs site moves from GitHub Pages (`https://odonckers.github.io/domestic-ui/`) to
`https://docs.odonckers.dev/domestic-ui/`: a shared host for every odonckers project, one path per repository.
The path stays the same as on GitHub Pages, so only the host changes.

**Our choice:** one shared host instead of a subdomain per project, so a new project needs only a deploy role and
a workflow job, with no new certificate, distribution or DNS record.

## Pieces

| File | Deployed | What it makes |
| --- | --- | --- |
| [`docs-host.yml`](docs-host.yml) | Once, stack `docs-host` | A private S3 bucket, read only by [Amazon CloudFront](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Introduction.html) through [origin access control](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html). The CloudFront distribution: HTTPS (TLS 1.2+), HTTP/2 and HTTP/3, compression, the managed `CachingOptimized` and `SecurityHeadersPolicy` policies, `PriceClass_100` (North America and Europe edges). A CloudFront Function that serves `/<project>/` from `/<project>/index.html` and redirects `/<project>` to `/<project>/`. An ACM certificate for `docs.odonckers.dev` (in `us-east-1`, as CloudFront requires). The GitHub OIDC identity provider. |
| [`docs-project-role.yml`](docs-project-role.yml) | Once per repository, stack `docs-<project>` | The role that repository's deploy job assumes through [GitHub Actions OIDC](https://docs.github.com/en/actions/security-for-github-actions/security-hardening-your-deployments/configuring-openid-connect-in-amazon-web-services), so no AWS keys are stored in GitHub. Only jobs in that repository's `docs` environment can assume it, and it can only write `<project>/` in the bucket and invalidate the distribution. |

DNS for `odonckers.dev` is on Cloudflare, so its two records are added there by hand.

## Set up the host (once)

1. Deploy the host stack in `us-east-1` (console: CloudFormation, Create stack, upload `docs-host.yml`; or the
   CLI):

   ```sh
   aws cloudformation deploy --region us-east-1 --stack-name docs-host \
     --template-file infra/docs-host.yml
   ```

   If the account already has the `token.actions.githubusercontent.com` identity provider, add
   `--parameter-overrides CreateOidcProvider=false`.

2. While the stack waits on the certificate, open ACM in `us-east-1` (or the stack's Events tab) and copy the
   validation record. In Cloudflare, add it as a `CNAME`, **DNS only** (grey cloud). The stack continues once ACM
   sees it, usually within minutes.

3. When the stack finishes, add the site record in Cloudflare: `CNAME docs` → the `CloudFrontDomain` output,
   **DNS only**. Cloudflare's proxy in front of CloudFront would put two CDNs and two TLS hops in a row.

The host root (`https://docs.odonckers.dev/`) has no page yet and answers 404.

## Add a project

1. Deploy a role stack for the repository:

   ```sh
   aws cloudformation deploy --region us-east-1 --stack-name docs-domestic-ui \
     --template-file infra/docs-project-role.yml --capabilities CAPABILITY_IAM \
     --parameter-overrides ProjectPath=domestic-ui GitHubRepo=odonckers/domestic-ui
   ```

2. In the repository's Settings, Secrets and variables, Actions, Variables, add three repository variables. They
   are identifiers, not secrets:

   | Variable | Stack output |
   | --- | --- |
   | `DOCS_DEPLOY_ROLE_ARN` | `DeployRoleArn` (role stack) |
   | `DOCS_BUCKET` | `BucketName` (host stack) |
   | `DOCS_DISTRIBUTION_ID` | `DistributionId` (host stack) |

3. Copy the `aws` job from this repository's `.github/workflows/pages.yml` and set `PROJECT_PATH`. The job is
   skipped until `DOCS_DEPLOY_ROLE_ARN` is set, then on every push to `main` it uploads the build to
   `<project>/` (deleting only stale files under that path) and invalidates `/<project>/*`.

4. Optional hardening: in Settings, Environments, `docs`, limit deployment branches to `main`.

## Cost

S3 storage for sites this size is cents a month. CloudFront's
[always-free tier](https://aws.amazon.com/cloudfront/pricing/) covers 1 TB of transfer and 10 million requests a
month, and the first 1,000 invalidation paths each month are free (each deploy uses one). ACM public
certificates used with CloudFront are free.

## Updating

Change a template in a pull request, then run the same `aws cloudformation deploy` command. The bucket keeps its
contents. These templates live here until the host has a repository of its own.
