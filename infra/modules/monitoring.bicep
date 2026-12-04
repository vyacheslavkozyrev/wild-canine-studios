// Log Analytics for web and jobs within the free allowance (architecture.md decision 26).

@description('Azure region of every resource.')
param location string

@description('Prefix of every resource name.')
param prefix string

resource workspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: '${prefix}-logs'
  location: location
  properties: {
    sku: {
      name: 'PerGB2018'
    }
    retentionInDays: 30
    workspaceCapping: {
      dailyQuotaGb: json('0.15')
    }
  }
}

output workspaceId string = workspace.id
output workspaceName string = workspace.name
