import EmployeeSalary from '../models/EmployeeSalary.js';
import { employeeAmountFields, employeeQuantityFields } from './employeeFields.js';

const salaryFieldKeys = [...employeeAmountFields, ...employeeQuantityFields].map(({ key }) => key);

export async function overlayEmployeeSalaryPeriod(employees, year, month, type = 'actual') {
  if (!employees.length) return employees;
  const employeeIds = employees.map(({ _id }) => _id);
  const salaryRows = await EmployeeSalary.find({ employee: { $in: employeeIds }, year, month }).lean();
  const byEmployee = new Map(salaryRows.map((row) => [String(row.employee), row]));
  const now = new Date();
  const useLegacyValues = type === 'actual' && year === now.getFullYear() && month === now.getMonth() + 1;

  return employees.map((employee) => {
    const salary = byEmployee.get(String(employee._id));
    const fallback = useLegacyValues ? employee : {};
    return {
      ...employee,
      ...Object.fromEntries(salaryFieldKeys.map((key) => [key, type === 'accrual'
        ? (salary?.accrual?.[key] ?? null)
        : (salary ? (salary[key] ?? null) : (fallback[key] ?? null))]))
    };
  });
}

export { salaryFieldKeys };
