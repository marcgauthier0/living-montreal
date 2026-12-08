#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
exec node tools/bake/build-atlas.mjs
