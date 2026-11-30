---
"@jjloneman/jj-kit-prettier-config": patch
---

Keep `prettier-plugin-sh` to shell scripts, so Prettier skips the ignore files, `.env` files, Dockerfiles, csh and tmux configs, `.cgi` scripts, and other non-shell files the plugin claimed, and Markdown fences tagged with them; a tool that names files to Prettier, such as lint-staged, needs `--ignore-unknown`, and an override with `parser: "dockerfile"` keeps formatting Dockerfiles.
