// User-assigned identities for web and jobs, created before the apps so their
// role assignments exist when the first revision reads Key Vault and pulls the image.

@description('Azure region of every resource.')
param location string

@description('Prefix of every resource name.')
param prefix string

@description('Environment abbreviation in every resource name: dev or prod.')
param env string

resource web 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: '${prefix}-id-web-${env}'
  location: location
}

resource jobs 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: '${prefix}-id-jobs-${env}'
  location: location
}

output webId string = web.id
output webPrincipalId string = web.properties.principalId
output webClientId string = web.properties.clientId
output jobsId string = jobs.id
output jobsPrincipalId string = jobs.properties.principalId
output jobsClientId string = jobs.properties.clientId
