import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import connectDB from '../config/db.js';
import Appointment, { APPOINTMENT_STATUSES } from '../models/Appointment.js';
import AuditLog from '../models/AuditLog.js';
import Branch from '../models/Branch.js';
import Business, { APPROVAL_STATUSES } from '../models/Business.js';
import Notification, { NOTIFICATION_TYPES } from '../models/Notification.js';
import Queue from '../models/Queue.js';
import QueueTicket, { TICKET_STATUSES } from '../models/QueueTicket.js';
import Review from '../models/Review.js';
import Service from '../models/Service.js';
import StaffMembership, { STAFF_ROLES, STAFF_STATUSES } from '../models/StaffMembership.js';
import User, { USER_ROLES } from '../models/User.js';

const EXPECTED_DB_NAME = 'qentra';
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'QentraDemo123!';

const BUSINESS_BLUEPRINTS = [
  {
    businessName: 'CarePoint Clinics',
    slug: 'carepoint-clinics',
    category: 'CLINIC',
    description:
      'Multi-specialty outpatient medical centre offering primary care, pediatrics, and dental consultations with streamlined digital check-in.',
    email: 'hello@carepoint-demo.local',
    phone: '+1-212-555-0140',
    website: 'https://carepoint-demo.example.com',
    address: '420 Lexington Ave',
    city: 'New York',
    state: 'NY',
    country: 'USA',
    postalCode: '10170',
    timezone: 'America/New_York',
    branches: [
      {
        branchName: 'CarePoint Midtown',
        address: '420 Lexington Ave, Suite 200',
        city: 'New York',
        state: 'NY',
        country: 'USA',
        contactNumber: '+1-212-555-0141',
        timezone: 'America/New_York',
      },
      {
        branchName: 'CarePoint Brooklyn Heights',
        address: '145 Montague St',
        city: 'Brooklyn',
        state: 'NY',
        country: 'USA',
        contactNumber: '+1-718-555-0142',
        timezone: 'America/New_York',
      },
      {
        branchName: 'CarePoint Jersey City',
        address: '88 Hudson St',
        city: 'Jersey City',
        state: 'NJ',
        country: 'USA',
        contactNumber: '+1-201-555-0143',
        timezone: 'America/New_York',
      },
    ],
    services: [
      {
        serviceName: 'General Consultation',
        description: 'Comprehensive primary care visit with an attending physician.',
        durationMinutes: 30,
        price: 85,
      },
      {
        serviceName: 'Dental Consultation',
        description: 'Routine oral examination, cleaning assessment, and treatment plan.',
        durationMinutes: 45,
        price: 120,
      },
      {
        serviceName: 'Pediatric Checkup',
        description: 'Child wellness exam, growth tracking, and immunization review.',
        durationMinutes: 30,
        price: 95,
      },
      {
        serviceName: 'Follow-Up Visit',
        description: 'Quick 15-minute post-treatment progress review.',
        durationMinutes: 15,
        price: 45,
      },
    ],
  },
  {
    businessName: 'Glow & Go Salon',
    slug: 'glow-and-go-salon',
    category: 'SALON',
    description:
      'Contemporary hair, beauty, and grooming studio offering precision cuts, coloring, and express styling.',
    email: 'bookings@glowandgo-demo.local',
    phone: '+1-310-555-0160',
    website: 'https://glowandgo-demo.example.com',
    address: '8440 Melrose Ave',
    city: 'Los Angeles',
    state: 'CA',
    country: 'USA',
    postalCode: '90069',
    timezone: 'America/Los_Angeles',
    branches: [
      {
        branchName: 'Glow & Go West Hollywood',
        address: '8440 Melrose Ave',
        city: 'Los Angeles',
        state: 'CA',
        country: 'USA',
        contactNumber: '+1-310-555-0161',
        timezone: 'America/Los_Angeles',
      },
      {
        branchName: 'Glow & Go Santa Monica',
        address: '1320 3rd Street Promenade',
        city: 'Santa Monica',
        state: 'CA',
        country: 'USA',
        contactNumber: '+1-310-555-0162',
        timezone: 'America/Los_Angeles',
      },
    ],
    services: [
      {
        serviceName: 'Signature Haircut',
        description: 'Precision cut, wash, and blowout styling.',
        durationMinutes: 45,
        price: 75,
      },
      {
        serviceName: 'Hair Colouring',
        description: 'Full-spectrum color treatment with conditioning gloss.',
        durationMinutes: 90,
        price: 165,
      },
      {
        serviceName: 'Express Blowout',
        description: 'Fast wash and volume blow-dry for busy schedules.',
        durationMinutes: 30,
        price: 50,
      },
      {
        serviceName: 'Beard & Grooming',
        description: 'Hot towel shave, beard sculpting, and facial refresh.',
        durationMinutes: 30,
        price: 45,
      },
    ],
  },
  {
    businessName: 'QuickBank Services',
    slug: 'quickbank-services',
    category: 'BANK',
    description:
      'Retail and business banking branches with zero-wait counter routing for account opening, KYC, and advisory services.',
    email: 'support@quickbank-demo.local',
    phone: '+44-20-7946-0180',
    website: 'https://quickbank-demo.example.com',
    address: '25 Canary Wharf',
    city: 'London',
    state: 'Greater London',
    country: 'UK',
    postalCode: 'E14 5AB',
    timezone: 'Europe/London',
    branches: [
      {
        branchName: 'QuickBank Canary Wharf',
        address: '25 Canary Wharf',
        city: 'London',
        state: 'Greater London',
        country: 'UK',
        contactNumber: '+44-20-7946-0181',
        timezone: 'Europe/London',
      },
      {
        branchName: 'QuickBank Soho',
        address: '112 Oxford St',
        city: 'London',
        state: 'Greater London',
        country: 'UK',
        contactNumber: '+44-20-7946-0182',
        timezone: 'Europe/London',
      },
    ],
    services: [
      {
        serviceName: 'Account Opening Assistance',
        description: 'Guided personal or business checking account setup.',
        durationMinutes: 30,
        price: 0,
      },
      {
        serviceName: 'KYC Update',
        description: 'In-branch identity and address verification update.',
        durationMinutes: 15,
        price: 0,
      },
      {
        serviceName: 'Mortgage & Loan Advisory',
        description: 'One-on-one consultation with a lending specialist.',
        durationMinutes: 45,
        price: 0,
      },
      {
        serviceName: 'Card & Remittance Desk',
        description: 'International wire transfers and card replacement support.',
        durationMinutes: 20,
        price: 0,
      },
    ],
  },
  {
    businessName: 'MediScan Diagnostics',
    slug: 'mediscan-diagnostics',
    category: 'DIAGNOSTIC_CENTRE',
    description:
      'Accredited pathology and imaging centre providing rapid blood panels, preventive health packages, and ultrasound diagnostics.',
    email: 'care@mediscan-demo.local',
    phone: '+91-80-5550-0190',
    website: 'https://mediscan-demo.example.com',
    address: '74 Indiranagar 100ft Rd',
    city: 'Bengaluru',
    state: 'Karnataka',
    country: 'India',
    postalCode: '560038',
    timezone: 'Asia/Kolkata',
    branches: [
      {
        branchName: 'MediScan Indiranagar',
        address: '74 Indiranagar 100ft Rd',
        city: 'Bengaluru',
        state: 'Karnataka',
        country: 'India',
        contactNumber: '+91-80-5550-0191',
        timezone: 'Asia/Kolkata',
      },
      {
        branchName: 'MediScan Koramangala',
        address: '19 80ft Road, 4th Block',
        city: 'Bengaluru',
        state: 'Karnataka',
        country: 'India',
        contactNumber: '+91-80-5550-0192',
        timezone: 'Asia/Kolkata',
      },
      {
        branchName: 'MediScan Whitefield',
        address: '210 ITPL Main Rd',
        city: 'Bengaluru',
        state: 'Karnataka',
        country: 'India',
        contactNumber: '+91-80-5550-0193',
        timezone: 'Asia/Kolkata',
      },
    ],
    services: [
      {
        serviceName: 'Blood Test Panel',
        description: 'Complete blood count, lipid profile, and glucose screening.',
        durationMinutes: 15,
        price: 35,
      },
      {
        serviceName: 'Full Body Checkup',
        description: 'Comprehensive 60-parameter preventive health screening.',
        durationMinutes: 60,
        price: 150,
      },
      {
        serviceName: 'Ultrasound Scan',
        description: 'High-resolution diagnostic ultrasound with radiologist report.',
        durationMinutes: 30,
        price: 90,
      },
      {
        serviceName: 'ECG & Cardiac Screen',
        description: '12-lead resting ECG and blood pressure evaluation.',
        durationMinutes: 20,
        price: 45,
      },
    ],
  },
];

const FIRST_NAMES = [
  'Aarav', 'Maya', 'Liam', 'Sophia', 'Noah', 'Priya', 'Ethan', 'Olivia',
  'Lucas', 'Zara', 'Mason', 'Elena', 'Caleb', 'Nadia', 'Owen', 'Hannah',
  'Rohan', 'Chloe', 'Julian', 'Amara', 'Leo', 'Iris', 'Nathan', 'Tara',
  'Daniel', 'Nora', 'Isaac', 'Kira', 'Samuel', 'Leah', 'Victor', 'Eva',
  'Adrian', 'Meera', 'Dylan',
];

const LAST_NAMES = [
  'Patel', 'Johnson', 'Williams', 'Sharma', 'Brown', 'Garcia', 'Miller',
  'Davis', 'Rodriguez', 'Wilson', 'Martinez', 'Anderson', 'Taylor', 'Thomas',
  'Moore', 'Jackson', 'Martin', 'Lee', 'Perez', 'Thompson', 'White', 'Harris',
  'Clark', 'Lewis', 'Robinson', 'Walker', 'Young', 'Allen', 'King', 'Wright',
  'Scott', 'Torres', 'Nguyen', 'Hill', 'Flores',
];

async function verifyQentraDatabase() {
  await connectDB();
  if (mongoose.connection.readyState !== 1) {
    throw new Error('Database connection is not active. Check MONGODB_URI.');
  }
  const dbName = mongoose.connection.name;
  if (dbName !== EXPECTED_DB_NAME) {
    throw new Error(
      `Safety abort: connected to database "${dbName}", expected "${EXPECTED_DB_NAME}".`
    );
  }
}

async function printCounts(label = 'Demo record counts') {
  const [
    users,
    businesses,
    branches,
    services,
    staff,
    queues,
    tickets,
    appointments,
    reviews,
    notifications,
    auditLogs,
  ] = await Promise.all([
    User.countDocuments({ isDemo: true }),
    Business.countDocuments({ isDemo: true }),
    Branch.countDocuments({ isDemo: true }),
    Service.countDocuments({ isDemo: true }),
    StaffMembership.countDocuments({ isDemo: true }),
    Queue.countDocuments({ isDemo: true }),
    QueueTicket.countDocuments({ isDemo: true }),
    Appointment.countDocuments({ isDemo: true }),
    Review.countDocuments({ isDemo: true }),
    Notification.countDocuments({ isDemo: true }),
    AuditLog.countDocuments({ isDemo: true }),
  ]);

  console.log(`\n${label}:`);
  console.log(`- Users: ${users}`);
  console.log(`- Businesses: ${businesses}`);
  console.log(`- Branches: ${branches}`);
  console.log(`- Services: ${services}`);
  console.log(`- StaffMemberships: ${staff}`);
  console.log(`- Queues: ${queues}`);
  console.log(`- QueueTickets: ${tickets}`);
  console.log(`- Appointments: ${appointments}`);
  console.log(`- Reviews: ${reviews}`);
  console.log(`- Notifications: ${notifications}`);
  console.log(`- AuditLogs: ${auditLogs}`);
}

async function resetDemoData() {
  await Promise.all([
    Review.deleteMany({ isDemo: true }),
    AuditLog.deleteMany({ isDemo: true }),
    Notification.deleteMany({ isDemo: true }),
    Appointment.deleteMany({ isDemo: true }),
    QueueTicket.deleteMany({ isDemo: true }),
    Queue.deleteMany({ isDemo: true }),
    StaffMembership.deleteMany({ isDemo: true }),
    Service.deleteMany({ isDemo: true }),
    Branch.deleteMany({ isDemo: true }),
    Business.deleteMany({ isDemo: true }),
    User.deleteMany({ isDemo: true }),
  ]);
  console.log('Removed all demo records (isDemo: true). Manual user data was preserved.');
}

async function seedDemoData() {
  const alreadySeeded = await User.exists({ isDemo: true });
  if (alreadySeeded) {
    console.log('Demo data already exists. Skipping insert to avoid duplicates.');
    console.log('Run `npm run seed:demo:reset` if you want to remove and re-seed demo records.');
    await printCounts('Current demo record counts');
    return;
  }

  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(DEMO_PASSWORD, salt);

  // 1. Seed Users (1 Admin, 4 Owners, 12 Staff, 35 Customers)
  const adminDoc = await User.collection.insertOne({
    name: 'Qentra Demo Admin',
    email: 'admin.demo@qentra-demo.local',
    password: hashedPassword,
    role: USER_ROLES.PLATFORM_ADMIN,
    isActive: true,
    phone: '+1-800-555-0100',
    favoriteBusinesses: [],
    notificationPreferences: { queueUpdates: true, appointmentUpdates: true, staffInvitations: true },
    isDemo: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const adminId = adminDoc.insertedId;

  const ownerPayloads = BUSINESS_BLUEPRINTS.map((b, i) => ({
    name: `${b.businessName.split(' ')[0]} Owner`,
    email: `owner${i + 1}.demo@qentra-demo.local`,
    password: hashedPassword,
    role: USER_ROLES.BUSINESS_OWNER,
    isActive: true,
    phone: `+1-555-010-100${i}`,
    favoriteBusinesses: [],
    notificationPreferences: { queueUpdates: true, appointmentUpdates: true, staffInvitations: true },
    isDemo: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  }));
  const ownerRes = await User.collection.insertMany(ownerPayloads);
  const ownerIds = Object.values(ownerRes.insertedIds);

  const staffPayloads = [];
  for (let i = 0; i < 12; i += 1) {
    staffPayloads.push({
      name: `${FIRST_NAMES[i]} ${LAST_NAMES[i]}`,
      email: `staff${i + 1}.demo@qentra-demo.local`,
      password: hashedPassword,
      role: USER_ROLES.BUSINESS_STAFF,
      isActive: true,
      phone: `+1-555-020-${String(1000 + i)}`,
      favoriteBusinesses: [],
      notificationPreferences: { queueUpdates: true, appointmentUpdates: true, staffInvitations: true },
      isDemo: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }
  const staffUserRes = await User.collection.insertMany(staffPayloads);
  const staffUserIds = Object.values(staffUserRes.insertedIds);

  const customerPayloads = [];
  for (let i = 0; i < 35; i += 1) {
    customerPayloads.push({
      name: `${FIRST_NAMES[i]} ${LAST_NAMES[(i + 5) % LAST_NAMES.length]}`,
      email: `customer${i + 1}.demo@qentra-demo.local`,
      password: hashedPassword,
      role: USER_ROLES.CUSTOMER,
      isActive: true,
      phone: `+1-555-030-${String(1000 + i)}`,
      favoriteBusinesses: [],
      notificationPreferences: { queueUpdates: true, appointmentUpdates: true, staffInvitations: true },
      isDemo: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }
  const customerRes = await User.collection.insertMany(customerPayloads);
  const customerIds = Object.values(customerRes.insertedIds);

  // 2. Seed Businesses, Branches, Services, StaffMemberships, Queues
  const createdBusinesses = [];
  const allBranches = [];
  const allServices = [];
  const allQueues = [];
  const staffByBusiness = new Map();
  const auditLogs = [];
  const notifications = [];

  for (let bIdx = 0; bIdx < BUSINESS_BLUEPRINTS.length; bIdx += 1) {
    const bp = BUSINESS_BLUEPRINTS[bIdx];
    const ownerId = ownerIds[bIdx];

    const biz = await Business.create({
      businessName: bp.businessName,
      slug: bp.slug,
      category: bp.category,
      description: bp.description,
      email: bp.email,
      phone: bp.phone,
      website: bp.website,
      address: bp.address,
      city: bp.city,
      state: bp.state,
      country: bp.country,
      postalCode: bp.postalCode,
      timezone: bp.timezone,
      bookingPolicies: {
        slotIntervalMinutes: 30,
        bufferMinutes: 0,
        minAdvanceMinutes: 0,
        maxAdvanceDays: 60,
        cancellationDeadlineMinutes: 60,
        reschedulingDeadlineMinutes: 60,
      },
      owner: ownerId,
      approvalStatus: APPROVAL_STATUSES.APPROVED,
      reviewedBy: adminId,
      reviewedAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000),
      isActive: true,
      isDemo: true,
    });
    createdBusinesses.push(biz);

    auditLogs.push({
      actor: adminId,
      actorRole: USER_ROLES.PLATFORM_ADMIN,
      action: 'BUSINESS_APPROVED',
      entityType: 'Business',
      entityId: biz._id,
      business: biz._id,
      metadata: { businessName: biz.businessName },
      isDemo: true,
    });

    const bizBranches = [];
    for (let brIdx = 0; brIdx < bp.branches.length; brIdx += 1) {
      const brData = bp.branches[brIdx];
      const holidayDate = new Date(Date.now() + (14 + brIdx) * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);

      const branch = await Branch.create({
        business: biz._id,
        ...brData,
        useBusinessHours: true,
        holidays: [{ date: holidayDate, name: 'Staff Training Day', isClosed: true }],
        isActive: true,
        isDemo: true,
      });
      bizBranches.push(branch);
      allBranches.push(branch);

      auditLogs.push({
        actor: ownerId,
        actorRole: USER_ROLES.BUSINESS_OWNER,
        action: 'BRANCH_CREATED',
        entityType: 'Branch',
        entityId: branch._id,
        business: biz._id,
        branch: branch._id,
        metadata: { branchName: branch.branchName },
        isDemo: true,
      });
    }

    const bizServices = [];
    for (let sIdx = 0; sIdx < bp.services.length; sIdx += 1) {
      const svcData = bp.services[sIdx];
      const service = await Service.create({
        business: biz._id,
        branch: sIdx % 2 === 0 ? null : bizBranches[sIdx % bizBranches.length]._id,
        ...svcData,
        isActive: true,
        isDemo: true,
      });
      bizServices.push(service);
      allServices.push(service);

      auditLogs.push({
        actor: ownerId,
        actorRole: USER_ROLES.BUSINESS_OWNER,
        action: 'SERVICE_CREATED',
        entityType: 'Service',
        entityId: service._id,
        business: biz._id,
        metadata: { serviceName: service.serviceName },
        isDemo: true,
      });
    }

    // Assign 3 staff members per business with realistic workingHours & non-conflicting leaveDates
    const bizStaffIds = [];
    const staffRolesOrder = [
      STAFF_ROLES.MANAGER,
      STAFF_ROLES.RECEPTIONIST,
      STAFF_ROLES.SERVICE_PROVIDER,
    ];
    const staffWorkingHours = {
      monday: { isWorking: true, startTime: '09:00', endTime: '18:00' },
      tuesday: { isWorking: true, startTime: '09:00', endTime: '18:00' },
      wednesday: { isWorking: true, startTime: '09:00', endTime: '18:00' },
      thursday: { isWorking: true, startTime: '09:00', endTime: '18:00' },
      friday: { isWorking: true, startTime: '09:00', endTime: '18:00' },
      saturday: { isWorking: true, startTime: '09:00', endTime: '18:00' },
      sunday: { isWorking: true, startTime: '09:00', endTime: '18:00' },
    };

    for (let k = 0; k < 3; k += 1) {
      const staffUserIndex = bIdx * 3 + k;
      const staffUserId = staffUserIds[staffUserIndex];
      const assignedBranches =
        k === 0
          ? bizBranches.map((b) => b._id)
          : [bizBranches[k % bizBranches.length]._id];

      // Leave date is 18+ days in the future so it never conflicts with seeded appointments (max +10d)
      const leaveDateStr = new Date(Date.now() + (18 + k) * 86400000)
        .toISOString()
        .slice(0, 10);

      const membership = await StaffMembership.create({
        business: biz._id,
        user: staffUserId,
        email: staffPayloads[staffUserIndex].email,
        name: staffPayloads[staffUserIndex].name,
        staffRole: staffRolesOrder[k],
        permissions: {
          canManageQueues: true,
          canManageAppointments: true,
          canViewAnalytics: k === 0,
        },
        assignedBranches,
        workingHours: staffWorkingHours,
        leaveDates: k === 2 ? [{ date: leaveDateStr, reason: 'Scheduled PTO' }] : [],
        status: STAFF_STATUSES.ACTIVE,
        invitedBy: ownerId,
        acceptedAt: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
        isDemo: true,
      });
      bizStaffIds.push(staffUserId);

      auditLogs.push(
        {
          actor: ownerId,
          actorRole: USER_ROLES.BUSINESS_OWNER,
          action: 'STAFF_INVITED',
          entityType: 'StaffMembership',
          entityId: membership._id,
          business: biz._id,
          metadata: { email: membership.email, staffRole: membership.staffRole },
          isDemo: true,
        },
        {
          actor: ownerId,
          actorRole: USER_ROLES.BUSINESS_OWNER,
          action: 'STAFF_SCHEDULE_UPDATED',
          entityType: 'StaffMembership',
          entityId: membership._id,
          business: biz._id,
          metadata: { staffEmail: membership.email },
          isDemo: true,
        }
      );
    }
    staffByBusiness.set(biz._id.toString(), bizStaffIds);

    // Create queues per branch with varied load, priority, and pause settings
    for (let brIdx = 0; brIdx < bizBranches.length; brIdx += 1) {
      const branch = bizBranches[brIdx];
      const svc = bizServices[brIdx % bizServices.length];
      const isCarePointMidtown = bIdx === 0 && brIdx === 0;
      const isPausedQueue = bIdx === 0 && brIdx === 2;

      const queue = await Queue.create({
        business: biz._id,
        branch: branch._id,
        service: svc._id,
        name: `${branch.branchName} Desk`,
        ticketPrefix: bp.businessName.slice(0, 1).toUpperCase(),
        averageServiceMinutes: svc.durationMinutes,
        maxActiveTickets: isCarePointMidtown ? 25 : 20,
        isPaused: isPausedQueue,
        priorityEnabled: bIdx === 0 || bIdx === 2,
        staleExpiryMinutes: 180,
        nextSequence: 0,
        isActive: true,
        isDemo: true,
      });
      allQueues.push({ queue, biz, branch, svc });

      if (isPausedQueue || isCarePointMidtown) {
        auditLogs.push({
          actor: ownerId,
          actorRole: USER_ROLES.BUSINESS_OWNER,
          action: 'QUEUE_SETTINGS_UPDATED',
          entityType: 'Queue',
          entityId: queue._id,
          business: biz._id,
          branch: branch._id,
          metadata: {
            isPaused: isPausedQueue,
            priorityEnabled: queue.priorityEnabled,
            maxActiveTickets: queue.maxActiveTickets,
          },
          isDemo: true,
        });
      }
    }
  }

  // Favorite 2 businesses and 2 services for first 10 customers
  for (let i = 0; i < 10; i += 1) {
    await User.updateOne(
      { _id: customerIds[i] },
      {
        $set: {
          favoriteBusinesses: [createdBusinesses[0]._id, createdBusinesses[1]._id],
          favoriteServices: [allServices[0]._id, allServices[4]._id],
        },
      }
    );
  }

  // 3. Seed Queue Tickets (Historical + Active Waiting/Called)
  const ticketsToInsert = [];
  for (let qIdx = 0; qIdx < allQueues.length; qIdx += 1) {
    const { queue, biz, branch, svc } = allQueues[qIdx];
    let seq = 0;

    // 4 historical tickets per queue
    const histStatuses = [
      TICKET_STATUSES.COMPLETED,
      TICKET_STATUSES.COMPLETED,
      TICKET_STATUSES.CANCELLED,
      TICKET_STATUSES.NO_SHOW,
    ];
    for (let h = 0; h < histStatuses.length; h += 1) {
      seq += 1;
      const joinedAt = new Date(Date.now() - (h + 1) * 3 * 60 * 60 * 1000);
      const calledAt = new Date(joinedAt.getTime() + 12 * 60 * 1000);
      const completedAt = new Date(calledAt.getTime() + 15 * 60 * 1000);
      const custId = customerIds[(qIdx * 5 + h) % customerIds.length];
      ticketsToInsert.push({
        business: biz._id,
        branch: branch._id,
        queue: queue._id,
        service: svc._id,
        customer: custId,
        ticketNumber: `${queue.ticketPrefix}-${String(seq).padStart(3, '0')}`,
        sequenceNumber: seq,
        status: histStatuses[h],
        joinedAt,
        calledAt: histStatuses[h] === TICKET_STATUSES.CANCELLED ? null : calledAt,
        completedAt,
        estimatedWaitMinutes: 10,
        isDemo: true,
      });
    }

    // Active tickets: 8 waiting on Queue 0 (HIGH/MODERATE load), 4 on Queue 1, 2 on Queues 3-5
    const waitingTarget = qIdx === 0 ? 8 : qIdx === 1 ? 4 : qIdx < 6 && !queue.isPaused ? 2 : 0;
    if (waitingTarget > 0) {
      seq += 1;
      const calledCust = customerIds[(qIdx * 3 + 10) % customerIds.length];
      ticketsToInsert.push({
        business: biz._id,
        branch: branch._id,
        queue: queue._id,
        service: svc._id,
        customer: calledCust,
        ticketNumber: `${queue.ticketPrefix}-${String(seq).padStart(3, '0')}`,
        sequenceNumber: seq,
        status: TICKET_STATUSES.CALLED,
        joinedAt: new Date(Date.now() - 20 * 60 * 1000),
        calledAt: new Date(Date.now() - 2 * 60 * 1000),
        estimatedWaitMinutes: 0,
        isDemo: true,
      });

      for (let w = 0; w < waitingTarget; w += 1) {
        seq += 1;
        const waitCust = customerIds[(qIdx * 3 + 15 + w) % customerIds.length];
        ticketsToInsert.push({
          business: biz._id,
          branch: branch._id,
          queue: queue._id,
          service: svc._id,
          customer: waitCust,
          ticketNumber: `${queue.ticketPrefix}-${String(seq).padStart(3, '0')}`,
          sequenceNumber: seq,
          status: TICKET_STATUSES.WAITING,
          priority: queue.priorityEnabled && w === 0 ? 1 : 0,
          joinedAt: new Date(Date.now() - (15 - Math.min(w, 10)) * 60 * 1000),
          estimatedWaitMinutes: (w + 1) * queue.averageServiceMinutes,
          isDemo: true,
        });
      }
    }

    await Queue.updateOne({ _id: queue._id }, { $set: { nextSequence: seq } });
  }
  await QueueTicket.insertMany(ticketsToInsert);

  // 4. Seed ~120 realistic Appointments (past, today, upcoming) without active slot overlaps
  const appointmentsToInsert = [];
  const usedActiveSlots = new Set();
  const baseNow = new Date();
  const todayUtcMidnight = Date.UTC(
    baseNow.getUTCFullYear(),
    baseNow.getUTCMonth(),
    baseNow.getUTCDate(),
    0,
    0,
    0,
    0
  );

  // Build 120 non-overlapping slots across branches & services
  let apptCount = 0;
  const dayOffsets = [-10, -7, -5, -3, -1, 0, 1, 2, 3, 5, 7, 10];
  const hourOffsets = [9, 10, 11, 13, 14, 15, 16];

  for (let d = 0; d < dayOffsets.length && apptCount < 120; d += 1) {
    const dayOffset = dayOffsets[d];
    for (let brIdx = 0; brIdx < allBranches.length && apptCount < 120; brIdx += 1) {
      const branch = allBranches[brIdx];
      const bizServices = allServices.filter(
        (s) => s.business.toString() === branch.business.toString()
      );
      const svc = bizServices[(d + brIdx) % bizServices.length];
      const hour = hourOffsets[(d + brIdx) % hourOffsets.length];
      const minute = (brIdx % 2) * 30;
      const startTime = new Date(
        todayUtcMidnight + dayOffset * 86400000 + hour * 3600000 + minute * 60000
      );
      const endTime = new Date(startTime.getTime() + svc.durationMinutes * 60000);

      let status;
      if (dayOffset < 0) {
        const pastPool = [
          APPOINTMENT_STATUSES.COMPLETED,
          APPOINTMENT_STATUSES.COMPLETED,
          APPOINTMENT_STATUSES.COMPLETED,
          APPOINTMENT_STATUSES.CANCELLED,
          APPOINTMENT_STATUSES.NO_SHOW,
        ];
        status = pastPool[apptCount % pastPool.length];
      } else if (dayOffset === 0) {
        status =
          apptCount % 4 === 0
            ? APPOINTMENT_STATUSES.COMPLETED
            : APPOINTMENT_STATUSES.CONFIRMED;
      } else {
        status =
          apptCount % 7 === 0
            ? APPOINTMENT_STATUSES.CANCELLED
            : APPOINTMENT_STATUSES.CONFIRMED;
      }

      const slotKey = `${branch._id}:${svc._id}:${startTime.toISOString()}`;
      if (
        [APPOINTMENT_STATUSES.PENDING, APPOINTMENT_STATUSES.CONFIRMED].includes(status) &&
        usedActiveSlots.has(slotKey)
      ) {
        continue;
      }
      if ([APPOINTMENT_STATUSES.PENDING, APPOINTMENT_STATUSES.CONFIRMED].includes(status)) {
        usedActiveSlots.add(slotKey);
      }

      const staffList = staffByBusiness.get(branch.business.toString()) || [];
      const customerId = customerIds[apptCount % customerIds.length];

      appointmentsToInsert.push({
        business: branch.business,
        branch: branch._id,
        service: svc._id,
        customer: customerId,
        staffMember: staffList[apptCount % staffList.length] || null,
        startTime,
        endTime,
        status,
        notes: 'Demo seeded appointment',
        isDemo: true,
      });
      apptCount += 1;
    }
  }
  const insertedAppointments = await Appointment.insertMany(appointmentsToInsert);

  // 5. Seed Reviews for up to 16 completed appointments
  const completedAppts = insertedAppointments
    .filter((a) => a.status === APPOINTMENT_STATUSES.COMPLETED)
    .slice(0, 16);
  const reviewComments = [
    'Smooth check-in and zero waiting room confusion.',
    'Very professional staff and punctual appointment.',
    'Clean facility and helpful live queue updates.',
    'Great experience from booking to completion.',
  ];
  const reviewsToInsert = completedAppts.map((a, idx) => ({
    business: a.business,
    service: a.service,
    appointment: a._id,
    customer: a.customer,
    rating: idx % 4 === 0 ? 4 : 5,
    comment: reviewComments[idx % reviewComments.length],
    isDemo: true,
  }));
  if (reviewsToInsert.length > 0) {
    await Review.insertMany(reviewsToInsert);
  }

  // 6. Seed Notifications (including reminders & queue alerts) & AuditLogs
  for (let i = 0; i < 15; i += 1) {
    notifications.push({
      recipient: customerIds[i],
      type: i % 3 === 0 ? NOTIFICATION_TYPES.APPOINTMENT_REMINDER : NOTIFICATION_TYPES.APPOINTMENT_BOOKED,
      title: i % 3 === 0 ? 'Appointment reminder (24h)' : 'Upcoming appointment confirmed',
      message: 'Your demo appointment is confirmed. View details in My Appointments.',
      isRead: i % 3 === 0,
      isDemo: true,
    });
  }
  for (let i = 0; i < 5; i += 1) {
    notifications.push({
      recipient: customerIds[i],
      type: NOTIFICATION_TYPES.QUEUE_REMINDER,
      title: 'Queue position update',
      message: 'You are nearing the front of the queue.',
      isRead: false,
      isDemo: true,
    });
  }
  for (let i = 0; i < ownerIds.length; i += 1) {
    notifications.push({
      recipient: ownerIds[i],
      type: NOTIFICATION_TYPES.APPOINTMENT_BOOKED,
      title: 'New customer booking',
      message: 'A customer booked a service at one of your branches.',
      isRead: false,
      isDemo: true,
    });
  }

  await Promise.all([
    Notification.insertMany(notifications),
    AuditLog.insertMany(auditLogs),
  ]);

  // 7. Integrity verification report
  const [orphanBranches, orphanServices, orphanQueues, orphanTickets, orphanAppointments] =
    await Promise.all([
      Branch.countDocuments({ isDemo: true, business: { $nin: createdBusinesses.map((b) => b._id) } }),
      Service.countDocuments({ isDemo: true, business: { $nin: createdBusinesses.map((b) => b._id) } }),
      Queue.countDocuments({ isDemo: true, branch: { $nin: allBranches.map((b) => b._id) } }),
      QueueTicket.countDocuments({ isDemo: true, queue: { $nin: allQueues.map((q) => q.queue._id) } }),
      Appointment.countDocuments({ isDemo: true, branch: { $nin: allBranches.map((b) => b._id) } }),
    ]);

  console.log('Demo data seeded successfully into database "qentra".');
  await printCounts('Final seeded demo record counts');
  console.log('\nIntegrity verification:');
  console.log(`- Orphan branches: ${orphanBranches}`);
  console.log(`- Orphan services: ${orphanServices}`);
  console.log(`- Orphan queues: ${orphanQueues}`);
  console.log(`- Orphan tickets: ${orphanTickets}`);
  console.log(`- Orphan appointments: ${orphanAppointments}`);
}

const run = async () => {
  const isReset = process.argv.includes('--reset-demo');
  try {
    await verifyQentraDatabase();
    if (isReset) {
      await resetDemoData();
      await printCounts('Remaining demo record counts');
    } else {
      await seedDemoData();
    }
  } finally {
    if (mongoose.connection.readyState === 1) {
      await mongoose.disconnect();
    }
  }
};

run().catch((err) => {
  console.error(`Demo seed failed: ${err.message}`);
  process.exit(1);
});
