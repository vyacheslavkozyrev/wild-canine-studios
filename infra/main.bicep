// Wild Canine Studios on Azure: one resource group, one region (architecture.md §5, §6).
targetScope = 'resourceGroup'

@description('Azure region of every resource.')
param location string

@description('Prefix of every resource name: lowercase letters and digits, starting with a letter; the registry name allows nothing else.')
@minLength(3)
@maxLength(12)
param prefix string

@description('Apex domain of the site.')
param domain string

@description('Address that receives the budget alerts.')
param alertEmail string

@description('Link the email domain to Communication Services: off for the first deployment, on once the domain records are verified and in every deployment after that (off unlinks the domain).')
param linkEmailDomain bool = false

module monitoring 'modules/monitoring.bicep' = {
  name: 'monitoring'
  params: {
    location: location
    prefix: prefix
  }
}

module identities 'modules/identities.bicep' = {
  name: 'identities'
  params: {
    location: location
    prefix: prefix
  }
}

module keyVault 'modules/keyvault.bicep' = {
  name: 'keyVault'
  params: {
    location: location
    prefix: prefix
    readerPrincipalIds: [
      identities.outputs.webPrincipalId
      identities.outputs.jobsPrincipalId
    ]
  }
}

module registry 'modules/registry.bicep' = {
  name: 'registry'
  params: {
    location: location
    prefix: prefix
    pullPrincipalId: identities.outputs.webPrincipalId
  }
}

module storage 'modules/storage.bicep' = {
  name: 'storage'
  params: {
    location: location
    prefix: prefix
    blobPrincipalIds: [
      identities.outputs.webPrincipalId
      identities.outputs.jobsPrincipalId
    ]
    queuePrincipalId: identities.outputs.jobsPrincipalId
  }
}

module cosmos 'modules/cosmos.bicep' = {
  name: 'cosmos'
  params: {
    location: location
    prefix: prefix
    dataPrincipalIds: [
      identities.outputs.webPrincipalId
      identities.outputs.jobsPrincipalId
    ]
  }
}

module email 'modules/email.bicep' = {
  name: 'email'
  params: {
    prefix: prefix
    domain: domain
    linkEmailDomain: linkEmailDomain
  }
}

output alertEmail string = alertEmail
output workspaceId string = monitoring.outputs.workspaceId
output webIdentityId string = identities.outputs.webId
output webIdentityClientId string = identities.outputs.webClientId
output jobsIdentityId string = identities.outputs.jobsId
output jobsIdentityClientId string = identities.outputs.jobsClientId
output vaultName string = keyVault.outputs.vaultName
output vaultUri string = keyVault.outputs.vaultUri
output registryName string = registry.outputs.registryName
output registryLoginServer string = registry.outputs.registryLoginServer
output storageAccountName string = storage.outputs.accountName
output storageBlobEndpoint string = storage.outputs.blobEndpoint
output cosmosEndpoint string = cosmos.outputs.endpoint
output cosmosDatabaseName string = cosmos.outputs.databaseName
output emailServiceName string = email.outputs.emailServiceName
output communicationServiceName string = email.outputs.communicationServiceName
