// Cosmos DB for NoSQL on the free tier (architecture.md decision 20): throughput capped
// at the free 1000 RU/s, keys off, two free periodic backup copies; web and jobs reach
// the data with their managed identities only.

@description('Azure region of every resource.')
param location string

@description('Prefix of every resource name.')
param prefix string

@description('Environment abbreviation in every resource name: dev or prod.')
param env string

@description('Principal ids of the identities that read and write data (web and jobs).')
param dataPrincipalIds string[]

@description('Name of the SQL database.')
param databaseName string = 'wcs'

// The free tier covers 1000 RU/s; the account limit keeps throughput from ever exceeding it.
var freeThroughput = 1000
// The containers of F-33 D1 and D2, one per entity group; none has throughput of its own,
// so all share the database's. The ids and keys equal COSMOS_CONTAINERS in the server package.
var containers = [
  { id: 'content', partitionKey: '/type' }
  { id: 'portfolio', partitionKey: '/id' }
  { id: 'services', partitionKey: '/type' }
  { id: 'bookings', partitionKey: '/type' }
  { id: 'referrers', partitionKey: '/type' }
  { id: 'settings', partitionKey: '/type' }
  { id: 'holidays', partitionKey: '/type' }
]
// Built-in data-plane role "Cosmos DB Built-in Data Contributor": read and write items,
// no account management and no keys.
var dataContributorRoleId = '00000000-0000-0000-0000-000000000002'

resource account 'Microsoft.DocumentDB/databaseAccounts@2024-11-15' = {
  // Account names are global, 3–44 lowercase letters, digits and hyphens.
  name: take('${prefix}-cosmos-${env}-${uniqueString(resourceGroup().id)}', 44)
  location: location
  kind: 'GlobalDocumentDB'
  properties: {
    databaseAccountOfferType: 'Standard'
    locations: [
      {
        locationName: location
        failoverPriority: 0
        isZoneRedundant: false
      }
    ]
    consistencyPolicy: {
      defaultConsistencyLevel: 'Session'
    }
    enableFreeTier: true
    capacity: {
      totalThroughputLimit: freeThroughput
    }
    disableLocalAuth: true
    // 24-hour interval and 48-hour retention: exactly the two free copies (research.md).
    backupPolicy: {
      type: 'Periodic'
      periodicModeProperties: {
        backupIntervalInMinutes: 1440
        backupRetentionIntervalInHours: 48
        backupStorageRedundancy: 'Geo'
      }
    }
  }

  resource database 'sqlDatabases' = {
    name: databaseName
    properties: {
      resource: {
        id: databaseName
      }
      options: {
        throughput: freeThroughput
      }
    }
  }
}

resource container 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-11-15' = [
  for each in containers: {
    parent: account::database
    name: each.id
    properties: {
      resource: {
        id: each.id
        partitionKey: {
          paths: [each.partitionKey]
          kind: 'Hash'
        }
      }
    }
  }
]

resource dataContributor 'Microsoft.DocumentDB/databaseAccounts/sqlRoleAssignments@2024-11-15' = [
  for principalId in dataPrincipalIds: {
    parent: account
    name: guid(account.id, principalId, dataContributorRoleId)
    properties: {
      roleDefinitionId: '${account.id}/sqlRoleDefinitions/${dataContributorRoleId}'
      principalId: principalId
      scope: account.id
    }
  }
]

output endpoint string = account.properties.documentEndpoint
output databaseName string = account::database.name
