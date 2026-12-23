const mongoose = require('mongoose');
const env = require('../config/env');
const { User } = require('../models/user.model');
const { Workflow } = require('../models/workflow.model');
const { hashPassword } = require('./password');

async function seed() {
  await mongoose.connect(env.mongoUri);

  const passwordHash = await hashPassword('Test@1234');

  const upsertUser = async ({ name, email, role, managerId = null, leaveBalance = 0 }) => {
    const existing = await User.findOne({ email });
    if (existing) {
      existing.name = name;
      existing.role = role;
      existing.managerId = managerId;
      existing.leaveBalance = leaveBalance;
      existing.isActive = true;
      await existing.save();
      return existing;
    }
    return User.create({
      name,
      email,
      passwordHash,
      role,
      managerId,
      leaveBalance,
      isActive: true,
    });
  };

  // 1 Admin
  await upsertUser({ name: 'Admin User', email: 'admin@approveit.test', role: 'Admin' });

  // 3 HRs
  const hr1 = await upsertUser({ name: 'Isha Rao (HR)', email: 'hr@approveit.test', role: 'HR', leaveBalance: 20 });
  const hr2 = await upsertUser({ name: 'Neha Verma (HR)', email: 'hr2@approveit.test', role: 'HR', leaveBalance: 20 });
  const hr3 = await upsertUser({ name: 'Ritu Kapoor (HR)', email: 'hr3@approveit.test', role: 'HR', leaveBalance: 20 });

  // 3 Managers
  const manager1 = await upsertUser({
    name: 'Priya Nair',
    email: 'manager1@approveit.test',
    role: 'Manager',
    managerId: hr1._id,
    leaveBalance: 20,
  });
  const manager2 = await upsertUser({
    name: 'Rahul Menon',
    email: 'manager2@approveit.test',
    role: 'Manager',
    managerId: hr2._id,
    leaveBalance: 20,
  });
  const manager3 = await upsertUser({
    name: 'Vikram Joshi',
    email: 'manager3@approveit.test',
    role: 'Manager',
    managerId: hr3._id,
    leaveBalance: 20,
  });

  // 10 Employees distributed across the 3 Managers
  const employees = [
    { name: 'Alex Smith', email: 'employee1@approveit.test', managerId: manager1._id },
    { name: 'Jane Wilson', email: 'employee2@approveit.test', managerId: manager1._id },
    { name: 'Chris Jones', email: 'employee3@approveit.test', managerId: manager1._id },
    { name: 'Mei Tan', email: 'employee4@approveit.test', managerId: manager1._id },
    { name: 'Aarav Patel', email: 'employee5@approveit.test', managerId: manager2._id },
    { name: 'Sneha Kulkarni', email: 'employee6@approveit.test', managerId: manager2._id },
    { name: 'Karan Mehta', email: 'employee7@approveit.test', managerId: manager2._id },
    { name: 'Divya Sharma', email: 'employee8@approveit.test', managerId: manager3._id },
    { name: 'Rohan Desai', email: 'employee9@approveit.test', managerId: manager3._id },
    { name: 'Ananya Iyer', email: 'employee10@approveit.test', managerId: manager3._id },
  ];

  for (const emp of employees) {
    await upsertUser({
      name: emp.name,
      email: emp.email,
      role: 'Employee',
      managerId: emp.managerId,
      leaveBalance: 20,
    });
  }

  const defaultWorkflows = [
    {
      requestType: 'Leave',
      steps: [
        {
          order: 1,
          approverType: 'ReportingManager',
          approverRole: null,
          escalationTimeoutMinutes: 1,
          condition: { field: null, operator: null, value: null },
        },
        {
          order: 2,
          approverType: 'Role',
          approverRole: 'HR',
          escalationTimeoutMinutes: 1440,
          condition: { field: 'days', operator: 'gt', value: 3 },
        },
      ],
    },
    {
      requestType: 'Work From Home',
      steps: [
        {
          order: 1,
          approverType: 'ReportingManager',
          approverRole: null,
          escalationTimeoutMinutes: 1,
          condition: { field: null, operator: null, value: null },
        },
      ],
    },
    {
      requestType: 'Expense Claim',
      steps: [
        {
          order: 1,
          approverType: 'ReportingManager',
          approverRole: null,
          escalationTimeoutMinutes: 1,
          condition: { field: null, operator: null, value: null },
        },
        {
          order: 2,
          approverType: 'Role',
          approverRole: 'HR',
          escalationTimeoutMinutes: 1440,
          condition: { field: 'amount', operator: 'gt', value: 5000 },
        },
      ],
    },
  ];

  for (const wf of defaultWorkflows) {
    await Workflow.findOneAndUpdate(
      { requestType: wf.requestType },
      wf,
      { upsert: true, new: true }
    );
  }

  console.log(
    'Seeded 17 accounts (1 Admin, 3 HRs, 3 Managers, 10 Employees; password: Test@1234) and 3 default workflows.'
  );
  await mongoose.disconnect();
}

if (require.main === module) {
  seed().catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
}

module.exports = { seed };
