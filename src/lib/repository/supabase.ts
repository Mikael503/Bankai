import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";
import { DEFAULT_SCHOOL_SETTINGS } from "@/lib/domain/messages";
import { dateInTimeZone } from "@/lib/domain/dates";
import { generateDueDates, generateInstallmentAmounts } from "@/lib/domain/installments";
import { normalizeBeninPhone } from "@/lib/domain/phone";
import type {
  AcademicYear,
  Adjustment,
  AdminSnapshot,
  AppRepository,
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
  Session,
  Student,
} from "@/lib/types";

const ACCESS_COOKIE = "sf-access-token";
const REFRESH_COOKIE = "sf-refresh-token";

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) throw new Error("Supabase n'est pas configuré (voir .env.example).");
  return { url, anonKey };
}

function client(accessToken?: string | null): SupabaseClient {
  const { url, anonKey } = config();
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : undefined,
  });
}

async function token(): Promise<string | null> {
  const store = await cookies();
  return store.get(ACCESS_COOKIE)?.value ?? null;
}

async function scopedClient(forcedToken?: string): Promise<SupabaseClient> {
  return client(forcedToken ?? await token());
}

async function adminClient(): Promise<SupabaseClient> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error("Clé service_role manquante pour l'administration.");
  return createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function audit(
  db: SupabaseClient,
  userId: ID,
  schoolId: ID | null,
  action: string,
  entity: string,
  entityId: ID | null,
  details: Record<string, unknown>,
): Promise<void> {
  await db.from("audit_log").insert({
    user_id: userId,
    school_id: schoolId,
    action,
    entity,
    entity_id: entityId,
    details,
    at: new Date().toISOString(),
  }).throwOnError();
}

const schoolRow = (row: Record<string, unknown>): School => ({
  id: String(row.id),
  name: String(row.name),
  phone: String(row.phone ?? ""),
  city: String(row.city ?? ""),
  subscriptionStatus: row.subscription_status as School["subscriptionStatus"],
  trialEndsAt: row.trial_ends_at ? String(row.trial_ends_at) : null,
  settings: (row.settings as School["settings"]) ?? DEFAULT_SCHOOL_SETTINGS,
  createdAt: String(row.created_at),
  whatsappPhoneE164: row.whatsapp_phone_e164 ? String(row.whatsapp_phone_e164) : null,
  directorName: row.director_name ? String(row.director_name) : null,
  licencePaidAt: row.licence_paid_at ? String(row.licence_paid_at) : null,
  maintenanceDueAt: row.maintenance_due_at ? String(row.maintenance_due_at) : null,
  deletionMarkedAt: row.deletion_marked_at ? String(row.deletion_marked_at) : null,
});

const profileRow = (row: Record<string, unknown>): Profile => ({
  id: String(row.id),
  schoolId: String(row.school_id),
  fullName: String(row.full_name),
  email: String(row.email ?? ""),
  role: row.role as Profile["role"],
});

const yearRow = (row: Record<string, unknown>): AcademicYear => ({
  id: String(row.id),
  schoolId: String(row.school_id),
  label: String(row.label),
  startDate: String(row.start_date),
  endDate: String(row.end_date),
  isCurrent: Boolean(row.is_current),
});

const classRow = (row: Record<string, unknown>): SchoolClass => ({
  id: String(row.id),
  schoolId: String(row.school_id),
  academicYearId: String(row.academic_year_id),
  name: String(row.name),
});

const studentRow = (row: Record<string, unknown>): Student => ({
  id: String(row.id),
  schoolId: String(row.school_id),
  firstName: String(row.first_name),
  lastName: String(row.last_name),
  classId: String(row.class_id),
  status: row.status as Student["status"],
  createdAt: String(row.created_at),
});

const guardianRow = (row: Record<string, unknown>): Guardian => ({
  id: String(row.id),
  schoolId: String(row.school_id),
  studentId: String(row.student_id),
  fullName: String(row.full_name),
  phoneRaw: String(row.phone_raw),
  phoneE164: row.phone_e164 ? String(row.phone_e164) : null,
  isPrimary: Boolean(row.is_primary),
  whatsappConsent: Boolean(row.whatsapp_consent),
  consentDate: row.consent_date ? String(row.consent_date) : null,
});

const feeRow = (row: Record<string, unknown>): FeeItem => ({
  id: String(row.id),
  schoolId: String(row.school_id),
  classId: String(row.class_id),
  label: String(row.label),
  amountXof: Number(row.amount_xof),
});

const installmentRow = (row: Record<string, unknown>): Installment => ({
  id: String(row.id),
  schoolId: String(row.school_id),
  studentId: String(row.student_id),
  label: String(row.label),
  dueDate: String(row.due_date),
  amountXof: Number(row.amount_xof),
  position: Number(row.position),
});

const adjustmentRow = (row: Record<string, unknown>): Adjustment => ({
  id: String(row.id),
  schoolId: String(row.school_id),
  studentId: String(row.student_id),
  amountXof: Number(row.amount_xof),
  reason: String(row.reason),
  createdAt: String(row.created_at),
});

const paymentRow = (row: Record<string, unknown>): Payment => ({
  id: String(row.id),
  schoolId: String(row.school_id),
  studentId: String(row.student_id),
  paidAt: String(row.paid_at),
  amountXof: Number(row.amount_xof),
  method: row.method as Payment["method"],
  reference: row.reference ? String(row.reference) : null,
  recordedBy: String(row.recorded_by),
  status: row.status as Payment["status"],
  reversedOf: row.reversed_of ? String(row.reversed_of) : null,
  reversalReason: row.reversal_reason ? String(row.reversal_reason) : null,
  createdAt: String(row.created_at),
});

const reminderRow = (row: Record<string, unknown>): Reminder => ({
  id: String(row.id),
  schoolId: String(row.school_id),
  studentId: String(row.student_id),
  installmentId: String(row.installment_id),
  ruleKey: row.rule_key as Reminder["ruleKey"],
  messageText: String(row.message_text),
  openedAt: row.opened_at ? String(row.opened_at) : null,
  confirmedSentAt: row.confirmed_sent_at ? String(row.confirmed_sent_at) : null,
  createdBy: String(row.created_by),
  createdAt: String(row.created_at),
});

async function resolveSession(db: SupabaseClient, userId: ID, email: string): Promise<Session> {
  const { data: profile } = await db.from("profiles").select("*").eq("id", userId).maybeSingle();
  const { data: admin } = await db.from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle();
  const mapped = profile ? profileRow(profile as Record<string, unknown>) : null;
  return {
    userId,
    email,
    fullName: mapped?.fullName ?? email,
    role: admin ? "platform_admin" : mapped?.role ?? "secretary",
    schoolId: mapped?.schoolId ?? null,
  };
}

async function insertGuardians(
  db: SupabaseClient,
  schoolId: ID,
  studentId: ID,
  guardians: Array<{ fullName: string; phoneRaw: string; whatsappConsent: boolean; consentDate: string | null; isPrimary?: boolean }>,
): Promise<void> {
  const rows = guardians.map((input, index) => {
    const phone = input.phoneRaw ? normalizeBeninPhone(input.phoneRaw) : { ok: false as const, error: "" };
    return {
      school_id: schoolId,
      student_id: studentId,
      full_name: input.fullName,
      phone_raw: input.phoneRaw,
      phone_e164: phone.ok ? phone.e164 : null,
      is_primary: input.isPrimary ?? index === 0,
      whatsapp_consent: input.whatsappConsent,
      consent_date: input.whatsappConsent ? input.consentDate : null,
    };
  });
  if (rows.length > 0) await db.from("guardians").insert(rows).throwOnError();
}

/** Un jeton forcé permet au cron et aux webhooks de lire sans cookie de session. */
export function createSupabaseRepository(forcedToken?: string): AppRepository {
  const scoped = () => scopedClient(forcedToken);
  return {
    async getSession() {
      const accessToken = await token();
      if (!accessToken) return null;
      const db = client(accessToken);
      const { data, error } = await db.auth.getUser(accessToken);
      if (error || !data.user) return null;
      return resolveSession(db, data.user.id, data.user.email ?? "");
    },
    async signIn(email, password) {
      const db = client();
      const { data, error } = await db.auth.signInWithPassword({ email, password });
      if (error) throw new Error("Identifiants incorrects.");
      if (!data.session) throw new Error("Connexion impossible.");
      const store = await cookies();
      store.set(ACCESS_COOKIE, data.session.access_token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
      store.set(REFRESH_COOKIE, data.session.refresh_token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
      return resolveSession(db, data.user.id, data.user.email ?? "");
    },
    async signOut() {
      await client(await token()).auth.signOut();
      const store = await cookies();
      store.delete(ACCESS_COOKIE);
      store.delete(REFRESH_COOKIE);
    },
    async getAdminSnapshot(): Promise<AdminSnapshot> {
      const db = await adminClient();
      const [schools, profiles, admins] = await Promise.all([
        db.from("schools").select("*").throwOnError(),
        db.from("profiles").select("*").throwOnError(),
        db.from("platform_admins").select("*").throwOnError(),
      ]);
      return {
        schools: (schools.data ?? []).map((row) => schoolRow(row as Record<string, unknown>)),
        profiles: (profiles.data ?? []).map((row) => profileRow(row as Record<string, unknown>)),
        platformAdmins: (admins.data ?? []).map((row) => ({
          userId: String((row as Record<string, unknown>).user_id),
          email: String((row as Record<string, unknown>).email ?? ""),
        })),
      };
    },
    async getSnapshot(schoolId): Promise<SchoolSnapshot> {
      const db = await scoped();
      const [school, profiles, years, classes, students, guardians, fees, installments, adjustments, payments, reminders, auditLog] =
        await Promise.all([
          db.from("schools").select("*").eq("id", schoolId).single().throwOnError(),
          db.from("profiles").select("*").eq("school_id", schoolId).throwOnError(),
          db.from("academic_years").select("*").eq("school_id", schoolId).throwOnError(),
          db.from("classes").select("*").eq("school_id", schoolId).throwOnError(),
          db.from("students").select("*").eq("school_id", schoolId).throwOnError(),
          db.from("guardians").select("*").eq("school_id", schoolId).throwOnError(),
          db.from("fee_items").select("*").eq("school_id", schoolId).throwOnError(),
          db.from("installments").select("*").eq("school_id", schoolId).throwOnError(),
          db.from("adjustments").select("*").eq("school_id", schoolId).throwOnError(),
          db.from("payments").select("*").eq("school_id", schoolId).throwOnError(),
          db.from("reminders").select("*").eq("school_id", schoolId).throwOnError(),
          db.from("audit_log").select("*").eq("school_id", schoolId).order("at", { ascending: false }).throwOnError(),
        ]);

      return {
        school: schoolRow(school.data as Record<string, unknown>),
        profiles: (profiles.data ?? []).map((row) => profileRow(row as Record<string, unknown>)),
        academicYears: (years.data ?? []).map((row) => yearRow(row as Record<string, unknown>)),
        classes: (classes.data ?? []).map((row) => classRow(row as Record<string, unknown>)),
        students: (students.data ?? []).map((row) => studentRow(row as Record<string, unknown>)),
        guardians: (guardians.data ?? []).map((row) => guardianRow(row as Record<string, unknown>)),
        feeItems: (fees.data ?? []).map((row) => feeRow(row as Record<string, unknown>)),
        installments: (installments.data ?? []).map((row) => installmentRow(row as Record<string, unknown>)),
        adjustments: (adjustments.data ?? []).map((row) => adjustmentRow(row as Record<string, unknown>)),
        payments: (payments.data ?? []).map((row) => paymentRow(row as Record<string, unknown>)),
        reminders: (reminders.data ?? []).map((row) => reminderRow(row as Record<string, unknown>)),
        auditLog: (auditLog.data ?? []).map((row) => ({
          id: String(row.id),
          schoolId: String(row.school_id),
          userId: String(row.user_id),
          action: String(row.action),
          entity: String(row.entity),
          entityId: row.entity_id ? String(row.entity_id) : null,
          details: (row.details ?? {}) as Record<string, unknown>,
          at: String(row.at),
        })),
      };
    },
    async apply(schoolId, userId, action: DomainAction) {
      const db = await scoped();
      const now = new Date().toISOString();
      const today = dateInTimeZone(new Date(), process.env.APP_TIMEZONE || "Africa/Porto-Novo");

      switch (action.type) {
        case "createAcademicYear": {
          if (action.input.isCurrent) {
            await db.from("academic_years").update({ is_current: false }).eq("school_id", schoolId).throwOnError();
          }
          const { data } = await db.from("academic_years").insert({
            school_id: schoolId,
            label: action.input.label,
            start_date: action.input.startDate,
            end_date: action.input.endDate,
            is_current: action.input.isCurrent,
          }).select("id").single().throwOnError();
          await audit(db, userId, schoolId, "academic_year.create", "academic_year", String(data.id), { label: action.input.label });
          break;
        }
        case "setCurrentAcademicYear": {
          await db.from("academic_years").update({ is_current: false }).eq("school_id", schoolId).throwOnError();
          await db.from("academic_years").update({ is_current: true }).eq("id", action.academicYearId).eq("school_id", schoolId).throwOnError();
          await audit(db, userId, schoolId, "academic_year.set_current", "academic_year", action.academicYearId, {});
          break;
        }
        case "createClass": {
          const { data } = await db.from("classes").insert({
            school_id: schoolId,
            academic_year_id: action.input.academicYearId,
            name: action.input.name,
          }).select("id").single().throwOnError();
          await audit(db, userId, schoolId, "class.create", "class", String(data.id), { name: action.input.name });
          break;
        }
        case "setFeeItem": {
          const { data: existing } = await db.from("fee_items").select("id").eq("school_id", schoolId).eq("class_id", action.input.classId).eq("label", action.input.label).maybeSingle();
          const id = existing ? String(existing.id) : randomUUID();
          await db.from("fee_items").upsert({
            id,
            school_id: schoolId,
            class_id: action.input.classId,
            label: action.input.label,
            amount_xof: action.input.amountXof,
          }).throwOnError();
          await audit(db, userId, schoolId, "fee_item.set", "fee_item", id, { classId: action.input.classId, label: action.input.label });
          break;
        }
        case "createStudent": {
          const { data } = await db.from("students").insert({
            school_id: schoolId,
            first_name: action.input.firstName,
            last_name: action.input.lastName,
            class_id: action.input.classId,
            status: "active",
          }).select("id").single().throwOnError();
          await insertGuardians(db, schoolId, String(data.id), action.input.guardians);
          await audit(db, userId, schoolId, "student.create", "student", String(data.id), { classId: action.input.classId });
          break;
        }
        case "updateStudent": {
          await db.from("students").update({
            first_name: action.input.firstName,
            last_name: action.input.lastName,
            class_id: action.input.classId,
          }).eq("id", action.studentId).eq("school_id", schoolId).throwOnError();
          await db.from("guardians").delete().eq("student_id", action.studentId).eq("school_id", schoolId).throwOnError();
          await insertGuardians(db, schoolId, action.studentId, action.input.guardians);
          await audit(db, userId, schoolId, "student.update", "student", action.studentId, { classId: action.input.classId });
          break;
        }
        case "archiveStudent": {
          await db.from("students").update({ status: "left" }).eq("id", action.studentId).eq("school_id", schoolId).throwOnError();
          await audit(db, userId, schoolId, "student.archive", "student", action.studentId, {});
          break;
        }
        case "importStudents": {
          const { data: classRowData } = await db.from("classes").select("id").eq("school_id", schoolId).ilike("name", action.className).single().throwOnError();
          const classId = String(classRowData.id);
          for (const row of action.rows.filter((item) => !item.error)) {
            const { data } = await db.from("students").insert({
              school_id: schoolId,
              first_name: row.firstName,
              last_name: row.lastName,
              class_id: classId,
              status: "active",
            }).select("id").single().throwOnError();
            await insertGuardians(db, schoolId, String(data.id), [
              { fullName: row.guardianName, phoneRaw: row.guardianPhone, whatsappConsent: true, consentDate: today, isPrimary: true },
            ]);
          }
          await audit(db, userId, schoolId, "student.import", "student", null, { className: action.className, imported: action.rows.filter((row) => !row.error).length });
          break;
        }
        case "generateInstallments": {
          const { data: feeRows } = await db.from("fee_items").select("amount_xof").eq("school_id", schoolId).eq("class_id", action.input.classId).throwOnError();
          if (!feeRows || feeRows.length === 0) throw new Error("Définissez d'abord le barème de cette classe.");
          const total = feeRows.reduce((sum, row) => sum + Number(row.amount_xof), 0);
          const amounts = generateInstallmentAmounts(total, action.input.count);
          const dates = generateDueDates(action.input.firstDueDate, action.input.count, action.input.intervalDays);
          const { data: studentRows } = await db.from("students").select("id").eq("school_id", schoolId).eq("class_id", action.input.classId).eq("status", "active").throwOnError();
          for (const student of studentRows ?? []) {
            await db.from("installments").delete().eq("student_id", String(student.id)).eq("school_id", schoolId).throwOnError();
            await db.from("installments").insert(
              amounts.map((amount, index) => ({
                school_id: schoolId,
                student_id: String(student.id),
                label: action.input.label,
                due_date: dates[index],
                amount_xof: amount,
                position: index + 1,
              })),
            ).throwOnError();
          }
          await audit(db, userId, schoolId, "installment.generate", "installment", null, { classId: action.input.classId, count: action.input.count, students: studentRows?.length ?? 0 });
          break;
        }
        case "createAdjustment": {
          const { data } = await db.from("adjustments").insert({
            school_id: schoolId,
            student_id: action.input.studentId,
            amount_xof: action.input.amountXof,
            reason: action.input.reason,
          }).select("id").single().throwOnError();
          await audit(db, userId, schoolId, "adjustment.create", "adjustment", String(data.id), { studentId: action.input.studentId, amountXof: action.input.amountXof });
          break;
        }
        case "recordPayment": {
          const { data } = await db.from("payments").insert({
            school_id: schoolId,
            student_id: action.input.studentId,
            paid_at: action.input.paidAt,
            amount_xof: action.input.amountXof,
            method: action.input.method,
            reference: action.input.reference,
            recorded_by: userId,
            status: "valid",
          }).select("id").single().throwOnError();
          await audit(db, userId, schoolId, "payment.record", "payment", String(data.id), { studentId: action.input.studentId, amountXof: action.input.amountXof, method: action.input.method });
          return String(data.id);
        }
        case "reversePayment": {
          await db.from("payments").update({ status: "reversed", reversal_reason: action.reason })
            .eq("id", action.paymentId).eq("school_id", schoolId).eq("status", "valid").throwOnError();
          await audit(db, userId, schoolId, "payment.reverse", "payment", action.paymentId, { reason: action.reason });
          break;
        }
        case "createReminder": {
          const { data } = await db.from("reminders").insert({
            school_id: schoolId,
            student_id: action.input.studentId,
            installment_id: action.input.installmentId,
            rule_key: action.input.ruleKey,
            message_text: action.input.messageText,
            opened_at: now,
            created_by: userId,
          }).select("id").single().throwOnError();
          await audit(db, userId, schoolId, "reminder.open", "reminder", String(data.id), { studentId: action.input.studentId, ruleKey: action.input.ruleKey });
          break;
        }
        case "confirmReminderSent": {
          await db.from("reminders").update({ confirmed_sent_at: now }).eq("id", action.reminderId).eq("school_id", schoolId).throwOnError();
          await audit(db, userId, schoolId, "reminder.confirm", "reminder", action.reminderId, {});
          break;
        }
        case "updateSchoolSettings": {
          await db.from("schools").update({ settings: action.input }).eq("id", schoolId).throwOnError();
          await audit(db, userId, schoolId, "school.settings_update", "school", schoolId, {});
          break;
        }
        case "createStaff": {
          const { data } = await db.from("profiles").insert({
            school_id: schoolId,
            full_name: action.input.fullName,
            email: action.input.email,
            role: action.input.role,
          }).select("id").single().throwOnError();
          await audit(db, userId, schoolId, "staff.create", "profile", String(data.id), { role: action.input.role });
          break;
        }
      }
      return null;
    },
    async applyGlobal(userId, action: GlobalAction) {
      const db = await adminClient();
      switch (action.type) {
        case "createSchool": {
          const { data: school } = await db.from("schools").insert({
            name: action.input.name,
            phone: action.input.phone,
            city: action.input.city,
            subscription_status: action.input.subscriptionStatus,
            trial_ends_at: action.input.trialEndsAt,
            settings: DEFAULT_SCHOOL_SETTINGS,
          }).select("id").single().throwOnError();
          await db.from("profiles").insert({
            school_id: String(school.id),
            full_name: action.input.directorName,
            email: action.input.directorEmail,
            role: "director",
          }).throwOnError();
          await audit(db, userId, String(school.id), "school.create", "school", String(school.id), { name: action.input.name });
          break;
        }
        case "setSchoolSubscription": {
          await db.from("schools").update({
            subscription_status: action.subscriptionStatus,
            trial_ends_at: action.trialEndsAt,
          }).eq("id", action.schoolId).throwOnError();
          await audit(db, userId, action.schoolId, "school.subscription", "school", action.schoolId, { status: action.subscriptionStatus });
          break;
        }
        case "setPlatformAdmin": {
          await db.from("platform_admins").upsert({ user_id: action.userId, email: action.email }).throwOnError();
          await audit(db, userId, null, "platform_admin.set", "platform_admin", action.userId, {});
          break;
        }
      }
    },
  };
}
