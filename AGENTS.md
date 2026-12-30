# Linklist release versions

Bump the app version with every change shipped to users, including small fixes and visual tweaks. Use a patch bump by default. Use a minor bump for new features or a major bump for a breaking release.

Run `npm version patch --no-git-tag-version` (or substitute `minor` or `major`) before testing. Commit both `package.json` and `package-lock.json` with the change. The Linklist title reads the version from `package.json`.
