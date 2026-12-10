// Email through Azure Communication Services: an Email Communication Service with the
// site's own domain (customer managed, verified with DNS records) and the sender `info`,
// and the Communication Services resource the server sends with. The domain can be
// linked only once its records are verified, so the link waits for `linkEmailDomain`
// (research.md "Custom domain and email").

@description('Prefix of every resource name.')
param prefix string

@description('Environment abbreviation in every resource name: dev or prod.')
param env string

@description('Apex domain the email is sent from.')
param domain string

@description('Link the email domain to Communication Services: on only after the domain records are verified, then kept on (off unlinks the domain).')
param linkEmailDomain bool = false

@description('Display name of the sender.')
param senderDisplayName string = 'Wild Canine Studios'

// Communication resources are global (location 'global'); their data stays in the
// United States.
var dataLocation = 'United States'

resource emailService 'Microsoft.Communication/emailServices@2023-04-01' = {
  // 1–63 letters, digits and hyphens.
  name: '${prefix}-email-${env}-${uniqueString(resourceGroup().id)}'
  location: 'global'
  properties: {
    dataLocation: dataLocation
  }

  resource emailDomain 'domains' = {
    name: domain
    location: 'global'
    properties: {
      domainManagement: 'CustomerManaged'
      userEngagementTracking: 'Disabled'
    }

    resource sender 'senderUsernames' = {
      name: 'info'
      properties: {
        username: 'info'
        displayName: senderDisplayName
      }
    }
  }
}

resource communication 'Microsoft.Communication/communicationServices@2023-04-01' = {
  // Globally unique host name: 1–63 letters, digits and hyphens.
  name: '${prefix}-acs-${env}-${uniqueString(resourceGroup().id)}'
  location: 'global'
  properties: {
    dataLocation: dataLocation
    linkedDomains: linkEmailDomain ? [emailService::emailDomain.id] : []
  }
}

output emailServiceName string = emailService.name
output communicationServiceName string = communication.name
