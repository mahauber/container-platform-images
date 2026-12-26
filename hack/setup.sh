#!/usr/bin/env bash
set -euo pipefail

readonly BUILDER=image-blueprint
readonly REGISTRY=image-blueprint-registry
readonly PORT=5055
readonly REGISTRY_IMAGE=docker.io/library/registry:3.1.5@sha256:b16f50434f3fc0f545c4b340b166b0d80f229c027859729bff1407396d006586

usage() {
  cat <<TEXT
Usage: hack/setup.sh

Creates what a local run needs and keeps what exists: the buildx builder
$BUILDER, a registry on localhost:$PORT and a signing key in .local/.
TEXT
}

main() {
  if [[ $# -gt 0 ]]; then
    usage
    [[ "$1" == "--help" ]] && return 0
    return 2
  fi

  local root
  root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
  mkdir -p "$root/.local"

  if ! docker buildx inspect "$BUILDER" >/dev/null 2>&1; then
    docker buildx create --name "$BUILDER" --driver docker-container --driver-opt network=host >/dev/null
  fi

  if ! docker container inspect "$REGISTRY" >/dev/null 2>&1; then
    docker run --detach --name "$REGISTRY" --restart unless-stopped \
      --publish "127.0.0.1:$PORT:5000" "$REGISTRY_IMAGE" >/dev/null
  fi

  if [[ ! -f "$root/.local/cosign.key" ]]; then
    COSIGN_PASSWORD="" cosign generate-key-pair --output-key-prefix "$root/.local/cosign" >/dev/null 2>&1
  fi

  cat >"$root/.local/env" <<TEXT
IMAGE_REGISTRY=localhost:$PORT/base
COSIGN_KEY=$root/.local/cosign.key
COSIGN_PUBLIC_KEY=$root/.local/cosign.pub
COSIGN_PASSWORD=
TEXT
  echo "Ready: registry localhost:$PORT/base, key .local/cosign.key"
}

main "$@"
