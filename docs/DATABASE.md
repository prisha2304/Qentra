# Qentra Database Architecture (`qentra`)

All Qentra models are stored in MongoDB Atlas under the `qentra` database (`server/config/db.js` enforces `{ dbName: 'qentra' }`).

## Collections & Key Indexes

1. **`users` (`User`)**
   - Fields: `name`, `email` (unique lowercase), `password` (`select: false`, bcryptjs), `role` (`PLATFORM_ADMIN`, `BUSINESS_OWNER`, `BUSINESS_STAFF`, `CUSTOMER`), `isActive`, `phone`, `phoneVerified`, `phoneVerifiedAt`, `avatarUrl`, `avatarStorageKey` (`select: false`), `address` (`line1`, `apartment`, `city`, `state`, `postalCode`, `country`, `latitude`, `longitude`), `favoriteBusinesses`, `favoriteServices`, `notificationPreferences`, `isDemo`.
   - Indexes: unique partial `{ phone: 1 }` where `phoneVerified: true && phone > ''`.
2. **`phoneotps` (`PhoneOtp`)**
   - Fields: `user`, `phone`, `otpHash`, `expiresAt`, `attempts`, `consumedAt`, `lastSentAt`.
   - Indexes: TTL `{ expiresAt: 1 }` (`expireAfterSeconds: 0`), `{ user: 1, phone: 1, consumedAt: 1 }`.
2. **`businesses` (`Business`)**
   - Fields: `businessName`, `slug` (unique), `category`, `description`, `email`, `phone`, `website`, `address`, `city`, `state`, `country`, `postalCode`, `timezone`, `operatingHours`, `bookingPolicies`, `defaultQueueSettings`, `owner`, `approvalStatus` (`PENDING`, `APPROVED`, `REJECTED`), `rejectionReason`, `reviewedBy`, `reviewedAt`, `isActive`, `isSuspended`, `suspensionReason`, `isDemo`.
   - Indexes: `{ owner: 1, createdAt: -1 }`, `{ approvalStatus: 1, createdAt: -1 }`, `{ approvalStatus: 1, isActive: 1, isSuspended: 1 }`, `{ email: 1 }`.
3. **`branches` (`Branch`)**
   - Fields: `business`, `branchName`, `address`, `city`, `state`, `country`, `location` (`latitude`, `longitude`), `contactNumber`, `useBusinessHours`, `timezone`, `operatingHours`, `holidays`, `temporaryClosure`, `isActive`, `isDemo`.
   - Indexes: `{ business: 1, createdAt: -1 }`, `{ business: 1, branchName: 1 }`.
4. **`services` (`Service`)**
   - Fields: `business`, `branch` (optional), `serviceName`, `description`, `durationMinutes`, `price`, `isActive`, `isDemo`.
   - Indexes: `{ business: 1, createdAt: -1 }`, `{ business: 1, branch: 1 }`.
5. **`staffmemberships` (`StaffMembership`)**
   - Fields: `business`, `user`, `email`, `name`, `staffRole`, `permissions`, `assignedBranches`, `workingHours`, `leaveDates`, `status` (`PENDING`, `ACTIVE`, `DEACTIVATED`), `invitationTokenHash`, `invitationExpiresAt`, `isDemo`.
   - Indexes: `{ business: 1, email: 1 }` (unique), `{ business: 1, user: 1 }`, `{ user: 1, status: 1 }`, `{ invitationTokenHash: 1 }`.
6. **`queues` (`Queue`)**
   - Fields: `business`, `branch`, `service`, `name`, `ticketPrefix`, `averageServiceMinutes`, `maxActiveTickets`, `isPaused`, `priorityEnabled`, `staleExpiryMinutes`, `nextSequence`, `isActive`, `isDemo`.
   - Indexes: `{ business: 1, branch: 1, isActive: 1 }`, `{ branch: 1, createdAt: -1 }`.
7. **`queuetickets` (`QueueTicket`)**
   - Fields: `business`, `branch`, `queue`, `service`, `customer`, `walkInName`, `ticketNumber`, `sequenceNumber`, `status`, `priority`, `joinedAt`, `calledAt`, `completedAt`, `estimatedWaitMinutes`, `estimatedCompletionAt`, `transferredFromQueue`, `idempotencyKey`, `isDemo`.
   - Indexes: `{ queue: 1, ticketNumber: 1 }` (unique), `{ queue: 1, status: 1, priority: -1, sequenceNumber: 1 }`, partial unique `{ queue: 1, customer: 1 }` for active statuses, partial unique `{ queue: 1, idempotencyKey: 1 }`.
8. **`appointments` (`Appointment`)**
   - Fields: `business`, `branch`, `service`, `customer`, `staffMember`, `startTime`, `endTime`, `status`, `notes`, `reminderSentAt`, `isOverdue`, `idempotencyKey`, `isDemo`.
   - Indexes: `{ business: 1, branch: 1, service: 1, startTime: 1, endTime: 1 }`, `{ customer: 1, startTime: -1 }`, `{ staffMember: 1, status: 1, startTime: 1 }`, partial unique `{ branch: 1, service: 1, startTime: 1 }` for active statuses.
9. **`reviews` (`Review`)**
   - Fields: `business`, `service`, `appointment` (unique), `customer`, `rating`, `comment`, `ownerResponse`, `isDemo`.
10. **`notifications` (`Notification`)**
    - Fields: `recipient`, `type`, `title`, `message`, `metadata`, `isRead`, `readAt`, `dedupeKey`, `isDemo`.
11. **`auditlogs` (`AuditLog`)**
    - Fields: `actor`, `actorRole`, `action`, `entityType`, `entityId`, `business`, `branch`, `metadata`, `isDemo`.
