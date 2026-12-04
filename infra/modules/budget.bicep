// Monthly cost budget of the resource group (architecture.md cost estimate, idea decision 24):
// email alerts at 80% and 100% of actual spend and at 100% of forecast spend.
// Budgets have no location.

@description('Prefix of every resource name.')
param prefix string

@description('Address that receives the budget alerts.')
param alertEmail string

@description('Budget amount in US dollars a month.')
param amount int = 50

@description('First day of the budget period, yyyy-MM-01: fixed, as Azure does not let an existing budget change its start date.')
param startDate string

resource budget 'Microsoft.Consumption/budgets@2023-11-01' = {
  name: '${prefix}-budget'
  properties: {
    amount: amount
    category: 'Cost'
    timeGrain: 'Monthly'
    timePeriod: {
      startDate: startDate
    }
    notifications: {
      actual80: {
        enabled: true
        operator: 'GreaterThanOrEqualTo'
        threshold: 80
        thresholdType: 'Actual'
        contactEmails: [alertEmail]
      }
      actual100: {
        enabled: true
        operator: 'GreaterThanOrEqualTo'
        threshold: 100
        thresholdType: 'Actual'
        contactEmails: [alertEmail]
      }
      forecast100: {
        enabled: true
        operator: 'GreaterThanOrEqualTo'
        threshold: 100
        thresholdType: 'Forecasted'
        contactEmails: [alertEmail]
      }
    }
  }
}

output budgetName string = budget.name
