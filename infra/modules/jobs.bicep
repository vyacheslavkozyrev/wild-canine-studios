// Functions app for jobs on Flex Consumption (architecture.md §5), all by the jobs identity;
// its own host storage, so the photo account never grants Storage Blob Data Owner.

@description('Azure region of every resource.')
param location string

@description('Prefix of every resource name.')
param prefix string

@description('Environment abbreviation in every resource name: dev or prod.')
param env string

@description('Resource id of the Log Analytics workspace that receives the logs.')
param workspaceId string

@description('Resource id of the jobs identity.')
param identityId string

@description('Principal id of the jobs identity.')
param principalId string

@description('Client id of the jobs identity.')
param clientId string

@description('Key Vault URI, ending with a slash.')
param vaultUri string

@description('Name of the photo storage account the jobs read and write.')
param photoAccountName string

@description('Cosmos DB endpoint the delivery reads the booking and the release from.')
param cosmosEndpoint string

@description('Name of the Cosmos DB database.')
param cosmosDatabase string

@description('Blob endpoint of the photo storage account: the agreements container the signed copies are written to (F-15).')
param blobEndpoint string

@description('Queue endpoint of the photo storage account: the release-copies queue the trigger reads (F-15 AC-024).')
param queueEndpoint string

@description('Address of the site: the origin of the links in the lifecycle emails (F-21), the same value as SITE_URL of web.')
param siteUrl string

@description('Schedule of the daily gallery lifecycle timer, an NCRONTAB expression in UTC (F-21 AC-051).')
param galleryLifecycleSchedule string = '0 0 3 * * *'

// Built-in role "Storage Blob Data Owner": host containers and leases; host account only.
var blobOwnerRoleId = 'b7e6dc6d-f1e8-4753-8033-0f276bb0955b'
// Built-in role "Storage Queue Data Contributor": host queues (blob triggers, retries).
var queueContributorRoleId = '974c5e8b-45b9-4653-ba55-5f855dd0fb88'
// Built-in role "Storage Table Data Contributor": host state tables.
var tableContributorRoleId = '0a9a7e1f-b9d0-4cc4-a60d-0319b160aaa3'
// Built-in role "Monitoring Metrics Publisher": send telemetry with Entra ID (local auth off).
var metricsPublisherRoleId = '3913510d-42f4-4e42-8a64-420c390055eb'
var hostRoleIds = [blobOwnerRoleId, queueContributorRoleId, tableContributorRoleId]
var deploymentContainer = 'deployments'

resource hostAccount 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  // Account names are global, 3–24 lowercase letters and digits: no hyphen.
  name: take('${prefix}fn${env}${uniqueString(resourceGroup().id)}', 24)
  location: location
  kind: 'StorageV2'
  sku: {
    name: 'Standard_LRS'
  }
  properties: {
    allowBlobPublicAccess: false
    allowSharedKeyAccess: false
    defaultToOAuthAuthentication: true
    supportsHttpsTrafficOnly: true
    minimumTlsVersion: 'TLS1_2'
  }

  resource blobService 'blobServices' = {
    name: 'default'

    resource deployments 'containers' = {
      name: deploymentContainer
      properties: {
        publicAccess: 'None'
      }
    }
  }
}

resource hostRoles 'Microsoft.Authorization/roleAssignments@2022-04-01' = [
  for roleId in hostRoleIds: {
    name: guid(hostAccount.id, principalId, roleId)
    scope: hostAccount
    properties: {
      roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roleId)
      principalId: principalId
      principalType: 'ServicePrincipal'
    }
  }
]

resource insights 'Microsoft.Insights/components@2020-02-02' = {
  name: '${prefix}-appi-jobs-${env}'
  location: location
  kind: 'web'
  properties: {
    Application_Type: 'web'
    WorkspaceResourceId: workspaceId
    DisableLocalAuth: true
  }
}

resource metricsPublisher 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(insights.id, principalId, metricsPublisherRoleId)
  scope: insights
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', metricsPublisherRoleId)
    principalId: principalId
    principalType: 'ServicePrincipal'
  }
}

resource plan 'Microsoft.Web/serverfarms@2024-04-01' = {
  name: '${prefix}-plan-jobs-${env}'
  location: location
  kind: 'functionapp'
  sku: {
    name: 'FC1'
    tier: 'FlexConsumption'
  }
  properties: {
    reserved: true
  }
}

resource app 'Microsoft.Web/sites@2024-04-01' = {
  name: '${prefix}-jobs-${env}'
  location: location
  kind: 'functionapp,linux'
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${identityId}': {}
    }
  }
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    keyVaultReferenceIdentity: identityId
    siteConfig: {
      minTlsVersion: '1.2'
      ftpsState: 'Disabled'
      // Host storage by identity: no AzureWebJobsStorage connection string or account key.
      appSettings: [
        { name: 'AzureWebJobsStorage__accountName', value: hostAccount.name }
        { name: 'AzureWebJobsStorage__credential', value: 'managedidentity' }
        { name: 'AzureWebJobsStorage__clientId', value: clientId }
        { name: 'APPLICATIONINSIGHTS_CONNECTION_STRING', value: insights.properties.ConnectionString }
        { name: 'APPLICATIONINSIGHTS_AUTHENTICATION_STRING', value: 'ClientId=${clientId};Authorization=AAD' }
        { name: 'STORAGE_ACCOUNT_NAME', value: photoAccountName }
        // Signed copy of the release (F-15 AC-024): the queue trigger's connection by identity
        // (setting prefix RELEASE_QUEUE), the Cosmos database and the agreements container.
        { name: 'RELEASE_QUEUE__queueServiceUri', value: queueEndpoint }
        { name: 'RELEASE_QUEUE__credential', value: 'managedidentity' }
        { name: 'RELEASE_QUEUE__clientId', value: clientId }
        { name: 'COSMOS_ENDPOINT', value: cosmosEndpoint }
        { name: 'COSMOS_DATABASE', value: cosmosDatabase }
        { name: 'AZURE_CLIENT_ID', value: clientId }
        { name: 'AGREEMENTS_BLOB_ENDPOINT', value: blobEndpoint }
        // Photo previews (F-17 AC-028): the queue trigger's connection by identity (setting prefix
        // PHOTOS_QUEUE) and the blob endpoint the originals are read from and the previews written to.
        { name: 'PHOTOS_QUEUE__queueServiceUri', value: queueEndpoint }
        { name: 'PHOTOS_QUEUE__credential', value: 'managedidentity' }
        { name: 'PHOTOS_QUEUE__clientId', value: clientId }
        { name: 'PHOTOS_BLOB_ENDPOINT', value: blobEndpoint }
        // Delivery zip (F-20 AC-034): the queue trigger's connection by identity (setting prefix
        // DELIVERY_QUEUE); the zip is read from originals and written to deliveries through
        // PHOTOS_BLOB_ENDPOINT.
        { name: 'DELIVERY_QUEUE__queueServiceUri', value: queueEndpoint }
        { name: 'DELIVERY_QUEUE__credential', value: 'managedidentity' }
        { name: 'DELIVERY_QUEUE__clientId', value: clientId }
        // Gallery lifecycle (F-21 AC-051): the daily timer's schedule (UTC), the origin of the links in
        // its emails and the secret that derives the gallery link tokens (the same value as web).
        // Deleting originals, previews and deliveries needs no new role: the jobs identity holds
        // Storage Blob Data Contributor on the photo account (storage.bicep), which includes delete.
        { name: 'GALLERY_LIFECYCLE_SCHEDULE', value: galleryLifecycleSchedule }
        { name: 'SITE_URL', value: siteUrl }
        { name: 'GALLERY_COOKIE_SECRET', value: '@Microsoft.KeyVault(SecretUri=${vaultUri}secrets/gallery-cookie-secret)' }
        // Secrets as Key Vault references read by the jobs identity; never values.
        { name: 'EMAIL_CONNECTION', value: '@Microsoft.KeyVault(SecretUri=${vaultUri}secrets/email-connection)' }
      ]
    }
    functionAppConfig: {
      deployment: {
        storage: {
          type: 'blobContainer'
          value: '${hostAccount.properties.primaryEndpoints.blob}${deploymentContainer}'
          authentication: {
            type: 'UserAssignedIdentity'
            userAssignedIdentityResourceId: identityId
          }
        }
      }
      scaleAndConcurrency: {
        maximumInstanceCount: 40
        instanceMemoryMB: 2048
      }
      runtime: {
        name: 'node'
        version: '24'
      }
    }
  }
  dependsOn: [hostRoles, metricsPublisher, hostAccount::blobService::deployments]

  // Deployment by identity only: no basic (user name and password) credentials on SCM or FTP.
  resource scmCredentials 'basicPublishingCredentialsPolicies' = {
    name: 'scm'
    properties: {
      allow: false
    }
  }

  resource ftpCredentials 'basicPublishingCredentialsPolicies' = {
    name: 'ftp'
    properties: {
      allow: false
    }
  }
}

output appName string = app.name
output hostAccountName string = hostAccount.name
