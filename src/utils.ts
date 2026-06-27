import { collection, getDocs, writeBatch, doc, Timestamp } from 'firebase/firestore';
import { db } from './firebase';

export function generateReferenceNumber(): string {
  const year = new Date().getFullYear();
  // Using a robust, unique pseudo-sequence
  const rand = Math.floor(10000 + Math.random() * 90000);
  return `FR-${year}${rand}`;
}

export const DEMO_EVENTS = [
  {
    eventName: "Kuala Lumpur Tech Summit 2026",
    clientName: "Malaysia Digital Economy Corp",
    location: "Kuala Lumpur Convention Centre (KLCC)",
    startDate: "2026-07-10",
    endDate: "2026-07-12",
    status: "active"
  },
  {
    eventName: "Selangor International Expo",
    clientName: "Invest Selangor",
    location: "MITECH, Kuala Lumpur",
    startDate: "2026-08-05",
    endDate: "2026-08-08",
    status: "upcoming"
  },
  {
    eventName: "Penang Food & Culture Festival",
    clientName: "Penang Tourism Board",
    location: "Georgetown, Penang",
    startDate: "2026-06-20",
    endDate: "2026-06-25",
    status: "completed"
  },
  {
    eventName: "Borneo Jazz Festival 2026",
    clientName: "Sarawak Tourism Board",
    location: "Miri, Sarawak",
    startDate: "2026-05-12",
    endDate: "2026-05-14",
    status: "completed"
  },
  {
    eventName: "Motorsport Grand Prix 2026",
    clientName: "Sepang International Circuit",
    location: "Sepang, Selangor",
    startDate: "2026-09-18",
    endDate: "2026-09-20",
    status: "upcoming"
  }
];

export const DEMO_VEHICLES = [
  { vehicleName: "Toyota Hilux Double Cab", plateNumber: "WQQ 8842", vehicleType: "pickup", status: "active" },
  { vehicleName: "Ford Ranger Wildtrak", plateNumber: "VAB 1256", vehicleType: "pickup", status: "active" },
  { vehicleName: "Toyota HiAce Crew Van", plateNumber: "BMD 9811", vehicleType: "van", status: "active" },
  { vehicleName: "Isuzu NPR Lorry 3-Ton", plateNumber: "JPP 4423", vehicleType: "lorry", status: "active" },
  { vehicleName: "Honda Wave Alpha", plateNumber: "NDA 7070", vehicleType: "motorcycle", status: "active" },
  { vehicleName: "Proton Saga Chase Car", plateNumber: "VCD 4321", vehicleType: "car", status: "active" },
  { vehicleName: "Nissan NV200 Panel Van", plateNumber: "WXY 5050", vehicleType: "van", status: "inactive" }
];

export const DEMO_FUEL_RECORDS = [
  {
    referenceNumber: "FR-202610234",
    submissionDate: Timestamp.fromDate(new Date(Date.now() - 3600000 * 2)), // 2 hours ago
    eventId: "demo-kl-tech",
    eventName: "Kuala Lumpur Tech Summit 2026",
    vehicleId: "demo-hilux",
    vehicleName: "Toyota Hilux Double Cab (WQQ 8842)",
    submittedBy: "Ahmad Ridzuan",
    phoneNumber: "+60123456789",
    amountPaid: 120.50,
    receiptUrl: "https://images.unsplash.com/photo-1554415707-6e8cfc93fe23?q=80&w=600&auto=format&fit=crop",
    fuelType: "Diesel",
    litres: 56.05,
    remarks: "Filled up full tank before equipment delivery to KLCC.",
    status: "verified"
  },
  {
    referenceNumber: "FR-202610235",
    submissionDate: Timestamp.fromDate(new Date(Date.now() - 3600000 * 5)), // 5 hours ago
    eventId: "demo-kl-tech",
    eventName: "Kuala Lumpur Tech Summit 2026",
    vehicleId: "demo-hiace",
    vehicleName: "Toyota HiAce Crew Van (BMD 9811)",
    submittedBy: "Devi Naidu",
    phoneNumber: "+60198887766",
    amountPaid: 85.00,
    receiptUrl: "https://images.unsplash.com/photo-1554415707-6e8cfc93fe23?q=80&w=600&auto=format&fit=crop",
    fuelType: "RON95",
    litres: 41.46,
    remarks: "Vip guest shuttle fuel.",
    status: "pending"
  },
  {
    referenceNumber: "FR-202610236",
    submissionDate: Timestamp.fromDate(new Date(Date.now() - 3600000 * 24)), // 1 day ago
    eventId: "demo-food-fest",
    eventName: "Penang Food & Culture Festival",
    vehicleId: "demo-saga",
    vehicleName: "Proton Saga Chase Car (VCD 4321)",
    submittedBy: "Alex Wong",
    phoneNumber: "+60173334455",
    amountPaid: 65.00,
    receiptUrl: "https://images.unsplash.com/photo-1554415707-6e8cfc93fe23?q=80&w=600&auto=format&fit=crop",
    fuelType: "RON97",
    litres: 24.50,
    remarks: "Return trip fuel from Penang.",
    status: "pending"
  },
  {
    referenceNumber: "FR-202610237",
    submissionDate: Timestamp.fromDate(new Date(Date.now() - 3600000 * 48)), // 2 days ago
    eventId: "demo-kl-tech",
    eventName: "Kuala Lumpur Tech Summit 2026",
    vehicleId: "demo-lorry",
    vehicleName: "Isuzu NPR Lorry 3-Ton (JPP 4423)",
    submittedBy: "Muhammad Firdaus",
    phoneNumber: "+60134449900",
    amountPaid: 210.00,
    receiptUrl: "https://images.unsplash.com/photo-1554415707-6e8cfc93fe23?q=80&w=600&auto=format&fit=crop",
    fuelType: "Diesel",
    litres: 97.67,
    remarks: "Stage structure logistics delivery.",
    status: "verified"
  }
];

export async function seedDatabase() {
  try {
    const eventsCol = collection(db, 'events');
    const vehiclesCol = collection(db, 'vehicles');
    const recordsCol = collection(db, 'fuelRecords');

    const eventsSnap = await getDocs(eventsCol);
    const vehiclesSnap = await getDocs(vehiclesCol);
    const recordsSnap = await getDocs(recordsCol);

    const batch = writeBatch(db);

    if (eventsSnap.empty) {
      DEMO_EVENTS.forEach((ev, i) => {
        const id = ev.eventName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const ref = doc(db, 'events', id);
        batch.set(ref, ev);
      });
    }

    if (vehiclesSnap.empty) {
      DEMO_VEHICLES.forEach((vh, i) => {
        const id = vh.plateNumber.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const ref = doc(db, 'vehicles', id);
        batch.set(ref, vh);
      });
    }

    if (recordsSnap.empty) {
      DEMO_FUEL_RECORDS.forEach((rec, i) => {
        const ref = doc(db, 'fuelRecords', rec.referenceNumber);
        batch.set(ref, rec);
      });
    }

    await batch.commit();
    return true;
  } catch (error) {
    console.error("Failed to seed database:", error);
    return false;
  }
}
