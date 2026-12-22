import EmployeeForm from "../EmployeeForm";
import { createEmployee } from "../actions";

export default function NewEmployeePage() {
  return (
    <div>
      <h1 className="mb-4 text-2xl font-semibold">New employee</h1>
      <EmployeeForm action={createEmployee} />
    </div>
  );
}
