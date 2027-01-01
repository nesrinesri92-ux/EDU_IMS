export interface SeedDefaultsResponse {
  updatedCount: number;
  message: string;
}

export async function seedDefaultHeadcounts(params: {
  fiscalYearEFY: string;
  semester: number;
}): Promise<SeedDefaultsResponse> {
  const res = await fetch("/api/distribution/headcounts/seed-defaults", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || data?.message || `Seed defaults failed (${res.status})`);
  }
  return data as SeedDefaultsResponse;
}