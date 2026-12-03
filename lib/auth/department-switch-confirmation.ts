/**
 * A successful cookie-write response is not enough to prove the app is
 * rendering the selected tenant. Confirm the server-resolved current member
 * before navigating or refreshing tenant-scoped data.
 */
export function isConfirmedActiveDepartment(
  payload: unknown,
  requestedDepartmentId: string,
): boolean {
  if (!payload || typeof payload !== "object" || !requestedDepartmentId) {
    return false;
  }

  const value = payload as {
    ok?: unknown;
    department?: { id?: unknown } | null;
  };

  return value.ok === true && value.department?.id === requestedDepartmentId;
}
