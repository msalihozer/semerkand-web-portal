#!/bin/sh
set -e

mkdir -p /app/data /app/public/uploads
chown -R node:node /app/data /app/public/uploads

exec su-exec node "$@"
