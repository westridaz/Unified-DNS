#!/usr/bin/env bash
set -euo pipefail

case "$SUBSCRIPTION_KIND" in
  blocklist|allowlist) ;;
  *) echo 'Unrecognized standalone subscription.' >&2; exit 1 ;;
esac

proposal_dir=$1
git apply --index -- "$proposal_dir/proposal.patch"
expected=$(printf '%s\n' config/source-preservation.json config/sources.json "custom/$SUBSCRIPTION_KIND-sources.txt")
if [[ $(git diff --cached --name-only) != "$expected" ]]; then
  echo 'The patch must touch only the three registration files.' >&2
  exit 1
fi
git diff --cached --check

branch="source-registration/${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"
git switch -c "$branch"
git -c 'user.name=github-actions[bot]' -c 'user.email=41898282+github-actions[bot]@users.noreply.github.com' commit -m 'chore: propose external standalone source registration'
gh auth setup-git --hostname github.com
git push origin "HEAD:refs/heads/$branch"
pr=$(gh pr create --draft --base main --head "$branch" --title 'chore: register an external standalone source' --body-file "$proposal_dir/pr.md")
printf 'Draft registration PR: %s\n\n' "$pr" >> "$GITHUB_STEP_SUMMARY"
printf '%s\n' 'Open the draft and select Approve workflows to run in the merge box. Wait for the required validate check before reviewing the registration.' >> "$GITHUB_STEP_SUMMARY"
