# Binary assets not included in the GitHub snapshot push

The snapshot push tool used to upload this codebase to GitHub only supports
UTF-8 text files, so the following binary files exist in the local source
tree but were **not** pushed to this repository:

- `public/images/abu-kareem-banner.jpg` (Open Graph / share image,
  referenced from `src/app/layout.tsx`)
- `public/images/abu-kareem-banner.webp` (hero banner for server
  deployments; the static preview embeds a data-URI copy from
  `src/features/home/hero-banner.ts`)

Before a real server deployment, add both files to `public/images/`
(upload them through the GitHub web UI or a normal `git push`).
The JPG is also available in the public preview repository at
`images/abu-kareem-banner.jpg`.

## GitHub Actions workflows not included in the snapshot push

The GitHub App used for the snapshot push does not have the `workflows`
permission, so `.github/workflows/ci.yml` exists in the local source tree
but was **not** pushed to this repository. Add it manually through the
GitHub web UI, a normal `git push`, or after granting the app the
workflows permission.
