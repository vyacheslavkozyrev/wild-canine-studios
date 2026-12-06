// Container Apps for web (architecture.md §5): a Consumption environment logging to the
// workspace and one small app, pulled and configured through the web identity only.

@description('Azure region of every resource.')
param location string

@description('Prefix of every resource name.')
param prefix string

@description('Name of the Log Analytics workspace that receives the environment logs.')
param workspaceName string

@description('Resource id of the web identity.')
param identityId string

@description('Login server of the Container Registry.')
param registryLoginServer string

@description('Key Vault URI, ending with a slash.')
param vaultUri string

@description('Client id of the web identity, which signs in to Cosmos DB.')
param identityClientId string

@description('Cosmos DB endpoint.')
param cosmosEndpoint string

@description('Name of the Cosmos DB database.')
param cosmosDatabase string

@description('Apex domain of the site; www is bound beside it.')
param domain string

@description('Image of the web container; empty (first deployment) skips the app and its certificates.')
param webImage string

@description('Revision that keeps all the traffic; empty sends it to the latest revision.')
param liveRevision string

@description('Custom domain state: off, added (host names without certificates) or bound (managed certificates, SNI).')
@allowed(['off', 'added', 'bound'])
param customDomains string

// Secrets the later features read, as Key Vault references (AC-034); never values.
var secretNames = [
  'stripe-secret-key'
  'stripe-webhook-secret'
  'email-connection'
  'auth-secret'
]
var port = 3000
var deployed = !empty(webImage)
var hosts = [
  { name: domain, validation: 'HTTP', cert: 'apex' }
  { name: 'www.${domain}', validation: 'CNAME', cert: 'www' }
]

resource workspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' existing = {
  name: workspaceName
}

resource environment 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: '${prefix}-env'
  location: location
  properties: {
    appLogsConfiguration: {
      destination: 'log-analytics'
      logAnalyticsConfiguration: {
        customerId: workspace.properties.customerId
        sharedKey: workspace.listKeys().primarySharedKey
      }
    }
  }
}

// Azure issues a managed certificate only for a host name already on the app ('added').
resource certificates 'Microsoft.App/managedEnvironments/managedCertificates@2024-03-01' = [
  for host in hosts: if (deployed && customDomains == 'bound') {
    parent: environment
    name: '${prefix}-cert-${host.cert}'
    location: location
    properties: {
      subjectName: host.name
      domainControlValidation: host.validation
    }
  }
]

resource app 'Microsoft.App/containerApps@2024-03-01' = if (deployed) {
  name: '${prefix}-web'
  location: location
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${identityId}': {}
    }
  }
  properties: {
    managedEnvironmentId: environment.id
    configuration: {
      activeRevisionsMode: 'Multiple'
      maxInactiveRevisions: 5
      registries: [{ server: registryLoginServer, identity: identityId }]
      secrets: [
        for name in secretNames: {
          name: name
          keyVaultUrl: '${vaultUri}secrets/${name}'
          identity: identityId
        }
      ]
      ingress: {
        external: true
        targetPort: port
        allowInsecure: false
        transport: 'auto'
        traffic: empty(liveRevision)
          ? [{ latestRevision: true, weight: 100 }]
          : [{ revisionName: liveRevision, weight: 100 }]
        customDomains: [
          for (host, i) in (customDomains == 'off' ? [] : hosts): customDomains == 'bound'
            ? { name: host.name, bindingType: 'SniEnabled', certificateId: certificates[i].id }
            : { name: host.name, bindingType: 'Disabled' }
        ]
      }
    }
    template: {
      containers: [
        {
          name: 'web'
          image: webImage
          resources: { cpu: json('0.25'), memory: '0.5Gi' }
          env: [
            { name: 'PORT', value: string(port) }
            { name: 'HOSTNAME', value: '0.0.0.0' }
            // Cosmos DB with the managed identity (F-07 AC-029); keys are off, so no COSMOS_KEY.
            { name: 'COSMOS_ENDPOINT', value: cosmosEndpoint }
            { name: 'COSMOS_DATABASE', value: cosmosDatabase }
            { name: 'AZURE_CLIENT_ID', value: identityClientId }
          ]
          probes: [
            for type in ['Liveness', 'Readiness']: {
              type: type
              httpGet: { path: '/api/health', port: port }
            }
          ]
        }
      ]
      scale: { minReplicas: 1, maxReplicas: 1 }
    }
  }
}

output appName string = deployed ? app.name : ''
output environmentName string = environment.name
output fqdn string = app.?properties.configuration.ingress.fqdn ?? ''
output staticIp string = environment.properties.staticIp
output verificationId string = app.?properties.customDomainVerificationId ?? ''
