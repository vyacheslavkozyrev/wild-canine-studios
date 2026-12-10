#!/usr/bin/env bash
# Promotes the web revision labelled "staging" to 100% of the traffic and deactivates
# every other active revision, so one replica keeps running (F-03). The staging label
# stays on the promoted revision; the next deploy moves it to the new revision.
set -euo pipefail

group="${1:?usage: promote.sh <resource-group>}"

app=$(az containerapp list -g "$group" --query "[?starts_with(name, 'wcs-web-')].name | [0]" -o tsv)
if [[ -z "$app" ]]; then
  echo "No web container app in $group: nothing to promote." >&2
  exit 1
fi
staging=$(az containerapp ingress traffic show -n "$app" -g "$group" \
  --query "[?label == 'staging'].revisionName | [0]" -o tsv)
if [[ -z "$staging" ]]; then
  echo "No revision of $app is labelled staging: nothing changed. Push to main to deploy one." >&2
  exit 1
fi

az containerapp ingress traffic set -n "$app" -g "$group" --revision-weight "$staging=100" -o none

# After the switch every revision but the staging one gets 0%, so all other active
# revisions are idle; this does not rely on a trafficWeight read right after the change.
active=$(az containerapp revision list -n "$app" -g "$group" \
  --query "[?properties.active].name" -o tsv)
for revision in $active; do
  if [[ "$revision" != "$staging" ]]; then
    az containerapp revision deactivate -n "$app" -g "$group" --revision "$revision" -o none
    echo "Deactivated $revision."
  fi
done
echo "Promoted $staging: it now gets 100% of the traffic of $app."
