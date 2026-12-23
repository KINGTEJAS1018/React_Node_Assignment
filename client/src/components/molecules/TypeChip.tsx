import React from 'react';
import { RequestType } from '../../types/workflow.types';

const TYPE_CLASS: Record<RequestType, string> = {
  Leave: '',
  'Work From Home': ' type-chip-wfh',
  'Expense Claim': ' type-chip-expense',
};

export const TypeChip: React.FC<{ type: RequestType }> = ({ type }) => (
  <span className={`type-chip${TYPE_CLASS[type]}`}>{type}</span>
);
