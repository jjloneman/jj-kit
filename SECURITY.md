# 🔐 Security policy

- **jj-kit is maintained by one person**, so please report a vulnerability
  privately, as below, rather than in a public issue.

## 🎯 What it covers

- The published npm packages from `packages/`: `@jjloneman/jj-kit-*` and
  `@jjloneman/create-jj-kit`.
- The composite GitHub Actions in `actions/`, used as
  `jjloneman/jj-kit/actions/<name>@<sha>`, pinned to a `<name>@<version>` tag's
  commit, and any reusable workflow the kit offers, called the same way as
  `jjloneman/jj-kit/.github/workflows/<name>.yml@<sha>`.
- The Renovate presets in `renovate/`, which consumers read from `main`.

## 🏷️ Supported versions

- **The latest release of each package and action**: each is versioned on its
  own, so a fix ships as a new release of the one affected.
- **The Renovate presets on `main`**: they're unversioned, so only `main` is
  supported.

## 📣 Reporting a vulnerability

- **Report it through GitHub's private vulnerability reporting**:
  https://github.com/jjloneman/jj-kit/security/advisories/new
  - Include what's affected, how to reproduce it, and its impact as you see it.
  - The form needs a GitHub account.
- **Without a GitHub account**, open a public issue that asks for a private
  contact and gives no details of the vulnerability.

## ⏱️ What to expect

- **An acknowledgement within 14 days**, on the advisory, or on your issue for a
  private contact.
- **A fix or a plan within 90 days**, on a best-effort basis; a solo maintainer
  can't promise a faster response.
- **The advisory is published once a fix is released**, crediting you unless
  you'd rather not be named.
