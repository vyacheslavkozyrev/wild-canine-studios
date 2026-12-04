// Production values; no secrets here (they live in Key Vault).
using 'main.bicep'

param location = 'northcentralus'
param prefix = 'wcs'
param domain = 'wildcaninestudios.com'
param alertEmail = 'info@wildcaninestudios.com'
param budgetStartDate = '2026-12-01'
