import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertUser, editorialAccess, users } from "../drizzle/schema";
import { ENV } from "./_core/env";
import { normalizeEmail } from "../shared/editorAccess";

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export type EditorialTeamMember = {
  email: string;
  name: string | null;
  role: "admin" | "editor";
};

/** True only when the email is in the owner-managed editorial allow-list. */
export async function isEditorialEmailAllowed(
  email: string | null | undefined
): Promise<boolean> {
  const normalized = normalizeEmail(email);
  if (!normalized) return false;
  const db = await getDb();
  if (!db) return false;
  const rows = await db
    .select({ id: editorialAccess.id })
    .from(editorialAccess)
    .where(eq(editorialAccess.email, normalized))
    .limit(1);
  return rows.length > 0;
}

/** Lists administrators and allow-listed editors for user management and assignment. */
export async function listEditorialTeam(): Promise<EditorialTeamMember[]> {
  const db = await getDb();
  if (!db) return [];

  const [accessRows, userRows] = await Promise.all([
    db.select({ email: editorialAccess.email }).from(editorialAccess),
    db
      .select({ email: users.email, name: users.name, role: users.role })
      .from(users)
      .where(eq(users.role, "admin")),
  ]);

  const knownUsers = new Map(
    (
      await db
        .select({ email: users.email, name: users.name, role: users.role })
        .from(users)
    ).map(user => [normalizeEmail(user.email), user])
  );
  const members = new Map<string, EditorialTeamMember>();

  for (const row of accessRows) {
    const email = normalizeEmail(row.email);
    if (!email) continue;
    const user = knownUsers.get(email);
    members.set(email, {
      email,
      name: user?.name ?? null,
      role: user?.role === "admin" ? "admin" : "editor",
    });
  }

  for (const user of userRows) {
    const email = normalizeEmail(user.email);
    if (!email) continue;
    members.set(email, { email, name: user.name ?? null, role: "admin" });
  }

  return Array.from(members.values()).sort((left, right) =>
    (left.name ?? left.email).localeCompare(right.name ?? right.email, "es")
  );
}

/** Adds an address that will become an editor only after authenticating with Manus. */
export async function addEditorialAccess(email: string): Promise<string> {
  const normalized = normalizeEmail(email);
  if (!normalized) throw new Error("Editorial email is required");
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .insert(editorialAccess)
    .values({ email: normalized })
    .onDuplicateKeyUpdate({ set: { email: normalized } });
  return normalized;
}

/** Revokes only the restricted editor role; administrators always retain access. */
export async function removeEditorialAccess(email: string): Promise<void> {
  const normalized = normalizeEmail(email);
  if (!normalized) return;
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(editorialAccess).where(eq(editorialAccess.email, normalized));
  await db
    .update(users)
    .set({ role: "user" })
    .where(and(eq(users.email, normalized), eq(users.role, "editor")));
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized =
        field === "email" ? normalizeEmail(value) || null : (value ?? null);
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    } else if (await isEditorialEmailAllowed(user.email)) {
      // The owner has allow-listed this email. The account becomes a restricted
      // editor after completing its own Manus login; no password is managed here.
      values.role = "editor";
      updateSet.role = "editor";
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db
    .select()
    .from(users)
    .where(eq(users.openId, openId))
    .limit(1);

  return result.length > 0 ? result[0] : undefined;
}

// TODO: add feature queries here as your schema grows.
