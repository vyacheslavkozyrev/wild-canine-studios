// Wild Canine Studios on Azure: one resource group, one region (architecture.md §5, §6).
targetScope = 'resourceGroup'

@description('Azure region of every resource.')
param location string

@description('Prefix of every resource name: lowercase letters and digits, starting with a letter; the registry name allows nothing else.')
@minLength(3)
@maxLength(12)
param prefix string

@description('Environment abbreviation in every resource name: dev or prod.')
@allowed(['dev', 'prod'])
param env string

@description('Apex domain of the site.')
param domain string

@description('Link the email domain to Communication Services: off for the first deployment, on once the domain records are verified and in every deployment after that (off unlinks the domain).')
param linkEmailDomain bool = false

@description('Image of the web container, <registry>/web:<tag>: the deploy workflow passes the live image so a redeployment does not change the running revision; empty (the first deployment, by hand) skips the web app and its certificates.')
param webImage string = ''

@description('Revision that keeps all the web traffic: the deploy workflow passes the live revision so an unpromoted staging revision gets none; empty sends it to the latest revision.')
param liveRevision string = ''

@description('Custom domains of web: off for the first deployment; added once the DNS records exist (host names on the app, no certificates); bound in a later deployment and every one after that (managed certificates, SNI), as Azure issues a managed certificate only for a host name already added.')
@allowed(['off', 'added', 'bound'])
param customDomains string = 'off'

@description('Email of the studio\'s Google account, the only one allowed into the admin area (F-08 ADMIN_EMAIL); never in main.bicepparam: deploy-web.sh passes it from the ADMIN_EMAIL repository secret.')
param adminEmail string = ''

@description('Client id of the Google OAuth client of the admin sign-in (F-08 AUTH_GOOGLE_ID); not a secret; empty until the owner sets it in main.bicepparam.')
param authGoogleId string = ''

module monitoring 'modules/monitoring.bicep' = {
  name: 'monitoring'
  params: {
    location: location
    prefix: prefix
    env: env
  }
}

module identities 'modules/identities.bicep' = {
  name: 'identities'
  params: {
    location: location
    prefix: prefix
    env: env
  }
}

module keyVault 'modules/keyvault.bicep' = {
  name: 'keyVault'
  params: {
    location: location
    prefix: prefix
    env: env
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
    env: env
    pullPrincipalId: identities.outputs.webPrincipalId
  }
}

module storage 'modules/storage.bicep' = {
  name: 'storage'
  params: {
    location: location
    prefix: prefix
    env: env
    blobPrincipalIds: [
      identities.outputs.webPrincipalId
      identities.outputs.jobsPrincipalId
    ]
    queuePrincipalId: identities.outputs.jobsPrincipalId
    queueSenderPrincipalId: identities.outputs.webPrincipalId
    domain: domain
  }
}

module cosmos 'modules/cosmos.bicep' = {
  name: 'cosmos'
  params: {
    location: location
    prefix: prefix
    env: env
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
    env: env
    domain: domain
    linkEmailDomain: linkEmailDomain
  }
}

module web 'modules/web.bicep' = {
  name: 'web'
  params: {
    location: location
    prefix: prefix
    env: env
    workspaceName: monitoring.outputs.workspaceName
    identityId: identities.outputs.webId
    identityClientId: identities.outputs.webClientId
    cosmosEndpoint: cosmos.outputs.endpoint
    cosmosDatabase: cosmos.outputs.databaseName
    portfolioBlobEndpoint: storage.outputs.blobEndpoint
    releaseQueueEndpoint: storage.outputs.queueEndpoint
    registryLoginServer: registry.outputs.registryLoginServer
    vaultUri: keyVault.outputs.vaultUri
    domain: domain
    webImage: webImage
    liveRevision: liveRevision
    customDomains: customDomains
    adminEmail: adminEmail
    authGoogleId: authGoogleId
  }
}

module jobs 'modules/jobs.bicep' = {
  name: 'jobs'
  params: {
    location: location
    prefix: prefix
    env: env
    workspaceId: monitoring.outputs.workspaceId
    identityId: identities.outputs.jobsId
    principalId: identities.outputs.jobsPrincipalId
    clientId: identities.outputs.jobsClientId
    vaultUri: keyVault.outputs.vaultUri
    photoAccountName: storage.outputs.accountName
    cosmosEndpoint: cosmos.outputs.endpoint
    cosmosDatabase: cosmos.outputs.databaseName
    blobEndpoint: storage.outputs.blobEndpoint
    queueEndpoint: storage.outputs.queueEndpoint
    siteUrl: web.outputs.siteUrl
  }
}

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
output webAppName string = web.outputs.appName
output webEnvironmentName string = web.outputs.environmentName
output webFqdn string = web.outputs.fqdn
output webStaticIp string = web.outputs.staticIp
output webVerificationId string = web.outputs.verificationId
output jobsAppName string = jobs.outputs.appName
output jobsHostStorageName string = jobs.outputs.hostAccountName
