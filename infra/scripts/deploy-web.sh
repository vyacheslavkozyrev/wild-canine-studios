#!/usr/bin/env bash
# Deploys infra/main.bicep and a new web revision at 0% traffic labelled "staging" (F-03).
# Traffic stays on the live revision (pinned by the template); promotion is by hand.
set -euo pipefail

group="${1:?usage: deploy-web.sh <resource-group> <image>}"
image="${2:?usage: deploy-web.sh <resource-group> <image>}"
infra="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

app=$(az containerapp list -g "$group" --query "[?starts_with(name, 'wcs-web-')].name | [0]" -o tsv)
live=""
live_image="$image"
if [[ -n "$app" ]]; then
  live=$(az containerapp revision list -n "$app" -g "$group" \
    --query "[?properties.trafficWeight == \`100\`].name | [0]" -o tsv)
fi
if [[ -n "$live" ]]; then
  live_image=$(az containerapp revision show -n "$app" -g "$group" --revision "$live" \
    --query "properties.template.containers[0].image" -o tsv)
fi

# The admin account (F-08) comes from the environment, never from the committed parameter file.
az deployment group create -g "$group" -n main \
  -f "$infra/main.bicep" -p "$infra/main.bicepparam" \
  -p webImage="$live_image" liveRevision="$live" adminEmail="${ADMIN_EMAIL:-}" -o none

if [[ -z "$live" ]]; then
  echo "No live web revision yet: the new image serves the live site directly (no staging revision)."
  exit 0
fi

tag="${image##*:}"
suffix="$(echo "${tag:0:7}" | tr '[:upper:]' '[:lower:]')-${GITHUB_RUN_ATTEMPT:-1}"
az containerapp update -n "$app" -g "$group" --image "$image" --revision-suffix "$suffix" -o none
revision="$app--$suffix"
az containerapp revision label add -n "$app" -g "$group" --label staging --revision "$revision" --yes -o none
fqdn=$(az containerapp show -n "$app" -g "$group" --query "properties.configuration.ingress.fqdn" -o tsv)
echo "Staging revision $revision at 0% traffic: https://$app---staging.${fqdn#"$app".}"
