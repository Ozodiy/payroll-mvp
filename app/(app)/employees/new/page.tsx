import EmployeeForm from "../EmployeeForm";
import { createEmployee } from "../actions";

export default function NewEmployeePage() {
  return (
    <div>
      <h1 className="page-title">Yangi xodim</h1>
      <EmployeeForm action={createEmployee} />
    </div>
  );
}
