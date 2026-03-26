import { getSupabaseAdminClient } from "../server/src/config/supabase.js";

const db = getSupabaseAdminClient();

if (!db) {
  throw new Error("Missing Supabase admin client");
}

const TARGET_ADMIN_EMAIL = "admin@example.com";
const TARGET_ADMIN_PASSWORD = "Admin@123";
const OLD_ADMIN_EMAIL = "admin.demo@fairwayimpact.dev";

async function listAllUsers() {
  const all = [];
  let page = 1;
  const perPage = 200;

  while (true) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage });
    if (error) {
      throw new Error(error.message);
    }

    const users = data?.users || [];
    all.push(...users);

    if (users.length < perPage) {
      break;
    }

    page += 1;
  }

  return all;
}

async function run() {
  const users = await listAllUsers();
  const byEmail = (email) => users.find((item) => String(item.email || "").toLowerCase() === email.toLowerCase());

  const oldAdmin = byEmail(OLD_ADMIN_EMAIL);
  let oldAdminRemoved = false;
  let oldAdminDisabled = false;
  if (oldAdmin?.id) {
    const { error: deleteError } = await db.auth.admin.deleteUser(oldAdmin.id);

    if (deleteError) {
      const { error: disableError } = await db.auth.admin.updateUserById(oldAdmin.id, {
        password: `Disabled-${Date.now()}-DoNotUse!`,
        user_metadata: {
          ...(oldAdmin.user_metadata || {}),
          disabled_reason: "Legacy demo admin removed",
        },
        ban_duration: "876000h",
      });

      if (disableError) {
        throw new Error(disableError.message);
      }

      oldAdminDisabled = true;
    } else {
      oldAdminRemoved = true;
    }
  }

  let targetAdmin = byEmail(TARGET_ADMIN_EMAIL);

  if (!targetAdmin?.id) {
    const { data, error } = await db.auth.admin.createUser({
      email: TARGET_ADMIN_EMAIL,
      password: TARGET_ADMIN_PASSWORD,
      email_confirm: true,
      user_metadata: {
        full_name: "Platform Admin",
      },
    });

    if (error) {
      throw new Error(error.message);
    }

    targetAdmin = data.user;
  } else {
    const { error } = await db.auth.admin.updateUserById(targetAdmin.id, {
      password: TARGET_ADMIN_PASSWORD,
      email_confirm: true,
      user_metadata: {
        ...(targetAdmin.user_metadata || {}),
        full_name: "Platform Admin",
      },
    });

    if (error) {
      throw new Error(error.message);
    }
  }

  const nowIso = new Date().toISOString();

  const { error: demoteError } = await db
    .from("profiles")
    .update({ role: "subscriber", updated_at: nowIso })
    .neq("id", targetAdmin.id)
    .eq("role", "admin");

  if (demoteError) {
    throw new Error(demoteError.message);
  }

  const { error: promoteError } = await db
    .from("profiles")
    .upsert(
      {
        id: targetAdmin.id,
        role: "admin",
        full_name: "Platform Admin",
        country_code: "IN",
        updated_at: nowIso,
      },
      { onConflict: "id" },
    );

  if (promoteError) {
    throw new Error(promoteError.message);
  }

  const { data: admins, error: adminsError } = await db
    .from("profiles")
    .select("id,full_name,role")
    .eq("role", "admin");

  if (adminsError) {
    throw new Error(adminsError.message);
  }

  console.log(
    JSON.stringify(
      {
        removedOldAdmin: oldAdminRemoved,
        disabledOldAdmin: oldAdminDisabled,
        adminCount: admins?.length || 0,
        admins,
      },
      null,
      2,
    ),
  );
}

run().catch((error) => {
  console.error("Failed to enforce single admin:", error.message);
  process.exit(1);
});
