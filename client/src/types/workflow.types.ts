export type RequestType = 'Leave' | 'Work From Home' | 'Expense Claim';
export type ApproverType = 'ReportingManager' | 'Role';
export type ConditionField = 'days' | 'amount';
export type ConditionOperator = 'gt' | 'gte' | 'lt' | 'lte';

export interface WorkflowCondition {
  field: ConditionField | null;
  operator: ConditionOperator | null;
  value: number | null;
}

export interface WorkflowStep {
  order?: number;
  approverType: ApproverType;
  approverRole: 'Manager' | 'HR' | 'Admin' | null;
  escalationTimeoutMinutes: number;
  condition: WorkflowCondition | null;
}

export interface Workflow {
  id: string | null;
  requestType: RequestType;
  steps: WorkflowStep[];
  updatedAt: string | null;
}
