import { prisma } from "@/lib/prisma";

const MAX_ATTEMPTS = 5;
const WINDOW_MINUTES = 15;

export async function isLoginBlocked(email: string) {
  const since = new Date(
    Date.now() - WINDOW_MINUTES * 60 * 1000
  );

  const attempts = await prisma.loginAttempt.count({
    where: {
      email: email.toLowerCase(),
      createdAt: { gte: since },
    },
  });

  return attempts >= MAX_ATTEMPTS;
}
export async function recordFailedLogin(
  email: string,
  ipAddress: string
) {
  await prisma.loginAttempt.create({
    data: {
      email: email.toLowerCase(),
      ipAddress,
    },
  });
}
export async function resetFailedLogins(email: string) {
  await prisma.loginAttempt.deleteMany({
    where: {
      email: email.toLowerCase(),
    },
  });
}
export async function isIpBlocked(ipAddress: string) {
  if (ipAddress === "unknown") return false;

  const since = new Date(Date.now() - 15 * 60 * 1000);

  const attempts = await prisma.loginAttempt.count({
    where: {
      ipAddress,
      createdAt: { gte: since },
    },
  });

  return attempts >= 20;
}