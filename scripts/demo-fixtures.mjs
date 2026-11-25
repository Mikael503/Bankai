import { randomUUID } from "node:crypto";

const templates = {
  before_due: "Bonjour {parent}, rappel de l'école {ecole} : la tranche de {montant} FCFA pour {eleve} ({classe}) est due le {echeance}. Merci.",
  due_day: "Bonjour {parent}, la tranche de {montant} FCFA pour {eleve} ({classe}) est due aujourd'hui à l'école {ecole}. Merci.",
  late: "Bonjour {parent}, sauf erreur de notre part, il reste {montant} FCFA à régler pour {eleve} ({classe}) à l'école {ecole}. Merci de passer régulariser ou de nous contacter.",
  receipt: "École {ecole} : paiement de {montant} FCFA reçu le {date} pour {eleve}. Solde restant : {solde} FCFA. Merci.",
};

const schoolId = randomUUID();
const directorId = randomUUID();
const secretaryId = randomUUID();
const yearId = randomUUID();
const classIds = [randomUUID(), randomUUID(), randomUUID()];
const classNames = ["6e", "5e", "4e"];
const firstNames = ["Awa", "Kofi", "Marie", "Yaya", "Chantal", "Ibrahima", "Sarah", "Jean", "Fatou", "Rescue", "Démo", "Luc", "Nadio", "Esther", "Omar", "Béatrice", "Sam", "Rachid", "Claire", "Moussa"];
const lastNames = ["Dossou", "Kpanou", "Sossou", "Gbedo", "Tossou", "Hounkpe", "Aholou", "Zossou", "Agbo", "Yehouenou", "Djan", "Kpokpo", "Assogba", "Vodounou", "Lokossou", "Sodjinou", "Houessou", "Gbadamassi", "Kodjo", "Adjovi"];
const guardianFirst = ["Mme", "M.", "Mme", "M."];

function isoDate(daysAgo) {
  const date = new Date(Date.UTC(2026, 9, 1 + daysAgo));
  return date.toISOString().slice(0, 10);
}

function fakePhone(index) {
  return `+229 01 00 00 ${String(Math.floor(index / 100)).padStart(2, "0")} ${String(index % 100).padStart(2, "0")}`;
}

const school = {
  id: schoolId,
  name: "École Démo Espoir",
  phone: "+229 01 00 00 00 01",
  city: "Cotonou",
  subscriptionStatus: "trial",
  trialEndsAt: "2027-01-31",
  settings: {
    reminderRules: { daysBefore: 3, dueDay: true, repeatEveryDays: 7, maxLateReminders: 3 },
    templates,
  },
  createdAt: isoDate(-200),
  isDemo: true,
};

const profiles = [
  { id: directorId, schoolId, fullName: "Directeur Démo", email: "directeur@demo.local", role: "director" },
  { id: secretaryId, schoolId, fullName: "Secrétaire Démo", email: "secretaire@demo.local", role: "secretary" },
];

const academicYears = [
  { id: yearId, schoolId, label: "2026-2027", startDate: "2026-09-01", endDate: "2027-07-31", isCurrent: true },
];

const classes = classNames.map((name, index) => ({
  id: classIds[index],
  schoolId,
  academicYearId: yearId,
  name,
}));

const feeItems = [
  { id: randomUUID(), schoolId, classId: classIds[0], label: "Inscription", amountXof: 25000 },
  { id: randomUUID(), schoolId, classId: classIds[0], label: "Scolarité", amountXof: 120000 },
  { id: randomUUID(), schoolId, classId: classIds[1], label: "Inscription", amountXof: 25000 },
  { id: randomUUID(), schoolId, classId: classIds[1], label: "Scolarité", amountXof: 135000 },
  { id: randomUUID(), schoolId, classId: classIds[2], label: "Inscription", amountXof: 25000 },
  { id: randomUUID(), schoolId, classId: classIds[2], label: "Scolarité", amountXof: 150000 },
];

const students = [];
const guardians = [];
const installments = [];
const adjustments = [];
const payments = [];
const reminders = [];

for (let index = 0; index < 40; index += 1) {
  const classIndex = index % 3;
  const firstName = firstNames[index % firstNames.length];
  const lastName = lastNames[Math.floor(index / 2) % lastNames.length];
  const studentId = randomUUID();
  const guardianId = randomUUID();
  const classId = classIds[classIndex];
  const consent = index % 7 !== 0;

  students.push({
    id: studentId,
    schoolId,
    firstName,
    lastName,
    classId,
    status: index === 39 ? "left" : "active",
    createdAt: isoDate(-150),
  });

  guardians.push({
    id: guardianId,
    schoolId,
    studentId,
    fullName: `${guardianFirst[index % 4]} ${lastName}`,
    phoneRaw: fakePhone(index),
    phoneE164: `+229010000${String(Math.floor(index / 100)).padStart(2, "0")}${String(index % 100).padStart(2, "0")}`,
    isPrimary: true,
    whatsappConsent: consent,
    consentDate: consent ? isoDate(-140) : null,
  });

  if (index % 11 === 0) {
    adjustments.push({
      id: randomUUID(),
      schoolId,
      studentId,
      amountXof: -5000,
      reason: "Remise démo sur présentation d'un dossier complet",
      createdAt: isoDate(-100),
    });
  }

  const fee = feeItems.find((item) => item.classId === classId && item.label === "Scolarité");
  const total = fee.amountXof;
  const base = Math.floor(total / 3);
  const amounts = [base, base, total - base * 2];
  amounts.forEach((amount, position) => {
    const dueDate = isoDate(-60 + position * 30);
    installments.push({
      id: randomUUID(),
      schoolId,
      studentId,
      label: `Tranche ${position + 1}/3`,
      dueDate,
      amountXof: amount,
      position: position + 1,
    });
  });

  const paidCount = index % 4;
  for (let paid = 0; paid < paidCount; paid += 1) {
    payments.push({
      id: randomUUID(),
      schoolId,
      studentId,
      paidAt: isoDate(-55 + paid * 20),
      amountXof: amounts[paid],
      method: paid % 2 === 0 ? "cash" : "mobile_money",
      reference: null,
      recordedBy: secretaryId,
      status: "valid",
      reversedOf: null,
      reversalReason: null,
      createdAt: isoDate(-55 + paid * 20),
    });
  }
}

const auditLog = [
  {
    id: randomUUID(),
    schoolId,
    userId: directorId,
    action: "demo.seed",
    entity: "school",
    entityId: schoolId,
    details: { students: students.length, classes: classes.length },
    at: isoDate(0),
  },
];

const database = {
  schools: [school],
  profiles,
  platformAdmins: [{ userId: directorId, email: "directeur@demo.local" }],
  academicYears,
  classes,
  students,
  guardians,
  feeItems,
  installments,
  adjustments,
  payments,
  reminders,
  auditLog,
  session: { userId: directorId, email: "directeur@demo.local", fullName: "Directeur Démo", role: "director", schoolId, isDemo: true },
};

export default database;

if (process.argv[1] && process.argv[1].endsWith("demo-fixtures.mjs")) {
  process.stdout.write(JSON.stringify(database, null, 2));
}
