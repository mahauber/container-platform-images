#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<TEXT
Usage: TITLE=<title> FAILED=<true|false> hack/report-issue.sh [--dry-run]

Scans the published images and keeps one GitHub issue with that title: opened or
updated while there are findings or the run failed, closed when there are none.
TEXT
}

main() {
  local dry_run=false
  case "${1:-}" in
    "") ;;
    --dry-run) dry_run=true ;;
    --help)
      usage
      return 0
      ;;
    *)
      usage >&2
      return 2
      ;;
  esac
  : "${TITLE:?}" "${FAILED:=false}"

  local root body issue
  root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
  body="$(bun run "$root/cli/main.ts" scan)"
  if [[ "$FAILED" == true ]]; then
    body="The last run failed: ${BUILDER_ID:-unknown run}"$'\n\n'"$body"
  fi
  if [[ "$dry_run" == true ]]; then
    echo "$body"
    return 0
  fi

  issue="$(gh issue list --state open --search "in:title \"$TITLE\"" --json number,title \
    --jq "map(select(.title == \"$TITLE\"))[0].number // empty")"
  if [[ "$body" == "No open findings." ]]; then
    if [[ -n "$issue" ]]; then gh issue close "$issue" --comment "No open findings."; fi
  elif [[ -n "$issue" ]]; then
    gh issue edit "$issue" --body "${body:0:60000}"
  else
    gh issue create --title "$TITLE" --body "${body:0:60000}"
  fi
}

main "$@"
