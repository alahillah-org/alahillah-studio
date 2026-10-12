// Photos and catalog writes against the running local stack as real owners (P1-08 acceptance
// criteria 1 and 2): an owner uploads into their own company's folder, and every attempt on
// another company's catalog or folder is refused by storage policies or RLS, leaving nothing
// behind. Usage: pnpm --filter @alahillah/data test:db (needs `pnpm db:start`).
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createBrowserClient,
  createService,
  DataError,
  getPhotos,
  listPhotos,
  NotFoundError,
  PHOTO_BUCKET,
  updatePhoto,
  uploadPhoto,
  type DataClient,
} from "../src/index.ts";
import { createServerClient } from "../src/server.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));

function localStack() {
  const output = execFileSync(
    "pnpm",
    ["exec", "supabase", "status", "-o", "json", "--agent", "no"],
    {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    },
  );
  const status = JSON.parse(output.slice(output.indexOf("{"))) as Record<
    string,
    string | undefined
  >;
  const { API_URL, PUBLISHABLE_KEY, SECRET_KEY } = status;
  if (!API_URL || !PUBLISHABLE_KEY || !SECRET_KEY) throw new Error("is the local stack running?");
  if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(API_URL)) throw new Error("local stack only");
  return { API_URL, PUBLISHABLE_KEY, SECRET_KEY };
}

/** Cleanup as postgres (rows the secret key can't delete by design). Values are this file's UUIDs. */
function localSql(query: string): void {
  const config = readFileSync(`${root}supabase/config.toml`, "utf8");
  const projectId = /^project_id = "([^"]+)"/m.exec(config)?.[1];
  execFileSync(
    "docker",
    [
      "exec",
      `supabase_db_${projectId}`,
      "psql",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      query,
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
}

const stack = localStack();
const admin = createServerClient(stack.API_URL, stack.SECRET_KEY);
const runId = randomUUID();
const company = { x: "", y: "" };
const users: string[] = [];
let ownerX: DataClient;

// A 1×1 PNG.
const png = () =>
  new Blob(
    [
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
        "base64",
      ),
    ],
    { type: "image/png" },
  );

async function objectsIn(companyId: string): Promise<string[]> {
  const { data, error } = await admin.storage.from(PHOTO_BUCKET).list(`companies/${companyId}`);
  if (error) throw error;
  return (data ?? []).map((item) => item.name);
}

beforeAll(async () => {
  const companies = await admin
    .from("companies")
    .insert([
      { slug: `photo-x-${runId}`, name: { en: "Photo X", ar: "صور س" }, default_locale: "en" },
      { slug: `photo-y-${runId}`, name: { en: "Photo Y", ar: "صور ص" }, default_locale: "en" },
    ])
    .select("id, slug");
  if (companies.error) throw companies.error;
  company.x = companies.data.find((row) => row.slug.startsWith("photo-x"))?.id ?? "";
  company.y = companies.data.find((row) => row.slug.startsWith("photo-y"))?.id ?? "";

  const email = `photos-owner-${runId}@example.test`;
  const password = `pw-${randomUUID()}`;
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  users.push(created.data.user.id);
  const membership = await admin
    .from("memberships")
    .insert({ user_id: created.data.user.id, company_id: company.x, role: "owner" });
  if (membership.error) throw membership.error;
  ownerX = createBrowserClient(stack.API_URL, stack.PUBLISHABLE_KEY, { persistSession: false });
  const session = await ownerX.auth.signInWithPassword({ email, password });
  if (session.error) throw session.error;
});

afterAll(async () => {
  for (const id of [company.x, company.y]) {
    const names = await objectsIn(id);
    if (names.length > 0)
      await admin.storage.from(PHOTO_BUCKET).remove(names.map((name) => `companies/${id}/${name}`));
  }
  localSql(
    `delete from public.services where company_id in ('${company.x}', '${company.y}');
     delete from public.photos where company_id in ('${company.x}', '${company.y}');
     delete from public.memberships where company_id in ('${company.x}', '${company.y}');
     delete from public.companies where id in ('${company.x}', '${company.y}');`,
  );
  for (const id of users) await admin.auth.admin.deleteUser(id);
});

describe("photos (acceptance criterion 2)", () => {
  it("an owner uploads into their own company's folder, under a name the code chooses", async () => {
    const photo = await uploadPhoto(ownerX, {
      companyId: company.x,
      file: png(),
      extension: "png",
      width: 1,
      height: 1,
    });
    expect(photo.storage_path).toMatch(new RegExp(`^companies/${company.x}/[0-9a-f-]{36}\\.png$`));
    expect(await objectsIn(company.x)).toEqual([photo.storage_path.split("/").pop()]);
    // Alt text and focal point can be changed afterwards.
    const updated = await updatePhoto(ownerX, photo.id, {
      alt: { en: "A window", ar: "نافذة" },
      focal_x: 0.25,
    });
    expect(Number(updated.focal_x)).toBe(0.25);
  });

  it("refuses an upload into another company's folder, leaving nothing behind", async () => {
    await expect(
      uploadPhoto(ownerX, {
        companyId: company.y,
        file: png(),
        extension: "png",
        width: 1,
        height: 1,
      }),
    ).rejects.toBeInstanceOf(DataError);
    expect(await objectsIn(company.y)).toEqual([]);
    const rows = await admin.from("photos").select("id").eq("company_id", company.y);
    expect(rows.data).toEqual([]);
  });

  it("refuses files larger than 10 MB before uploading", async () => {
    const big = new Blob([new Uint8Array(10 * 1024 * 1024 + 1)], { type: "image/png" });
    await expect(
      uploadPhoto(ownerX, {
        companyId: company.x,
        file: big,
        extension: "png",
        width: 1,
        height: 1,
      }),
    ).rejects.toThrow("larger than 10 MB");
  });
});

describe("cross-company catalog writes (acceptance criterion 1)", () => {
  it("an owner can't add a service to another company", async () => {
    await expect(
      createService(ownerX, { company_id: company.y, name: { en: "Intruder" } }),
    ).rejects.toBeInstanceOf(DataError);
  });

  it("an owner can't see or change another company's photo", async () => {
    // The secret key may only read photos (by design): create company Y's photo as postgres.
    const theirs = randomUUID();
    localSql(
      `insert into public.photos (id, company_id, storage_path)
       values ('${theirs}', '${company.y}', 'companies/${company.y}/${randomUUID()}.png');`,
    );
    expect(await getPhotos(ownerX, [theirs])).toEqual([]);
    await expect(updatePhoto(ownerX, theirs, { focal_x: 0.1 })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("lists only the company's own photos, newest first, without removed ones (P1-17)", async () => {
    const theirs = randomUUID();
    localSql(
      `insert into public.photos (id, company_id, storage_path)
       values ('${theirs}', '${company.y}', 'companies/${company.y}/${randomUUID()}.png');`,
    );
    const first = await uploadPhoto(ownerX, {
      companyId: company.x,
      file: png(),
      extension: "png",
      width: 1,
      height: 1,
    });
    const second = await uploadPhoto(ownerX, {
      companyId: company.x,
      file: png(),
      extension: "png",
      width: 1,
      height: 1,
    });
    const removed = await ownerX
      .from("photos")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", first.id)
      .select("id");
    expect(removed.error).toBeNull();
    const listed = (await listPhotos(ownerX, company.x)).map((photo) => photo.id);
    expect(listed).toContain(second.id);
    expect(listed).not.toContain(first.id);
    expect(listed.indexOf(second.id)).toBe(0);
    // Another company's photos (`theirs`) are invisible through RLS, even when asked for by company.
    expect(await listPhotos(ownerX, company.y)).toEqual([]);
    expect(listed).not.toContain(theirs);
  });
});
