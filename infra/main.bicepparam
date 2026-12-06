// Production values; no secrets here (they live in Key Vault).
using 'main.bicep'

param location = 'northcentralus'
param prefix = 'wcs'
param domain = 'wildcaninestudios.com'
param alertEmail = 'info@wildcaninestudios.com'
param budgetStartDate = '2026-12-01'
// The two DNS switches: the owner changes them here (never on the command line), so every
// later deployment keeps them (infra/README.md, First deployment).
param customDomains = 'off'
param linkEmailDomain = false
// Admin sign-in (F-08): the OAuth client id, set here by the owner. The studio's account
// (adminEmail) is personal data and is never committed: deploy-web.sh passes it from the
// ADMIN_EMAIL repository secret. The client secret and AUTH_SECRET are in Key Vault.
param authGoogleId = ''
