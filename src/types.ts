export interface User {
  id: string;
  fullName: string;
  email: string;
  role: 'admin' | 'manager' | 'viewer';
  status: 'Active' | 'Inactive';
  createdBy?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface Event {
  id: string;
  eventName: string;
  clientName: string;
  location: string;
  startDate: string;
  endDate: string;
  status: 'upcoming' | 'active' | 'completed' | 'cancelled';
}

export interface Vehicle {
  id: string;
  vehicleName: string;
  plateNumber: string;
  vehicleType: 'car' | 'van' | 'pickup' | 'lorry' | 'motorcycle';
  status: 'active' | 'inactive';
  convoyNumber?: number | null;
  operationalRole?: string | null;
  convoyGroup?: string | null;
  convoyPosition?: string | null;
  createdAt?: any;
}

export interface FuelRecord {
  id: string;
  referenceNumber: string;
  submissionDate: any; // Firestore Timestamp
  eventId: string;
  eventName: string;
  vehicleId: string;
  vehicleName: string;
  submittedBy: string;
  phoneNumber: string;
  amountPaid: number;
  receiptUrl: string;
  fuelType: 'RON95' | 'RON97' | 'Diesel' | '';
  litres?: number;
  remarks?: string;
  convoyNumber?: number | null;
  convoyGroup?: string | null;
  convoyPosition?: string | null;
  operationalRole?: string | null;
  submittedAt?: any;
  createdAt?: any;
  updatedAt?: any;
}

export interface AuditLog {
  id: string;
  action: string;
  timestamp: any;
  userId: string;
  details: string;
  module?: string;
  recordId?: string;
  referenceNumber?: string;
  performedBy?: string;
  performedByEmail?: string;
  deleteReason?: string;
}

export interface Expense {
  id: string;
  referenceNumber: string;
  submissionDate: any; // Firestore Timestamp
  eventId: string;
  eventName: string;
  expenseType: 'Fuel' | 'Toll' | 'Parking' | 'Accommodation' | 'Cash Advance' | 'Miscellaneous';
  submittedBy: string;
  phoneNumber: string;
  amount: number;
  receiptUrl: string; // Base64 or image URL
  remarks?: string;
  status: 'pending' | 'verified' | 'rejected';
  rejectionReason?: string;
  approvedBy?: string;
  approvalDate?: any;
}

export interface ExpenseCategory {
  id: string;
  name: string;
  description: string;
}

export interface ExpenseApproval {
  id: string;
  expenseId: string;
  action: 'approved' | 'rejected';
  approverEmail: string;
  timestamp: any;
  remarks?: string;
}

export interface ExpenseReport {
  id: string;
  reportType: 'summary' | 'category' | 'event' | 'staff';
  generatedBy: string;
  timestamp: any;
  title: string;
}

export interface EventVehicleAssignment {
  id: string;
  eventId: string;
  vehicleId: string;
  convoyNumber?: number | null;
  convoyGroup: string | null;
  convoyPosition: string | null;
  operationalRole: string;
  assignedAt: any;
  assignedBy?: string;
}
