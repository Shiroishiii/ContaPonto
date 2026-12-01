import bcrypt from "bcrypt";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const DEMO_CNPJ = "12.345.678/0001-90";
const DEMO_PASSWORD = "Demo123!";

function recentWeekdays(count) {
  const days = [];
  const date = todayInCompanyTimezone();

  while (days.length < count) {
    const weekday = date.getUTCDay();
    if (weekday !== 0 && weekday !== 6) days.push(new Date(date));
    date.setUTCDate(date.getUTCDate() - 1);
  }

  return days.reverse();
}

function atTime(date, time) {
  const [hours, minutes] = time.split(":").map(Number);
  const result = new Date(date);
  // Brasilia is UTC-3; store the demonstration punch at the matching UTC instant.
  result.setUTCHours(hours + 3, minutes, 0, 0);
  return result;
}

function todayInCompanyTimezone() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return new Date(`${values.year}-${values.month}-${values.day}T00:00:00.000Z`);
}

async function clearDemoData(companyId) {
  await prisma.correctionRequest.deleteMany({ where: { companyId } });
  await prisma.manualPunchRequest.deleteMany({ where: { companyId } });
  await prisma.timeRecord.deleteMany({ where: { companyId } });
  await prisma.faceVerificationAttempt.deleteMany({ where: { companyId } });
  await prisma.biometricProfile.deleteMany({ where: { companyId } });
  await prisma.auditLog.deleteMany({ where: { companyId } });

  const employees = await prisma.employee.findMany({
    where: { companyId },
    select: { id: true },
  });
  const employeeIds = employees.map(({ id }) => id);

  if (employeeIds.length) {
    await prisma.employeeSchedule.deleteMany({
      where: { employeeId: { in: employeeIds } },
    });
    await prisma.employee.deleteMany({ where: { id: { in: employeeIds } } });
  }

  await prisma.workSchedule.deleteMany({ where: { companyId } });
  await prisma.user.deleteMany({ where: { companyId } });
}

async function main() {
  const company = await prisma.company.upsert({
    where: { cnpj: DEMO_CNPJ },
    update: {
      name: "Acme Tecnologia (Demonstração)",
      timezone: "America/Sao_Paulo",
      latitude: -23.55052,
      longitude: -46.633308,
      radiusMeters: 150,
    },
    create: {
      name: "Acme Tecnologia (Demonstração)",
      cnpj: DEMO_CNPJ,
      timezone: "America/Sao_Paulo",
      latitude: -23.55052,
      longitude: -46.633308,
      radiusMeters: 150,
    },
  });

  await clearDemoData(company.id);

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const admin = await prisma.user.create({
    data: {
      companyId: company.id,
      name: "Mariana Costa",
      email: "admin@demo.contaponto.com",
      passwordHash,
      role: "ADMIN",
    },
  });

  const schedule = await prisma.workSchedule.create({
    data: {
      companyId: company.id,
      name: "Comercial (segunda a sexta)",
      description: "Jornada de demonstração: 09h às 18h, com 1h de intervalo.",
      days: {
        create: [1, 2, 3, 4, 5].map((weekday) => ({
          weekday,
          startTime: "09:00",
          breakStartTime: "12:00",
          breakEndTime: "13:00",
          endTime: "18:00",
          expectedMinutes: 480,
        })),
      },
    },
  });

  const people = [
    { code: "DEMO-001", name: "Ana Souza", email: "ana@demo.contaponto.com", position: "Analista Financeira", cpf: "529.982.247-25", phone: "(11) 99911-1001" },
    { code: "DEMO-002", name: "Bruno Lima", email: "bruno@demo.contaponto.com", position: "Desenvolvedor", cpf: "111.444.777-35", phone: "(11) 99911-1002" },
    { code: "DEMO-003", name: "Carla Mendes", email: "carla@demo.contaponto.com", position: "Designer", cpf: "935.411.347-80", phone: "(11) 99911-1003" },
    { code: "DEMO-004", name: "Diego Alves", email: "diego@demo.contaponto.com", position: "Atendimento", cpf: "168.995.350-09", phone: "(11) 99911-1004" },
    { code: "DEMO-005", name: "Fernanda Rocha", email: "fernanda@demo.contaponto.com", position: "Recursos Humanos", cpf: "123.456.789-09", phone: "(11) 99911-1005", status: "ON_LEAVE" },
  ];

  const employees = [];
  for (const person of people) {
    const user = await prisma.user.create({
      data: {
        companyId: company.id,
        name: person.name,
        email: person.email,
        passwordHash,
        role: "EMPLOYEE",
      },
    });
    const employee = await prisma.employee.create({
      data: {
        companyId: company.id,
        userId: user.id,
        employeeCode: person.code,
        fullName: person.name,
        cpf: person.cpf,
        phone: person.phone,
        position: person.position,
        admissionDate: new Date("2023-02-01T00:00:00.000Z"),
        status: person.status ?? "ACTIVE",
      },
    });
    employees.push(employee);
    await prisma.employeeSchedule.create({
      data: {
        employeeId: employee.id,
        scheduleId: schedule.id,
        startDate: new Date("2023-02-01T00:00:00.000Z"),
      },
    });
  }

  const weekdays = recentWeekdays(15);
  const punches = [];
  for (const [index, employee] of employees.entries()) {
    for (const [dayIndex, day] of weekdays.entries()) {
      // A solicitação pendente representa o dia atual sem marcação completa de Ana.
      const omitLastPunch = index === 0 && dayIndex === weekdays.length - 1;
      const lateBy = index === 1 && dayIndex % 5 === 0 ? 12 : 0;
      const entries = [
        ["ENTRY", `09:${String(lateBy).padStart(2, "0")}`],
        ["BREAK_START", "12:00"],
        ["BREAK_END", "13:00"],
        ["EXIT", "18:00"],
      ];

      for (const [type, time] of entries) {
        if (omitLastPunch && type === "EXIT") continue;
        punches.push({
          companyId: company.id,
          employeeId: employee.id,
          type,
          recordedAt: atTime(day, time),
          source: "WEB",
        });
      }
    }
  }
  await prisma.timeRecord.createMany({ data: punches });

  const ana = employees[0];
  const today = todayInCompanyTimezone();
  const todayWeekday = today.getUTCDay();
  if (todayWeekday !== 0 && todayWeekday !== 6) {
    await prisma.correctionRequest.create({
      data: {
        companyId: company.id,
        employeeId: ana.id,
        action: "ADD_RECORD",
        requestedType: "EXIT",
        requestedAt: atTime(today, "18:00"),
        reason: "Esqueci de registrar a saída ao final do expediente.",
        status: "PENDING",
      },
    });
  }

  await prisma.auditLog.create({
    data: {
      companyId: company.id,
      userId: admin.id,
      action: "DEMO_DATA_SEEDED",
      entity: "Company",
      entityId: String(company.id),
      details: { employeeCount: employees.length, punchCount: punches.length },
    },
  });

  console.log("Dados de demonstração criados.");
  console.log(`Empresa: ${company.name}`);
  console.log(`Admin: admin@demo.contaponto.com / ${DEMO_PASSWORD}`);
  console.log(`Funcionários: ${people.map(({ email }) => email).join(", ")}`);
  console.log(`Senha de todas as contas: ${DEMO_PASSWORD}`);
}

main()
  .catch((error) => {
    console.error("Falha ao criar dados de demonstração:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
