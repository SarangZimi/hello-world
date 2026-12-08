# Deployment: GitHub Actions → AWS S3

Every push to `main` runs [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml):

1. **Lint** (`npm run lint`)
2. **Test** (`npm test`, Vitest)
3. **Build** (`npm run build` → `dist/`)
4. **Upload** `dist/` to S3, only if steps 1 to 3 all passed

Pull requests run steps 1 to 3 only, so broken code is caught before it is merged.

GitHub signs in to AWS with **OIDC**: no AWS access keys are stored in GitHub.

---

## One-time setup

Replace these placeholders below:

| Placeholder | Example |
|---|---|
| `ACCOUNT_ID` | `123456789012` |
| `REGION` | `ap-south-1` |
| `BUCKET_NAME` | `hello-world-site-prod` (must be globally unique) |
| `GITHUB_OWNER/REPO` | `SarangZimi/hello-world` |

### 1. Create the S3 bucket

AWS Console → **S3** → **Create bucket** → name `BUCKET_NAME`, region `REGION`. Keep
**Block all public access** on; to serve the site publicly, put CloudFront in front (step 5).

### 2. Add GitHub as an identity provider (once per AWS account)

AWS Console → **IAM** → **Identity providers** → **Add provider**:

- Provider type: **OpenID Connect**
- Provider URL: `https://token.actions.githubusercontent.com`
- Audience: `sts.amazonaws.com`

Skip this if it already exists in the account.

### 3. Create the role GitHub will use

IAM → **Roles** → **Create role** → **Custom trust policy**, and paste:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Federated": "arn:aws:iam::ACCOUNT_ID:oidc-provider/token.actions.githubusercontent.com"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
          "token.actions.githubusercontent.com:sub": "repo:GITHUB_OWNER/REPO:ref:refs/heads/main"
        }
      }
    }
  ]
}
```

The `sub` condition means only the `main` branch of this one repository can use the role.

Name the role, for example `github-hello-world-deploy`, then add this **inline permission policy**:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ListBucket",
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::BUCKET_NAME"
    },
    {
      "Sid": "WriteObjects",
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:DeleteObject"],
      "Resource": "arn:aws:s3:::BUCKET_NAME/*"
    }
  ]
}
```

If you use CloudFront (step 5), also allow `cloudfront:CreateInvalidation` on
`arn:aws:cloudfront::ACCOUNT_ID:distribution/DISTRIBUTION_ID`.

Copy the role's **ARN**.

### 4. Add the settings to GitHub

Repository → **Settings** → **Secrets and variables** → **Actions**:

| Tab | Name | Value |
|---|---|---|
| Secrets | `AWS_ROLE_ARN` | `arn:aws:iam::ACCOUNT_ID:role/github-hello-world-deploy` |
| Variables | `AWS_REGION` | `REGION` |
| Variables | `S3_BUCKET` | `BUCKET_NAME` |
| Variables | `CLOUDFRONT_DISTRIBUTION_ID` | *(optional, only with step 5)* |

### 5. (Optional) Serve the site with CloudFront

CloudFront → **Create distribution** → origin: your bucket, with **Origin access control**
(let it update the bucket policy) → default root object `index.html`. Put its ID in the
`CLOUDFRONT_DISTRIBUTION_ID` variable so each deploy clears the cache.

---

## Running and checking

- Push to `main`, or start it by hand: **Actions** tab → *Build, test and deploy to S3* → **Run workflow**.
- Each run's summary shows the bucket and commit that were deployed.
- Run the same checks locally before pushing:

  ```
  npm run lint
  npm test
  npm run build
  ```
