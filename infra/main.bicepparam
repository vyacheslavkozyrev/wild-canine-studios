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
