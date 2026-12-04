// Wild Canine Studios on Azure: one resource group, one region (architecture.md §5, §6).
targetScope = 'resourceGroup'

@description('Azure region of every resource.')
param location string

@description('Prefix of every resource name.')
@minLength(3)
@maxLength(12)
param prefix string

@description('Apex domain of the site.')
param domain string

@description('Address that receives the budget alerts.')
param alertEmail string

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

output domain string = domain
output alertEmail string = alertEmail
output workspaceId string = monitoring.outputs.workspaceId
output webIdentityId string = identities.outputs.webId
output webIdentityClientId string = identities.outputs.webClientId
output jobsIdentityId string = identities.outputs.jobsId
output jobsIdentityClientId string = identities.outputs.jobsClientId
