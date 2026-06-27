# Security Specifications for FuelTrack Event

## 1. Data Invariants
- **Public Submissions**: Anyone can submit a fuel record, but they must strictly follow the required fields schema. They cannot set the status to anything other than `submitted` or `pending`.
- **Role Isolation**: Only Users with `admin` or `manager` roles can read and update fuel records.
- **Admin Privilege**: Only Admins can manage events and vehicles.
- **Audit Compliance**: All state changes to fuel records (approvals, rejections, reviews) are logged in the `auditLogs` collection.

## 2. The "Dirty Dozen" Threat Payloads
Here are the 12 specific JSON payloads designed to test security limits:
1. **Public user reading another fuel record** (Should fail)
2. **Public user deleting a fuel record** (Should fail)
3. **Public user editing events collection** (Should fail)
4. **Public user editing vehicles collection** (Should fail)
5. **Public user submitting a record with status = `approved`** (Should fail)
6. **Public user submitting a record with a blank receipt URL** (Should fail)
7. **Public user injecting 5MB text in submittedBy name field** (Should fail)
8. **Manager user trying to delete an event** (Should fail)
9. **Manager user trying to update a fuel record's amountPaid after submission** (Should fail)
10. **A non-admin user modifying their user role to `admin`** (Should fail)
11. **Injecting invalid special characters in event ID path** (Should fail)
12. **Reading audit logs without auth** (Should fail)

## 3. The Test Runner Structure
Below is our test plan which verifies permission constraints.

```typescript
// firestore.rules.test.ts
// Tests would mock request.auth and ensure permission is denied for all malicious payloads.
```
