---
"@jjloneman/jj-kit-readme-badges": patch
---

Refuse a `jj-kit.badges.custom` badge whose `image` URL holds `%00`, since GitHub's renderer, which npmjs.com uses too, drops such an image. The README now says npmjs.com shows a custom badge as GitHub does.
