const BASE = import.meta.env.VITE_API_BASE;

const defaultHeaders = {
  "Content-Type": "application/json",
  // Demo headers to satisfy the server auth shim
  "x-user-id": localStorage.getItem("pazza_user_id") || "demo-student-1",
  "x-user-role": localStorage.getItem("pazza_user_role") || "student",
  "x-course-id": localStorage.getItem("pazza_course_id") || "CS3200-SP25",
};

export async function apiGet(path) {
  const r = await fetch(`${BASE}${path}`, { headers: defaultHeaders });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}
export async function apiPost(path, body) {
  const r = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: defaultHeaders,
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}
export async function apiPatch(path, body) {
  const r = await fetch(`${BASE}${path}`, {
    method: "PATCH",
    headers: defaultHeaders,
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}
export async function apiDelete(path, body) {
  const r = await fetch(`${BASE}${path}`, {
    method: "DELETE",
    headers: defaultHeaders,
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}
