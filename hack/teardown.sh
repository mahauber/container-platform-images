#!/usr/bin/env bash
set -euo pipefail

readonly BUILDER=image-blueprint
readonly REGISTRY=image-blueprint-registry

usage() {
  cat <<TEXT
Usage: hack/teardown.sh [--confirm]

Lists the local builder, registry and signing key; deletes them with --confirm.
TEXT
}

main() {
  local confirm=false
  case "${1:-}" in
    "") ;;
    --confirm) confirm=true ;;
    --help)
      usage
      return 0
      ;;
    *)
      usage >&2
      return 2
      ;;
  esac

  local root
  root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
  echo "builder $BUILDER"
  echo "container $REGISTRY with all images in it"
  echo "folder $root/.local"
  if [[ "$confirm" == false ]]; then
    echo "Nothing deleted, use --confirm."
    return 0
  fi

  docker buildx rm "$BUILDER" >/dev/null 2>&1 || true
  docker rm --force --volumes "$REGISTRY" >/dev/null 2>&1 || true
  rm -rf "$root/.local"
}

main "$@"
