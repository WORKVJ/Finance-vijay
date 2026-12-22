export const EXPENSE_CATEGORIES = [
  'Food',
  'Groceries',
  'Fuel',
  'Shopping',
  'Travel',
  'Bills',
  'Health',
  'Fun',
  'Family',
  'Other',
]

export const BILL_CATEGORIES = {
  emi: 'EMI',
  loan: 'Loan',
  bill: 'Bill',
  rent: 'Rent',
  insurance: 'Insurance',
  subscription: 'Subscription',
  other: 'Other',
}

export const PAY_METHODS = {
  auto_debit: 'Auto-debit',
  send_to_person: 'Send to a person',
  pay_manually: 'I pay it',
}

export const ACCOUNT_KINDS = {
  bank: 'Bank account',
  wallet: 'Wallet / UPI',
  card: 'Credit card',
  cash: 'Cash',
}

export const ACCOUNT_TYPES = {
  savings: 'Savings',
  salary: 'Salary',
  current: 'Current',
  nre: 'NRE',
  nro: 'NRO',
  other: 'Other',
}

export const DOC_CATEGORIES = {
  identity: 'ID proof',
  bank: 'Bank',
  loan: 'Loan / EMI',
  insurance: 'Insurance',
  tax: 'Tax',
  salary: 'Salary',
  property: 'Property',
  vehicle: 'Vehicle',
  medical: 'Medical',
  other: 'Other',
}

/* The income split. Categorical slots 1-3, defined in styles.css for light and dark. */
export const PLAN_COLORS = {
  fixed: 'var(--series-1)',
  spending: 'var(--series-2)',
  savings: 'var(--series-3)',
}
