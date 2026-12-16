// Blob Storage for photos and signed releases (architecture.md §4): every container
// private, account keys off, blob and container soft delete as the gallery backup.

@description('Azure region of every resource.')
param location string

@description('Prefix of every resource name.')
param prefix string

@description('Environment abbreviation in every resource name: dev or prod.')
param env string

@description('Principal ids of the identities that read and write blobs (web and jobs).')
param blobPrincipalIds string[]

@description('Principal id of the identity that uses queues (jobs).')
param queuePrincipalId string

@description('Principal id of the identity that only sends queue messages (web: the signed copy of the release, F-15).')
param queueSenderPrincipalId string

@description('Apex domain of the site: the origin the browser uploads photos from (F-17 AC-028); www is allowed beside it.')
param domain string

@description('Days a deleted blob or container is kept before it is gone (research.md: 7).')
@minValue(1)
@maxValue(365)
param softDeleteDays int = 7

// Built-in role "Storage Blob Data Contributor": read, write and delete blobs; it also
// grants generateUserDelegationKey, so no Storage Blob Delegator role is needed for
// user-delegation SAS. The Functions host has its own account and roles (jobs.bicep).
var blobContributorRoleId = 'ba92f5b4-2d11-453d-a403-e96b0029c9fe'
// Built-in role "Storage Queue Data Contributor": read, write and delete queue messages.
var queueContributorRoleId = '974c5e8b-45b9-4653-ba55-5f855dd0fb88'

// Built-in role "Storage Queue Data Message Sender": send messages, nothing else.
var queueSenderRoleId = 'c6a89b2d-59bc-44d0-9896-0f6e12d7b80a'
// The signed-copy queue (F-15 AC-024) and the queue the Functions host moves a message
// to after maxDequeueCount failed tries (host.json); the host's default name is <queue>-poison.
var queueNames = [
  'release-copies'
  'release-copies-poison'
  // The photo preview queue (F-17 AC-028) and its poison queue, as above.
  'photo-previews'
  'photo-previews-poison'
  // The delivery zip queue (F-20 AC-034) and its poison queue, as above.
  'delivery-zip'
  'delivery-zip-poison'
]

var containerNames = [
  'originals'
  'previews'
  'deliveries'
  'portfolio'
  'agreements'
]

resource account 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  // Account names are global, 3–24 lowercase letters and digits: no hyphen.
  name: take('${prefix}st${env}${uniqueString(resourceGroup().id)}', 24)
  location: location
  kind: 'StorageV2'
  sku: {
    name: 'Standard_LRS'
  }
  properties: {
    accessTier: 'Hot'
    allowBlobPublicAccess: false
    allowSharedKeyAccess: false
    defaultToOAuthAuthentication: true
    supportsHttpsTrafficOnly: true
    minimumTlsVersion: 'TLS1_2'
  }

  // Child resources nested: the blob service and its containers belong to this account only.
  resource blobService 'blobServices' = {
    name: 'default'
    properties: {
      // The browser puts blocks straight into originals with a user-delegation SAS (F-17 AC-028):
      // the site's own origin only, the block-upload methods and headers, a short max age.
      cors: {
        corsRules: [
          {
            allowedOrigins: ['https://${domain}', 'https://www.${domain}']
            allowedMethods: ['PUT', 'OPTIONS']
            allowedHeaders: [
              'content-type'
              'x-ms-blob-content-type'
              'x-ms-blob-type'
              'x-ms-version'
              'x-ms-date'
              'x-ms-client-request-id'
            ]
            exposedHeaders: ['etag', 'x-ms-request-id']
            maxAgeInSeconds: 600
          }
        ]
      }
      deleteRetentionPolicy: {
        enabled: true
        days: softDeleteDays
      }
      containerDeleteRetentionPolicy: {
        enabled: true
        days: softDeleteDays
      }
    }

    resource containers 'containers' = [
      for name in containerNames: {
        name: name
        properties: {
          publicAccess: 'None'
        }
      }
    ]
  }
}

resource queueService 'Microsoft.Storage/storageAccounts/queueServices@2023-05-01' = {
  parent: account
  name: 'default'

  resource queues 'queues' = [
    for name in queueNames: {
      name: name
    }
  ]
}

resource blobContributor 'Microsoft.Authorization/roleAssignments@2022-04-01' = [
  for principalId in blobPrincipalIds: {
    name: guid(account.id, principalId, blobContributorRoleId)
    scope: account
    properties: {
      roleDefinitionId: subscriptionResourceId(
        'Microsoft.Authorization/roleDefinitions',
        blobContributorRoleId
      )
      principalId: principalId
      principalType: 'ServicePrincipal'
    }
  }
]

resource queueContributor 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(account.id, queuePrincipalId, queueContributorRoleId)
  scope: account
  properties: {
    roleDefinitionId: subscriptionResourceId(
      'Microsoft.Authorization/roleDefinitions',
      queueContributorRoleId
    )
    principalId: queuePrincipalId
    principalType: 'ServicePrincipal'
  }
}

resource queueSender 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(account.id, queueSenderPrincipalId, queueSenderRoleId)
  scope: account
  properties: {
    roleDefinitionId: subscriptionResourceId(
      'Microsoft.Authorization/roleDefinitions',
      queueSenderRoleId
    )
    principalId: queueSenderPrincipalId
    principalType: 'ServicePrincipal'
  }
}

output accountName string = account.name
output blobEndpoint string = account.properties.primaryEndpoints.blob
output queueEndpoint string = account.properties.primaryEndpoints.queue
