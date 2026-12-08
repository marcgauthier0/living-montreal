#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p release
tar -czf release/ville-marie.tar.gz -C cities/montreal/static ville-marie.json
