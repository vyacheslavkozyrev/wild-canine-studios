// Container Apps for web (architecture.md §5): a Consumption environment logging to the
// workspace and one small app, pulled and configured through the web identity only.

@description('Azure region of every resource.')
param location string

@description('Prefix of every resource name.')
param prefix string

@description('Environment abbreviation in every resource name: dev or prod.')
param env string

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

@description('Blob endpoint of the photo storage account (F-10): the portfolio container, read and written with the web identity.')
param portfolioBlobEndpoint string

@description('Queue endpoint of the photo storage account (F-15 AC-024): the app sends the signed-copy messages to it with the web identity.')
param releaseQueueEndpoint string

@description('Apex domain of the site; www is bound beside it.')
param domain string

@description('Image of the web container; empty (first deployment) skips the app and its certificates.')
param webImage string

@description('Revision that keeps all the traffic; empty sends it to the latest revision.')
param liveRevision string

@description('Custom domain state: off, added (host names without certificates) or bound (managed certificates, SNI).')
@allowed(['off', 'added', 'bound'])
param customDomains string

@description('Email of the studio\'s Google account, the only one allowed into the admin area (F-08); never committed.')
param adminEmail string

@description('Client id of the Google OAuth client of the admin sign-in (F-08); not a secret, empty until the owner sets it.')
param authGoogleId string

// Secrets the later features read, as Key Vault references (AC-034); never values.
var secretNames = [
  'stripe-secret-key'
  'stripe-webhook-secret'
  'email-connection'
  'auth-secret'
  'auth-google-secret'
  'gallery-cookie-secret'
]
var port = 3000
var deployed = !empty(webImage)
// The address the Google sign-in comes back to (F-08 AUTH_URL): the apex once its certificate
// is bound, before that the app's own address, the only one with a valid certificate.
var siteUrl = customDomains == 'bound'
  ? 'https://${domain}'
  : 'https://${prefix}-web-${env}.${environment.properties.defaultDomain}'
var hosts = [
  { name: domain, validation: 'HTTP', cert: 'apex' }
  { name: 'www.${domain}', validation: 'CNAME', cert: 'www' }
]

resource workspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' existing = {
  name: workspaceName
}

resource environment 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: '${prefix}-env-${env}'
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
    name: '${prefix}-cert-${host.cert}-${env}'
    location: location
    properties: {
      subjectName: host.name
      domainControlValidation: host.validation
    }
  }
]

resource app 'Microsoft.App/containerApps@2024-03-01' = if (deployed) {
  name: '${prefix}-web-${env}'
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
            // Admin sign-in (F-08 AC-046): the allow-list and client id as settings, the two
            // secrets as Key Vault references, and the site's address.
            { name: 'ADMIN_EMAIL', value: adminEmail }
            { name: 'AUTH_GOOGLE_ID', value: authGoogleId }
            { name: 'AUTH_SECRET', secretRef: 'auth-secret' }
            { name: 'AUTH_GOOGLE_SECRET', secretRef: 'auth-google-secret' }
            { name: 'AUTH_URL', value: siteUrl }
            // Portfolio images (F-10 AC-037): Blob Storage with the managed identity, no key.
            { name: 'PORTFOLIO_BLOB_ENDPOINT', value: portfolioBlobEndpoint }
            // Signed copy of the release (F-15 AC-024): the queue it sends to, and the agreements
            // container behind the SAS links; the same account, the web identity, no key.
            { name: 'RELEASE_QUEUE_ENDPOINT', value: releaseQueueEndpoint }
            { name: 'RELEASE_QUEUE_NAME', value: 'release-copies' }
            { name: 'AGREEMENTS_BLOB_ENDPOINT', value: portfolioBlobEndpoint }
            // Session photos (F-17 AC-028): originals and previews in Blob Storage, the preview queue,
            // all with the managed identity; the queue name is the code's default, photo-previews.
            { name: 'PHOTOS_BLOB_ENDPOINT', value: portfolioBlobEndpoint }
            { name: 'PHOTOS_QUEUE_ENDPOINT', value: releaseQueueEndpoint }
            // Delivery (F-20 AC-034): the zip queue the web app sends to (name is the code's
            // default, delivery-zip); the zip and the originals use PHOTOS_BLOB_ENDPOINT.
            { name: 'DELIVERY_QUEUE_ENDPOINT', value: releaseQueueEndpoint }
            // Deposit payment (F-16): the two Stripe secrets as Key Vault references (values
            // entered by the owner in the runbook) and the public origin of the pay link.
            { name: 'STRIPE_SECRET_KEY', secretRef: 'stripe-secret-key' }
            { name: 'STRIPE_WEBHOOK_SECRET', secretRef: 'stripe-webhook-secret' }
            { name: 'SITE_URL', value: siteUrl }
            // Client gallery (F-18 AC-042): signs the unlocked cookie and derives the link tokens; a Key Vault reference.
            { name: 'GALLERY_COOKIE_SECRET', secretRef: 'gallery-cookie-secret' }
            // Email sending (F-09, F-14 to F-22): the web app sends the receipt, approval and review emails; a Key Vault reference.
            { name: 'EMAIL_CONNECTION', secretRef: 'email-connection' }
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

output siteUrl string = siteUrl
output appName string = deployed ? app.name : ''
output environmentName string = environment.name
output fqdn string = app.?properties.configuration.ingress.fqdn ?? ''
output staticIp string = environment.properties.staticIp
output verificationId string = app.?properties.customDomainVerificationId ?? ''
