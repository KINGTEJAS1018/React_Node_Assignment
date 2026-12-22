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

  await upsertUser({ name: 'Admin User', email: 'admin@approveit.test', role: 'Admin' });
  const hr = await upsertUser({ name: 'Isha Rao (HR)', email: 'hr@approveit.test', role: 'HR' });
  const manager1 = await upsertUser({
    name: 'Priya Nair',
    email: 'manager1@approveit.test',
    role: 'Manager',
    managerId: hr._id,
    leaveBalance: 20,
  });
  const manager2 = await upsertUser({
    name: 'Rahul Menon',
    email: 'manager2@approveit.test',
    role: 'Manager',
    managerId: hr._id,
    leaveBalance: 20,
  });

  await upsertUser({
    name: 'Alex Smith',
    email: 'employee1@approveit.test',
    role: 'Employee',
    managerId: manager1._id,
    leaveBalance: 20,
  });
  await upsertUser({
    name: 'Jane Wilson',
    email: 'employee2@approveit.test',
    role: 'Employee',
    managerId: manager1._id,
    leaveBalance: 20,
  });
  await upsertUser({
    name: 'Chris Jones',
    email: 'employee3@approveit.test',
    role: 'Employee',
    managerId: manager2._id,
    leaveBalance: 20,
  });
  await upsertUser({
    name: 'Mei Tan',
    email: 'employee4@approveit.test',
    role: 'Employee',
    managerId: manager2._id,
    leaveBalance: 20,
  });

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

  console.log('Seeded 8 demo accounts (password: Test@1234) and 3 default workflows.');
  await mongoose.disconnect();
}

if (require.main === module) {
  seed().catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
}

module.exports = { seed };
