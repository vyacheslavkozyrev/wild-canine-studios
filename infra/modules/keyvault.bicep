// Key Vault for the application secrets (architecture.md §5): role-based access only,
// soft delete and purge protection on; web and jobs may only read secrets.

@description('Azure region of every resource.')
param location string

@description('Prefix of every resource name.')
param prefix string

@description('Environment abbreviation in every resource name: dev or prod.')
param env string

@description('Principal ids of the identities that read secrets (web and jobs).')
param readerPrincipalIds string[]

// Built-in role "Key Vault Secrets User": read secret contents only.
var secretsUserRoleId = '4633458b-17de-408a-b874-0445c86b69e6'

resource vault 'Microsoft.KeyVault/vaults@2023-07-01' = {
  // Vault names are global: a suffix from the resource group keeps them unique.
  name: take('${prefix}-kv-${env}-${uniqueString(resourceGroup().id)}', 24)
  location: location
  properties: {
    tenantId: subscription().tenantId
    sku: {
      family: 'A'
      name: 'standard'
    }
    enableRbacAuthorization: true
    accessPolicies: []
    enableSoftDelete: true
    softDeleteRetentionInDays: 90
    enablePurgeProtection: true
  }
}

resource secretsUser 'Microsoft.Authorization/roleAssignments@2022-04-01' = [
  for principalId in readerPrincipalIds: {
    name: guid(vault.id, principalId, secretsUserRoleId)
    scope: vault
    properties: {
      roleDefinitionId: subscriptionResourceId(
        'Microsoft.Authorization/roleDefinitions',
        secretsUserRoleId
      )
      principalId: principalId
      principalType: 'ServicePrincipal'
    }
  }
]

output vaultName string = vault.name
output vaultUri string = vault.properties.vaultUri
