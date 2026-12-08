export const employeeTextFields = [
  { key: 'sex', label: 'Sex', headers: ['sex', 'gender'], maxLength: 30 },
  { key: 'bank', label: 'Bank', headers: ['bank'], maxLength: 180 },
  { key: 'branch', label: 'Branch', headers: ['branch'], maxLength: 180 },
  { key: 'accountNo', label: 'Account No.', headers: ['accountno', 'accountnumber'], maxLength: 80 }
];

export const employeeAmountFields = [
  { key: 'basicSalary', label: 'Basic Salary', headers: ['basicsalary'] },
  { key: 'bra1', label: 'BRA 1', headers: ['bra1'] },
  { key: 'bra2', label: 'BRA 2', headers: ['bra2'] },
  { key: 'salaryArrears', label: 'Salary Arrears', headers: ['salaryarrears'] },
  { key: 'balanceLeave', label: 'Balance Leave', headers: ['balanceleave'] },
  { key: 'total', label: 'Total', headers: ['total'] },
  { key: 'noPayDeductions', label: 'No Pay Deductions', headers: ['nopaydeductions'] },
  { key: 'late', label: 'Late', headers: ['late'] },
  { key: 'totalForEpf', label: 'Total For E.P.F', headers: ['totalforepf'] },
  { key: 'normalOtAmount', label: 'Normal O.T Amount', headers: ['normalotamount'] },
  { key: 'doubleOtAmount', label: 'Double O.T Amount', headers: ['doubleotamount'] },
  { key: 'grossPay', label: 'Gross Pay', headers: ['grosspay'] },
  { key: 'epf8', label: 'E.P.F 8%', headers: ['epf8'] },
  { key: 'salaryAdvance', label: 'Salary Advance', headers: ['salaryadvance'] },
  { key: 'festivalAdvance', label: 'Festival Advance', headers: ['festivaladvance'] },
  { key: 'payeTax', label: 'Paye Tax', headers: ['payetax'] },
  { key: 'phoneBill', label: 'Phone Bill', headers: ['phonebill'] },
  { key: 'deathDonation', label: 'Death Donation', headers: ['deathdonation'] },
  { key: 'stampDuty', label: 'Stamp Duty', headers: ['stampduty'] },
  { key: 'personalLoan', label: 'Personal Loan', headers: ['personalloan'] },
  { key: 'otherDeduction', label: 'Other Deduction (Meal) / Staff Purchasing', headers: ['otherdeductionmealstaffpurchasing'] },
  { key: 'totalDeductions', label: 'Total Deductions', headers: ['totaldeductions'] },
  { key: 'balancePay', label: 'Balance Pay', headers: ['balancepay'] },
  { key: 'etf3', label: 'E.T.F 3%', headers: ['etf3'] },
  { key: 'epf12', label: 'E.P.F 12%', headers: ['epf12'] },
  { key: 'epf20', label: 'E.P.F 20%', headers: ['epf20'] },
  { key: 'attendance', label: 'Attendance', headers: ['attendance'] },
  { key: 'grooming', label: 'Grooming', headers: ['grooming'] },
  { key: 'holidayExtraHr', label: 'Holiday / Extra Hr', headers: ['holidayextrahr'] },
  { key: 'meal', label: 'Meal', headers: ['meal'] },
  { key: 'travelling', label: 'Travelling', headers: ['travelling'] },
  { key: 'fuelAllowance', label: 'Fuel Allowance', headers: ['fuelallowance'] },
  { key: 'special', label: 'Special', headers: ['special'] },
  { key: 'nightAllowance', label: 'Night Allowance', headers: ['nightallowance'] },
  { key: 'totalAllowances', label: 'Total Allowances', headers: ['totalallowances'] },
  { key: 'bankTransferAmount', label: 'Bank Transfer Amount', headers: ['banktransferamount'] }
];

export const employeeQuantityFields = [
  { key: 'arrearsDays', label: 'Arrears Days', headers: ['arrearsdays'] },
  { key: 'balanceLeaveDays', label: 'Balance Leave Days', headers: ['balanceleavedays'] },
  { key: 'noPayDays', label: 'No Pay Days', headers: ['nopaydays'] },
  { key: 'lateMinute', label: 'Late Minute', headers: ['lateminute'] },
  { key: 'normalOtHours', label: 'Normal OT Hours', headers: ['normalothours'] },
  { key: 'doubleOtHours', label: 'Double OT Hours', headers: ['doubleothours'] }
];

const employeeIdentityFields = [
  { key: 'employeeNo', label: 'No.', headers: ['no', 'employeeno'], type: 'text', maxLength: 40 },
  { key: 'epfNo', label: 'EPF No.', headers: ['epfno'], type: 'text', maxLength: 40 },
  { key: 'location', label: 'Location', headers: ['location'], type: 'text', maxLength: 120 },
  { key: 'costCentre', label: 'Cost Centre', headers: ['costcentre', 'costcenter'], type: 'text', maxLength: 120 },
  { key: 'name', label: 'Name', headers: ['name'], type: 'text', maxLength: 180 },
  { key: 'sex', label: 'Sex', headers: ['sex', 'gender'], type: 'text', maxLength: 30 },
  { key: 'designation', label: 'Designation', headers: ['designation'], type: 'text', maxLength: 180 }
];

const rosterFieldMap = new Map([
  ...employeeIdentityFields.map((field) => [field.key, field]),
  ...employeeAmountFields.map((field) => [field.key, { ...field, type: 'amount' }]),
  ...employeeQuantityFields.map((field) => [field.key, { ...field, type: 'quantity' }]),
  ...employeeTextFields.map((field) => [field.key, { ...field, type: 'text' }])
]);

export const employeeRosterFields = [
  'employeeNo', 'epfNo', 'location', 'costCentre', 'name', 'sex', 'designation', 'basicSalary', 'bra1', 'bra2',
  'arrearsDays', 'salaryArrears', 'balanceLeaveDays', 'balanceLeave', 'total', 'noPayDays', 'noPayDeductions',
  'lateMinute', 'late', 'totalForEpf', 'normalOtHours', 'normalOtAmount', 'doubleOtHours', 'doubleOtAmount',
  'grossPay', 'epf8', 'salaryAdvance', 'festivalAdvance', 'payeTax', 'phoneBill', 'deathDonation', 'stampDuty',
  'personalLoan', 'otherDeduction', 'totalDeductions', 'balancePay', 'etf3', 'epf12', 'epf20', 'attendance',
  'grooming', 'holidayExtraHr', 'meal', 'travelling', 'fuelAllowance', 'special', 'nightAllowance', 'totalAllowances',
  'bankTransferAmount', 'bank', 'branch', 'accountNo'
].map((key) => rosterFieldMap.get(key));
