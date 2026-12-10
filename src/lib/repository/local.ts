import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { generateDueDates, generateInstallmentAmounts } from "@/lib/domain/installments";
import { normalizeBeninPhone } from "@/lib/domain/phone";
import { DEFAULT_SCHOOL_SETTINGS } from "@/lib/domain/messages";
import { dateInTimeZone } from "@/lib/domain/dates";
import type {
  AcademicYear,
  Adjustment,
  AppRepository,
  AuditEntry,
  DomainAction,
  FeeItem,
  GlobalAction,
  Guardian,
  ID,
  Installment,
  Payment,
  Profile,
  Reminder,
  School,
  SchoolClass,
  SchoolSnapshot,
  AdminSnapshot,
  Session,
  Student,
  DomainAction as Action,
} from "@/lib/types";
import type { Database } from "./database";

function storePath(): string {
  return resolve(process.env.DEMO_STORE_PATH || "./data/store.json");
}

function parseJson(content: string): Database {
  return JSON.parse(content.replace(/^\uFEFF/, "")) as Database;
}

export function readDatabase(): Database {
  return parseJson(readFileSync(storePath(), "utf8"));
}

export function loadDatabase(): Database {
  try {
    return readDatabase();
  } catch {
    return { schools: [], profiles: [], platformAdmins: [], academicYears: [], classes: [], students: [], guardians: [], feeItems: [], installments: [], adjustments: [], payments: [], reminders: [], auditLog: [], session: null };
  }
}

export function saveDatabase(database: Database): void {
  persist(database);
}

function persist(database: Database): void {
  const path = storePath();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(database, null, 2), "utf8");
}

function log(
  database: Database,
  userId: ID,
  schoolId: ID | null,
  action: string,
  entity: string,
  entityId: ID | null,
  details: Record<string, unknown>,
): void {
  const entry: AuditEntry = {
    id: randomUUID(),
    schoolId,
    userId,
    action,
    entity,
    entityId,
    details,
    at: new Date().toISOString(),
  };
  database.auditLog.push(entry);
}

function buildGuardians(
  database: Database,
  schoolId: ID,
  studentId: ID,
  guardians: Array<{ fullName: string; phoneRaw: string; whatsappConsent: boolean; consentDate: string | null; isPrimary?: boolean }>,
): void {
  guardians.forEach((input, index) => {
    const phone = input.phoneRaw ? normalizeBeninPhone(input.phoneRaw) : { ok: false as const, error: "" };
    const guardian: Guardian = {
      id: randomUUID(),
      schoolId,
      studentId,
      fullName: input.fullName,
      phoneRaw: input.phoneRaw,
      phoneE164: phone.ok ? phone.e164 : null,
      isPrimary: input.isPrimary ?? index === 0,
      whatsappConsent: input.whatsappConsent,
      consentDate: input.whatsappConsent ? input.consentDate : null,
    };
    database.guardians.push(guardian);
  });
}

function applyDomainAction(database: Database, schoolId: ID, userId: ID, action: DomainAction): ID | null {
  const now = new Date().toISOString();
  const today = dateInTimeZone(new Date(), process.env.APP_TIMEZONE || "Africa/Porto-Novo");

  switch (action.type) {
    case "createAcademicYear": {
      const item: AcademicYear = { id: randomUUID(), schoolId, ...action.input, isCurrent: action.input.isCurrent };
      if (item.isCurrent) database.academicYears.forEach((year) => (year.isCurrent = false));
      database.academicYears.push(item);
      log(database, userId, schoolId, "academic_year.create", "academic_year", item.id, { label: item.label });
      break;
    }
    case "setCurrentAcademicYear": {
      database.academicYears.forEach((year) => (year.isCurrent = year.id === action.academicYearId));
      log(database, userId, schoolId, "academic_year.set_current", "academic_year", action.academicYearId, {});
      break;
    }
    case "createClass": {
      const item: SchoolClass = { id: randomUUID(), schoolId, ...action.input };
      database.classes.push(item);
      log(database, userId, schoolId, "class.create", "class", item.id, { name: item.name });
      break;
    }
    case "setFeeItem": {
      const existing = database.feeItems.find(
        (item) => item.schoolId === schoolId && item.classId === action.input.classId && item.label === action.input.label,
      );
      if (existing) existing.amountXof = action.input.amountXof;
      else database.feeItems.push({ id: randomUUID(), schoolId, ...action.input });
      log(database, userId, schoolId, "fee_item.set", "fee_item", existing?.id ?? null, {
        classId: action.input.classId,
        label: action.input.label,
      });
      break;
    }
    case "createStudent": {
      const item: Student = {
        id: randomUUID(),
        schoolId,
        firstName: action.input.firstName,
        lastName: action.input.lastName,
        classId: action.input.classId,
        status: "active",
        createdAt: now,
      };
      database.students.push(item);
      buildGuardians(database, schoolId, item.id, action.input.guardians);
      log(database, userId, schoolId, "student.create", "student", item.id, { classId: item.classId });
      break;
    }
    case "updateStudent": {
      const item = database.students.find((student) => student.id === action.studentId && student.schoolId === schoolId);
      if (!item) throw new Error("Élève introuvable.");
      item.firstName = action.input.firstName;
      item.lastName = action.input.lastName;
      item.classId = action.input.classId;
      database.guardians = database.guardians.filter((guardian) => guardian.studentId !== item.id);
      buildGuardians(database, schoolId, item.id, action.input.guardians);
      log(database, userId, schoolId, "student.update", "student", item.id, { classId: item.classId });
      break;
    }
    case "archiveStudent": {
      const item = database.students.find((student) => student.id === action.studentId && student.schoolId === schoolId);
      if (!item) throw new Error("Élève introuvable.");
      item.status = "left";
      log(database, userId, schoolId, "student.archive", "student", item.id, {});
      break;
    }
    case "importStudents": {
      const targetClass = database.classes.find(
        (item) => item.schoolId === schoolId && item.name.toLowerCase() === action.className.toLowerCase(),
      );
      if (!targetClass) throw new Error(`Classe « ${action.className} » introuvable.`);
      const validRows = action.rows.filter((row) => !row.error);
      validRows.forEach((row) => {
        const student: Student = {
          id: randomUUID(),
          schoolId,
          firstName: row.firstName,
          lastName: row.lastName,
          classId: targetClass.id,
          status: "active",
          createdAt: now,
        };
        database.students.push(student);
        buildGuardians(database, schoolId, student.id, [
          {
            fullName: row.guardianName,
            phoneRaw: row.guardianPhone,
            whatsappConsent: true,
            consentDate: today,
            isPrimary: true,
          },
        ]);
      });
      log(database, userId, schoolId, "student.import", "student", null, {
        className: action.className,
        imported: validRows.length,
      });
      break;
    }
    case "generateInstallments": {
      const fees = database.feeItems.filter(
        (item) => item.schoolId === schoolId && item.classId === action.input.classId,
      );
      if (fees.length === 0) throw new Error("Définissez d'abord le barème de cette classe.");
      const total = fees.reduce((sum, item) => sum + item.amountXof, 0);
      const amounts = generateInstallmentAmounts(total, action.input.count);
      const dates = generateDueDates(action.input.firstDueDate, action.input.count, action.input.intervalDays);
      const students = database.students.filter(
        (student) => student.schoolId === schoolId && student.classId === action.input.classId && student.status === "active",
      );
      students.forEach((student) => {
        database.installments = database.installments.filter((item) => item.studentId !== student.id);
        amounts.forEach((amount, index) => {
          const installment: Installment = {
            id: randomUUID(),
            schoolId,
            studentId: student.id,
            label: action.input.label,
            dueDate: dates[index],
            amountXof: amount,
            position: index + 1,
          };
          database.installments.push(installment);
        });
      });
      log(database, userId, schoolId, "installment.generate", "installment", null, {
        classId: action.input.classId,
        count: action.input.count,
        students: students.length,
      });
      break;
    }
    case "createAdjustment": {
      const item: Adjustment = { id: randomUUID(), schoolId, ...action.input, createdAt: now };
      database.adjustments.push(item);
      log(database, userId, schoolId, "adjustment.create", "adjustment", item.id, {
        studentId: item.studentId,
        amountXof: item.amountXof,
      });
      break;
    }
    case "recordPayment": {
      const item: Payment = {
        id: randomUUID(),
        schoolId,
        studentId: action.input.studentId,
        paidAt: action.input.paidAt,
        amountXof: action.input.amountXof,
        method: action.input.method,
        reference: action.input.reference,
        recordedBy: userId,
        status: "valid",
        reversedOf: null,
        reversalReason: null,
        createdAt: now,
      };
      database.payments.push(item);
      log(database, userId, schoolId, "payment.record", "payment", item.id, {
        studentId: item.studentId,
        amountXof: item.amountXof,
        method: item.method,
      });
      return item.id;
    }
    case "reversePayment": {
      const item = database.payments.find((payment) => payment.id === action.paymentId && payment.schoolId === schoolId);
      if (!item) throw new Error("Paiement introuvable.");
      if (item.status === "reversed") throw new Error("Ce paiement est déjà annulé.");
      item.status = "reversed";
      item.reversalReason = action.reason;
      log(database, userId, schoolId, "payment.reverse", "payment", item.id, {
        studentId: item.studentId,
        reason: action.reason,
      });
      break;
    }
    case "createReminder": {
      const item: Reminder = {
        id: randomUUID(),
        schoolId,
        ...action.input,
        openedAt: now,
        confirmedSentAt: null,
        createdBy: userId,
        createdAt: now,
      };
      database.reminders.push(item);
      log(database, userId, schoolId, "reminder.open", "reminder", item.id, {
        studentId: item.studentId,
        ruleKey: item.ruleKey,
      });
      break;
    }
    case "confirmReminderSent": {
      const item = database.reminders.find((reminder) => reminder.id === action.reminderId && reminder.schoolId === schoolId);
      if (!item) throw new Error("Rappel introuvable.");
      item.confirmedSentAt = now;
      log(database, userId, schoolId, "reminder.confirm", "reminder", item.id, {});
      break;
    }
    case "updateSchoolSettings": {
      const school = database.schools.find((item) => item.id === schoolId);
      if (!school) throw new Error("École introuvable.");
      school.settings = action.input;
      log(database, userId, schoolId, "school.settings_update", "school", schoolId, {});
      break;
    }
    case "createStaff": {
      const item: Profile = {
        id: randomUUID(),
        schoolId,
        fullName: action.input.fullName,
        email: action.input.email,
        role: action.input.role,
      };
      database.profiles.push(item);
      log(database, userId, schoolId, "staff.create", "profile", item.id, { role: item.role });
      break;
    }
  }
  return null;
}

function applyGlobalAction(database: Database, userId: ID, action: GlobalAction): void {
  switch (action.type) {
    case "createSchool": {
      const school: School = {
        id: randomUUID(),
        name: action.input.name,
        phone: action.input.phone,
        city: action.input.city,
        subscriptionStatus: action.input.subscriptionStatus,
        trialEndsAt: action.input.trialEndsAt,
        settings: structuredClone(DEFAULT_SCHOOL_SETTINGS),
        createdAt: new Date().toISOString(),
      };
      database.schools.push(school);
      database.profiles.push({
        id: randomUUID(),
        schoolId: school.id,
        fullName: action.input.directorName,
        email: action.input.directorEmail,
        role: "director",
      });
      log(database, userId, null, "school.create", "school", school.id, { name: school.name });
      break;
    }
    case "setSchoolSubscription": {
      const school = database.schools.find((item) => item.id === action.schoolId);
      if (!school) throw new Error("École introuvable.");
      school.subscriptionStatus = action.subscriptionStatus;
      school.trialEndsAt = action.trialEndsAt;
      log(database, userId, school.id, "school.subscription", "school", school.id, {
        status: action.subscriptionStatus,
      });
      break;
    }
    case "setPlatformAdmin": {
      database.platformAdmins = [
        ...database.platformAdmins.filter((item) => item.userId !== action.userId),
        { userId: action.userId, email: action.email },
      ];
      log(database, userId, null, "platform_admin.set", "platform_admin", action.userId, {});
      break;
    }
  }
}

export function createLocalRepository(): AppRepository {
  return {
    async getSession() {
      return loadDatabase().session ?? null;
    },
    async signIn(email, password) {
      if (password.trim().length < 4) throw new Error("Mot de passe trop court (4 caractères minimum).");
      const database = loadDatabase();
      const profile = database.profiles.find((item) => item.email.toLowerCase() === email.trim().toLowerCase());
      if (!profile) throw new Error("Adresse e-mail inconnue.");
      const session: Session = {
        userId: profile.id,
        email: profile.email,
        fullName: profile.fullName,
        role: profile.role,
        schoolId: profile.schoolId,
      };
      database.session = session;
      persist(database);
      return session;
    },
    async signOut() {
      const database = loadDatabase();
      database.session = null;
      persist(database);
    },
    async getAdminSnapshot(): Promise<AdminSnapshot> {
      const database = loadDatabase();
      return {
        schools: database.schools,
        profiles: database.profiles,
        platformAdmins: database.platformAdmins,
      };
    },
    async getSnapshot(schoolId): Promise<SchoolSnapshot> {
      const database = loadDatabase();
      const school = database.schools.find((item) => item.id === schoolId);
      if (!school) throw new Error("École introuvable.");
      const scoped = <T extends { schoolId: ID | null }>(items: T[]): T[] => items.filter((item) => item.schoolId === schoolId);
      return {
        school,
        profiles: scoped(database.profiles),
        academicYears: scoped(database.academicYears),
        classes: scoped(database.classes),
        students: scoped(database.students),
        guardians: scoped(database.guardians),
        feeItems: scoped(database.feeItems as FeeItem[]),
        installments: scoped(database.installments as Installment[]),
        adjustments: scoped(database.adjustments as Adjustment[]),
        payments: scoped(database.payments as Payment[]),
        reminders: scoped(database.reminders as Reminder[]),
        auditLog: scoped(database.auditLog),
      };
    },
    async apply(schoolId, userId, action: Action) {
      const database = loadDatabase();
      const createdId = applyDomainAction(database, schoolId, userId, action);
      persist(database);
      return createdId;
    },
    async applyGlobal(userId, action: GlobalAction) {
      const database = loadDatabase();
      applyGlobalAction(database, userId, action);
      persist(database);
    },
  };
}
