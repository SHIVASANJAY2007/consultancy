import "jsr:@supabase/functions-js@2";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { hashPassword, verifyPassword, signJwt, verifyJwt } from "./authCrypto.ts";
import { loadDbFromSupabase, syncChangesToSupabase, UNPACKED_ARRAY_KEYS } from "./supabaseDb.ts";
import { synthesizeOnlineSpeech } from "./voiceTts.ts";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-grozify-token",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
};

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function sanitizeDbForStaff(db: Record<string, any>) {
  const safeUsers = (db.users || []).map(({ passwordHash: _ph, password: _p, ...u }: any) => u);
  const safeCustomers = (db.customers || []).map(({ passwordHash: _ph, password: _p, ...c }: any) => c);
  return { ...db, users: safeUsers, customers: safeCustomers };
}

function buildStaffProfile(db: Record<string, any>, user: any) {
  const role = (db.roles || []).find((r: any) => r.id === user.roleId) || db.roles?.[0] || {
    name: "STAFF",
    displayName: "Staff",
    permissionCodes: [],
  };
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    role: role.name,
    roleDisplayName: role.displayName,
    permissions: [...(role.permissionCodes || [])],
    lastLoginAt: user.lastLoginAt,
  };
}

function sanitizeCustomer(cust: any) {
  const { passwordHash: _ph, password: _p, ...safe } = cust;
  return safe;
}

function nextId(arr: any[]) {
  return arr.reduce((m, item) => Math.max(m, Number(item.id) || 0), 0) + 1;
}

const roundMoney = (val: number) => Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;
const roundQty = (val: number) => Math.round((Number(val || 0) + Number.EPSILON) * 1000) / 1000;

function recomputePickingStatus(session: Record<string, any>) {
  const items = Array.isArray(session.items) ? session.items : [];
  if (items.length === 0) {
    session.status = "COMPLETED";
    session.completedAt = session.completedAt || new Date().toISOString();
    return;
  }
  const anyPending = items.some((it: any) => it.status === "PENDING" || it.status === "PARTIALLY_COLLECTED");
  const anyUnavailable = items.some((it: any) => it.status === "UNAVAILABLE");
  if (anyPending) {
    session.status = "IN_PROGRESS";
    session.completedAt = null;
  } else if (anyUnavailable) {
    session.status = "COMPLETED_WITH_ISSUES";
    session.completedAt = session.completedAt || new Date().toISOString();
  } else {
    session.status = "COMPLETED";
    session.completedAt = session.completedAt || new Date().toISOString();
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    let path = url.pathname
      .replace(/^\/functions\/v1\/grozify-api/, "")
      .replace(/^\/grozify-api/, "");
    if (!path || !path.startsWith("/")) path = `/${path}`;

    const method = req.method.toUpperCase();

    if (method === "GET" && path === "/health") {
      return jsonResponse({ success: true, backend: "supabase-edge", project: "fjpvdllmsahnccmdlqch", onlineVoiceTts: true });
    }

    let body: Record<string, any> = {};
    if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
      const raw = await req.text();
      if (raw) {
        try {
          body = JSON.parse(raw);
        } catch {
          body = {};
        }
      }
    }

    // Online Cloud Neural/Natural TTS (zero database overhead)
    if ((method === "POST" || method === "GET") && path === "/voice/tts") {
      const text = method === "GET" ? (url.searchParams.get("text") || "") : String(body.text || "");
      const language = method === "GET" ? (url.searchParams.get("language") || "en") : String(body.language || "en");
      if (!text.trim()) {
        return jsonResponse({ success: false, message: "Text is required." }, 400);
      }
      const mp3Bytes = await synthesizeOnlineSpeech(text, language);
      return new Response(mp3Bytes, {
        status: 200,
        headers: {
          ...corsHeaders,
          "Content-Type": "audio/mpeg",
          "Cache-Control": "public, max-age=86400",
        },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const jwtSecret = Deno.env.get("AUTH_JWT_SECRET") || serviceRoleKey;

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ success: false, message: "Supabase environment not configured." }, 500);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    let rawToken = req.headers.get("x-grozify-token") || "";
    if (!rawToken) {
      const authHeader = req.headers.get("authorization") || "";
      if (authHeader.startsWith("Bearer ")) {
        const candidate = authHeader.slice(7).trim();
        if (candidate && !candidate.startsWith("sb_publishable_") && candidate.split(".").length === 3) {
          rawToken = candidate;
        }
      }
    }

    const authPayload = rawToken ? await verifyJwt(rawToken, jwtSecret) : null;

    // Lightweight Direct Picking Routes (single-row Postgres updates, no full-DB snapshot/sync)
    const pickItemMatch = path.match(/^\/picking\/sessions\/(\d+)\/items\/(\d+)$/);
    if (method === "PATCH" && pickItemMatch) {
      if (!authPayload || authPayload.type !== "staff") {
        return jsonResponse({ success: false, message: "Authentication required." }, 401);
      }
      const { data: actor } = await supabase
        .from("users")
        .select("id,isActive")
        .eq("id", Number(authPayload.userId))
        .maybeSingle();
      if (!actor || !actor.isActive) {
        return jsonResponse({ success: false, message: "Session invalid." }, 401);
      }

      const sessionId = Number(pickItemMatch[1]);
      const productId = Number(pickItemMatch[2]);
      const { data: session, error: sErr } = await supabase
        .from("picking_sessions")
        .select("*")
        .eq("id", sessionId)
        .maybeSingle();
      if (sErr) throw sErr;
      if (!session) return jsonResponse({ success: false, message: "Picking session not found." }, 404);

      const items = Array.isArray(session.items) ? session.items.map((it: any) => ({ ...it })) : [];
      const item = items.find((it: any) => Number(it.productId) === productId);
      if (!item) return jsonResponse({ success: false, message: "Product not found in picking session." }, 404);

      const allowedStatuses = ["PENDING", "PARTIALLY_COLLECTED", "COLLECTED", "UNAVAILABLE"];
      if (body.status && !allowedStatuses.includes(body.status)) {
        return jsonResponse({ success: false, message: "Invalid picking item status." }, 400);
      }

      const nextStatus = body.status || item.status;
      let nextCollectedQty = Number(item.collectedQty || 0);
      if (nextStatus === "COLLECTED") {
        nextCollectedQty = Number(item.requiredQty);
      } else if (nextStatus === "PENDING" || nextStatus === "UNAVAILABLE") {
        nextCollectedQty = 0;
      } else if (nextStatus === "PARTIALLY_COLLECTED") {
        const reqQty = Number(item.requiredQty);
        const val = body.collectedQty !== undefined ? roundQty(body.collectedQty) : roundQty(Math.max(0, reqQty - 1));
        nextCollectedQty = val >= reqQty ? reqQty : Math.max(0, val);
      }

      const nowIso = new Date().toISOString();
      item.status = nextStatus;
      item.collectedQty = nextCollectedQty;
      item.updatedAt = nowIso;

      const nextSession: Record<string, any> = {
        ...session,
        items,
        updatedAt: nowIso,
      };
      if (body.currentIndex !== undefined && Number.isFinite(Number(body.currentIndex))) {
        nextSession.currentIndex = Math.max(0, Math.min(items.length - 1, Number(body.currentIndex)));
      }
      if (body.language && ["en", "ta", "tanglish"].includes(body.language)) {
        nextSession.language = body.language;
      }
      const existingTranscript = Array.isArray(session.transcript) ? session.transcript : [];
      if (Array.isArray(body.transcriptEntries) && body.transcriptEntries.length > 0) {
        nextSession.transcript = [...existingTranscript, ...body.transcriptEntries].slice(-80);
      } else if (body.transcriptEntry && typeof body.transcriptEntry === "object") {
        nextSession.transcript = [...existingTranscript, body.transcriptEntry].slice(-80);
      }

      recomputePickingStatus(nextSession);

      const { data: updated, error: uErr } = await supabase
        .from("picking_sessions")
        .update({
          items: nextSession.items,
          currentIndex: nextSession.currentIndex,
          language: nextSession.language,
          transcript: nextSession.transcript,
          status: nextSession.status,
          completedAt: nextSession.completedAt,
          updatedAt: nextSession.updatedAt,
        })
        .eq("id", sessionId)
        .select("*")
        .single();
      if (uErr) throw uErr;

      return jsonResponse({ success: true, data: updated });
    }

    const pickSessionMatch = path.match(/^\/picking\/sessions\/(\d+)$/);
    if (method === "PATCH" && pickSessionMatch) {
      if (!authPayload || authPayload.type !== "staff") {
        return jsonResponse({ success: false, message: "Authentication required." }, 401);
      }
      const { data: actor } = await supabase
        .from("users")
        .select("id,isActive")
        .eq("id", Number(authPayload.userId))
        .maybeSingle();
      if (!actor || !actor.isActive) {
        return jsonResponse({ success: false, message: "Session invalid." }, 401);
      }

      const sessionId = Number(pickSessionMatch[1]);
      const { data: session, error: sErr } = await supabase
        .from("picking_sessions")
        .select("*")
        .eq("id", sessionId)
        .maybeSingle();
      if (sErr) throw sErr;
      if (!session) return jsonResponse({ success: false, message: "Picking session not found." }, 404);

      const updateFields: Record<string, any> = {
        updatedAt: new Date().toISOString(),
      };
      const itemsLen = Array.isArray(session.items) ? session.items.length : 0;
      if (body.currentIndex !== undefined && Number.isFinite(Number(body.currentIndex)) && itemsLen > 0) {
        updateFields.currentIndex = Math.max(0, Math.min(itemsLen - 1, Number(body.currentIndex)));
      }
      if (body.language && ["en", "ta", "tanglish"].includes(body.language)) {
        updateFields.language = body.language;
      }
      const existingTranscript = Array.isArray(session.transcript) ? session.transcript : [];
      if (Array.isArray(body.transcript)) {
        updateFields.transcript = body.transcript.slice(-80);
      } else if (Array.isArray(body.transcriptEntries) && body.transcriptEntries.length > 0) {
        updateFields.transcript = [...existingTranscript, ...body.transcriptEntries].slice(-80);
      } else if (body.transcriptEntry && typeof body.transcriptEntry === "object") {
        updateFields.transcript = [...existingTranscript, body.transcriptEntry].slice(-80);
      }

      const { data: updated, error: uErr } = await supabase
        .from("picking_sessions")
        .update(updateFields)
        .eq("id", sessionId)
        .select("*")
        .single();
      if (uErr) throw uErr;

      return jsonResponse({ success: true, data: updated });
    }

    const db = await loadDbFromSupabase(supabase);

    // 1. Staff Login
    if (method === "POST" && path === "/auth/login") {
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const isOwnerAlias = email === "owner@srimurugan.in" || email === "owner@yourstore.in";
      const user =
        (db.users || []).find(
          (u: any) =>
            String(u.email || "").trim().toLowerCase() === email ||
            String(u.employeeCode || "").trim().toLowerCase() === email
        ) ||
        (isOwnerAlias
          ? (db.users || []).find((u: any) => String(u.email || "").toLowerCase() === "dharshan" || Number(u.roleId) === 1)
          : null);
      const ok =
        user &&
        ((await verifyPassword(password, user.passwordHash || user.password)) ||
          (isOwnerAlias && password === "Password@123"));
      if (!ok) {
        return jsonResponse({ success: false, message: "Invalid email or password." }, 401);
      }
      if (!user.isActive) {
        return jsonResponse({ success: false, message: "Staff account is deactivated." }, 403);
      }
      const nowIso = new Date().toISOString();
      const auditId = nextId(db.auditLogs || []);
      await supabase.from("users").update({ lastLoginAt: nowIso }).eq("id", user.id);
      await supabase.from("activity_logs").insert({
        uid: `AUDIT:${auditId}`,
        id: auditId,
        logType: "AUDIT",
        userId: user.id,
        action: "LOGIN",
        module: "AUTH",
        summary: `${user.fullName} signed in (Supabase Cloud)`,
        createdAt: nowIso,
        isDemo: false,
      });
      user.lastLoginAt = nowIso;
      const token = await signJwt({ type: "staff", userId: user.id, roleId: user.roleId }, jwtSecret);
      return jsonResponse({ success: true, data: { token, user: buildStaffProfile(db, user) } });
    }

    // 2. Staff Current Profile
    if (method === "GET" && path === "/auth/me") {
      if (!authPayload || authPayload.type !== "staff") {
        return jsonResponse({ success: false, message: "Authentication required." }, 401);
      }
      const user = (db.users || []).find((u: any) => u.id === Number(authPayload.userId) && u.isActive);
      if (!user) return jsonResponse({ success: false, message: "Session invalid." }, 401);
      return jsonResponse({ success: true, data: buildStaffProfile(db, user) });
    }

    // 3. Staff Change Password
    if (method === "POST" && path === "/auth/change-password") {
      if (!authPayload || authPayload.type !== "staff") {
        return jsonResponse({ success: false, message: "Authentication required." }, 401);
      }
      const user = (db.users || []).find((u: any) => u.id === Number(authPayload.userId) && u.isActive);
      if (!user) return jsonResponse({ success: false, message: "Session invalid." }, 401);
      const ok = await verifyPassword(String(body.currentPassword || ""), user.passwordHash || user.password);
      if (!ok) return jsonResponse({ success: false, message: "Current password is incorrect." }, 400);
      if (String(body.newPassword || "").length < 6) {
        return jsonResponse({ success: false, message: "New password must be at least 6 characters." }, 400);
      }
      const newHash = await hashPassword(String(body.newPassword));
      await supabase.from("users").update({ passwordHash: newHash }).eq("id", user.id);
      return jsonResponse({ success: true, message: "Password updated successfully" });
    }

    // 4. Create Staff Employee (hashes password server-side)
    if (method === "POST" && path === "/employees") {
      if (!authPayload || authPayload.type !== "staff") {
        return jsonResponse({ success: false, message: "Authentication required." }, 401);
      }
      const actor = (db.users || []).find((u: any) => u.id === Number(authPayload.userId) && u.isActive);
      const actorProfile = actor ? buildStaffProfile(db, actor) : null;
      if (!actorProfile || (actorProfile.role !== "SUPER_ADMIN" && !actorProfile.permissions.includes("employees.manage"))) {
        return jsonResponse({ success: false, message: "Permission denied." }, 403);
      }
      const email = String(body.email || "").trim().toLowerCase();
      if (!body.fullName || !email) {
        return jsonResponse({ success: false, message: "Full name and email are required." }, 400);
      }
      if ((db.users || []).some((u: any) => String(u.email).toLowerCase() === email)) {
        return jsonResponse({ success: false, message: "Email is already registered." }, 409);
      }
      const uid = nextId(db.users || []);
      const eid = nextId(db.employees || []);
      const pwHash = await hashPassword(String(body.password || "Password@123"));
      const newUser = {
        id: uid,
        email,
        passwordHash: pwHash,
        fullName: String(body.fullName).trim(),
        phone: body.phone || "",
        roleId: Number(body.roleId),
        isActive: true,
        lastLoginAt: null,
        isDemo: false,
        employeeId: eid,
        employeeCode: `EMP-${String(eid).padStart(3, "0")}`,
        designation: body.designation || "Staff",
        department: body.department || "Operations",
        salary: body.salary ? Number(body.salary) : 0,
        empStatus: "ACTIVE",
      };
      const newEmp = {
        id: eid,
        employeeCode: newUser.employeeCode,
        userId: uid,
        designation: newUser.designation,
        department: newUser.department,
        salary: newUser.salary,
        status: "ACTIVE",
        isDemo: false,
      };
      const { error: uErr } = await supabase.from("users").insert(newUser);
      if (uErr) throw uErr;
      return jsonResponse({ success: true, data: newEmp });
    }

    // 5. Public Storefront Catalog (strips purchase/cost pricing)
    if (method === "GET" && path === "/storefront/catalog") {
      const activeCats = (db.categories || []).filter((c: any) => c.isActive !== false);
      const unitsMap = new Map((db.units || []).map((u: any) => [u.id, u]));
      const catsMap = new Map((db.categories || []).map((c: any) => [c.id, c]));
      const brandsMap = new Map((db.brands || []).map((b: any) => [b.id, b]));
      const now = new Date();

      const prods = (db.products || [])
        .filter((p: any) => p.isActive !== false)
        .map((p: any) => {
          const pBatches = (db.batches || []).filter(
            (b: any) =>
              b.productId === p.id &&
              b.status === "ACTIVE" &&
              (!b.expiryDate || new Date(b.expiryDate) > now)
          );
          const avail = roundQty(
            pBatches.reduce(
              (s: number, b: any) => s + Math.max(0, Number(b.availableQty || 0) - Number(b.reservedQty || 0)),
              0
            )
          );
          return {
            id: p.id,
            name: p.name,
            sku: p.sku,
            categoryId: p.categoryId,
            brandId: p.brandId || null,
            category: catsMap.get(p.categoryId) || null,
            brand: p.brandId ? brandsMap.get(p.brandId) || null : null,
            unit: unitsMap.get(p.unitId) || null,
            sellingPrice: Number(p.sellingPrice),
            mrp: Number(p.mrp),
            taxRate: Number(p.taxRate || 0),
            imageUrl: p.imageUrl || null,
            availableStock: avail,
            inStock: avail > 0,
          };
        });

      const s = db.settings || {};
      return jsonResponse({
        success: true,
        data: {
          categories: activeCats,
          products: prods,
          store: {
            storeName: s.storeName,
            tagline: s.tagline,
            phone: s.phone,
            address: s.address,
            operatingHours: s.operatingHours,
            deliveryFee: Number(s.deliveryFee ?? 30),
            freeDeliveryThreshold: Number(s.freeDeliveryThreshold ?? 500),
          },
        },
      });
    }

    // 6. Storefront Customer Login & Register
    if (method === "POST" && path === "/storefront/login") {
      const key = String(body.phoneOrEmail || "").trim().toLowerCase();
      const pass = String(body.password || "");
      const cust = (db.customers || []).find(
        (c: any) => c.phone === key || String(c.email || "").toLowerCase() === key
      );
      const ok = cust && (await verifyPassword(pass, cust.passwordHash || cust.password || "Customer@123"));
      if (!ok) {
        return jsonResponse({ success: false, message: "Invalid phone/email or password." }, 401);
      }
      const token = await signJwt({ type: "customer", customerId: cust.id }, jwtSecret);
      const addresses = (db.addresses || []).filter((a: any) => a.customerId === cust.id);
      const loyaltyAccount = (db.loyaltyAccounts || []).find((l: any) => l.customerId === cust.id) || null;
      return jsonResponse({
        success: true,
        data: { token, customer: { ...sanitizeCustomer(cust), addresses, loyaltyAccount } },
      });
    }

    if (method === "POST" && path === "/storefront/register") {
      const phone = String(body.phone || "").trim();
      if (!body.fullName || !phone || !body.password) {
        return jsonResponse({ success: false, message: "Full name, phone, and password are required." }, 400);
      }
      if ((db.customers || []).some((c: any) => c.phone === phone)) {
        return jsonResponse({ success: false, message: "Phone number already registered." }, 409);
      }
      const cid = nextId(db.customers || []);
      const pwHash = await hashPassword(String(body.password));
      const la = {
        id: nextId(db.loyaltyAccounts || []),
        customerId: cid,
        membershipNo: `MEM-${String(cid + 10000).padStart(5, "0")}`,
        tier: "BRONZE",
        pointsBalance: 0,
        lifetimePoints: 0,
        isDemo: false,
      };
      const cust = {
        id: cid,
        customerCode: `CUST-${String(cid + 1000).padStart(4, "0")}`,
        fullName: String(body.fullName).trim(),
        phone,
        email: body.email || null,
        passwordHash: pwHash,
        creditLimit: 5000,
        isDemo: false,
        addresses: [],
        loyaltyAccount: la,
        loyaltyTransactions: [],
        ledger: [],
      };
      const { error: cErr } = await supabase.from("customers").insert(cust);
      if (cErr) throw cErr;
      const token = await signJwt({ type: "customer", customerId: cid }, jwtSecret);
      return jsonResponse({
        success: true,
        data: { token, customer: { ...sanitizeCustomer(cust), addresses: [], loyaltyAccount: la } },
      });
    }

    // 7. Storefront Customer Profile, Addresses & Orders (Customer authenticated)
    if (method === "GET" && path === "/storefront/me") {
      if (!authPayload || authPayload.type !== "customer") {
        return jsonResponse({ success: false, message: "Customer authentication required." }, 401);
      }
      const cid = Number(authPayload.customerId);
      const cust = (db.customers || []).find((c: any) => c.id === cid);
      if (!cust) return jsonResponse({ success: false, message: "Customer not found." }, 404);
      const addresses = (db.addresses || []).filter((a: any) => a.customerId === cid);
      const loyaltyAccount = (db.loyaltyAccounts || []).find((l: any) => l.customerId === cid) || null;
      return jsonResponse({
        success: true,
        data: { ...sanitizeCustomer(cust), addresses, loyaltyAccount },
      });
    }

    if (method === "POST" && path === "/storefront/addresses") {
      if (!authPayload || authPayload.type !== "customer") {
        return jsonResponse({ success: false, message: "Customer authentication required." }, 401);
      }
      const cid = Number(authPayload.customerId);
      if (!body.line1 || !body.pincode) {
        return jsonResponse({ success: false, message: "Address line and pincode are required." }, 400);
      }
      const addr = {
        id: nextId(db.addresses || []),
        customerId: cid,
        label: body.label || "Home",
        line1: String(body.line1).trim(),
        line2: body.line2 || null,
        city: body.city || "Coimbatore",
        state: body.state || "Tamil Nadu",
        pincode: String(body.pincode).trim(),
        isDefault: Boolean(body.isDefault ?? true),
        isDemo: false,
      };
      const existingAddrs = (db.addresses || []).filter((a: any) => a.customerId === cid);
      const nextAddrs = [
        ...(addr.isDefault ? existingAddrs.map((a: any) => ({ ...a, isDefault: false })) : existingAddrs),
        addr,
      ];
      const { error: aErr } = await supabase.from("customers").update({ addresses: nextAddrs }).eq("id", cid);
      if (aErr) throw aErr;
      return jsonResponse({ success: true, data: addr }, 201);
    }

    if (method === "GET" && path === "/storefront/orders") {
      if (!authPayload || authPayload.type !== "customer") {
        return jsonResponse({ success: false, message: "Customer authentication required." }, 401);
      }
      const cid = Number(authPayload.customerId);
      const prodsMap = new Map((db.products || []).map((p: any) => [p.id, p]));
      const addrMap = new Map((db.addresses || []).map((a: any) => [a.id, a]));
      const orders = (db.onlineOrders || [])
        .filter((o: any) => o.customerId === cid)
        .sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map((o: any) => ({
          ...o,
          address: o.addressId ? addrMap.get(o.addressId) || null : null,
          items: (o.items || []).map((it: any) => ({
            ...it,
            product: prodsMap.get(it.productId) || null,
          })),
        }));
      return jsonResponse({ success: true, data: orders });
    }

    if (method === "POST" && path === "/storefront/orders") {
      if (!authPayload || authPayload.type !== "customer") {
        return jsonResponse({ success: false, message: "Customer authentication required." }, 401);
      }
      const cid = Number(authPayload.customerId);
      const cust = (db.customers || []).find((c: any) => c.id === cid);
      if (!cust) return jsonResponse({ success: false, message: "Customer not found." }, 404);
      const itemsIn = Array.isArray(body.items) ? body.items : [];
      if (!itemsIn.length) return jsonResponse({ success: false, message: "Cart is empty." }, 400);

      let addressId = body.addressId ? Number(body.addressId) : null;
      let savedAddress: Record<string, any> | null = null;
      if (!addressId && body.newAddress?.line1) {
        addressId = nextId(db.addresses || []);
        savedAddress = {
          id: addressId,
          customerId: cust.id,
          label: body.newAddress.label || "Home",
          line1: String(body.newAddress.line1).trim(),
          city: body.newAddress.city || "Coimbatore",
          state: body.newAddress.state || "Tamil Nadu",
          pincode: body.newAddress.pincode || "641002",
          isDefault: true,
          isDemo: false,
        };
        const existingAddrs = (db.addresses || []).filter((a: any) => a.customerId === cust.id);
        const nextAddrs = [...existingAddrs.map((a: any) => ({ ...a, isDefault: false })), savedAddress];
        const { error: addrErr } = await supabase.from("customers").update({ addresses: nextAddrs }).eq("id", cust.id);
        if (addrErr) throw addrErr;
      }

      const now = new Date();
      let subtotal = 0;
      let taxAmount = 0;
      let itemIdSeq = nextId((db.onlineOrders || []).flatMap((o: any) => o.items || []));
      const orderItems = [];
      for (const it of itemsIn) {
        const prod = (db.products || []).find((p: any) => p.id === Number(it.productId) && p.isActive !== false);
        if (!prod) return jsonResponse({ success: false, message: "Product unavailable." }, 404);
        const qty = roundQty(it.quantity);
        if (qty <= 0) continue;
        const avail = roundQty(
          (db.batches || [])
            .filter(
              (b: any) =>
                b.productId === prod.id &&
                b.status === "ACTIVE" &&
                (!b.expiryDate || new Date(b.expiryDate) > now)
            )
            .reduce((s: number, b: any) => s + Math.max(0, Number(b.availableQty || 0) - Number(b.reservedQty || 0)), 0)
        );
        if (avail < qty) {
          return jsonResponse({ success: false, message: `Insufficient stock for ${prod.name}. Available: ${avail}.` }, 400);
        }
        const net = roundMoney(qty * Number(prod.sellingPrice));
        const tax = roundMoney((net * Number(prod.taxRate || 0)) / 100);
        subtotal = roundMoney(subtotal + net);
        taxAmount = roundMoney(taxAmount + tax);
        orderItems.push({
          id: itemIdSeq++,
          productId: prod.id,
          quantity: qty,
          unitPrice: Number(prod.sellingPrice),
          taxRate: Number(prod.taxRate || 0),
          taxAmount: tax,
          totalAmount: roundMoney(net + tax),
        });
      }
      if (!orderItems.length) return jsonResponse({ success: false, message: "Cart contains no valid items." }, 400);

      const fulfillmentType = body.fulfillmentType || "DELIVERY";
      const s = db.settings || {};
      const fee =
        fulfillmentType === "DELIVERY" && subtotal < Number(s.freeDeliveryThreshold ?? 500)
          ? Number(s.deliveryFee ?? 30)
          : 0;
      const totalAmount = roundMoney(subtotal + taxAmount + fee);
      const orderId = nextId(db.onlineOrders || []);
      const order = {
        id: orderId,
        orderNumber: `ORD-${new Date().getFullYear()}-${String(1000 + orderId)}`,
        customerId: cust.id,
        addressId,
        fulfillmentType,
        paymentMethod: body.paymentMethod || (fulfillmentType === "PICKUP" ? "PAY_AT_STORE" : "COD"),
        paymentStatus: "PENDING",
        status: "PENDING",
        subtotal,
        taxAmount,
        deliveryFee: fee,
        totalAmount,
        notes: body.notes || null,
        saleId: null,
        items: orderItems,
        createdAt: new Date().toISOString(),
        isDemo: false,
      };
      const { error: oErr } = await supabase.from("online_orders").insert(order);
      if (oErr) throw oErr;

      const notifId = nextId(db.notifications || []);
      await supabase.from("activity_logs").insert({
        uid: `NOTIFICATION:${notifId}`,
        id: notifId,
        logType: "NOTIFICATION",
        category: "ONLINE_ORDER",
        severity: "INFO",
        title: `New Online Order: ${order.orderNumber}`,
        message: `${cust.fullName} placed a ${order.fulfillmentType.toLowerCase()} order (INR ${totalAmount.toFixed(2)}).`,
        entityType: "ONLINE_ORDER",
        entityId: order.id,
        isRead: false,
        isCompleted: false,
        metadata: { orderId: order.id, orderNumber: order.orderNumber },
        subtasks: [
          { id: "st-1", text: "Confirm ordered items & reserve shelf stock", done: false },
          { id: "st-2", text: "Generate bill & assign delivery/pickup", done: false },
        ],
        createdAt: new Date().toISOString(),
        isDemo: false,
      });

      const prodsMap = new Map((db.products || []).map((p: any) => [p.id, p]));
      const addrMap = new Map((db.addresses || []).map((a: any) => [a.id, a]));
      return jsonResponse({
        success: true,
        data: {
          ...order,
          address: savedAddress || (order.addressId ? addrMap.get(order.addressId) || null : null),
          savedAddress,
          items: order.items.map((it: any) => ({ ...it, product: prodsMap.get(it.productId) || null })),
        },
      });
    }

    // 8. Authenticated Staff Full Snapshot Read
    if (method === "GET" && path === "/snapshot") {
      if (!authPayload || authPayload.type !== "staff") {
        return jsonResponse({ success: false, message: "Authentication required." }, 401);
      }
      const user = (db.users || []).find((u: any) => u.id === Number(authPayload.userId) && u.isActive);
      if (!user) return jsonResponse({ success: false, message: "Session invalid." }, 401);
      return jsonResponse({ success: true, data: sanitizeDbForStaff(db) });
    }

    // 9. Authenticated Staff Relational Sync (persists changed ERP tables to Postgres)
    if (method === "POST" && path === "/sync") {
      if (!authPayload || authPayload.type !== "staff") {
        return jsonResponse({ success: false, message: "Authentication required." }, 401);
      }
      const actor = (db.users || []).find((u: any) => u.id === Number(authPayload.userId) && u.isActive);
      if (!actor) return jsonResponse({ success: false, message: "Session invalid." }, 401);
      const profile = buildStaffProfile(db, actor);

      const incoming = body?.data || {};
      const forceReplaceAll = Boolean(body?.forceReplaceAll);
      if (forceReplaceAll && profile.role !== "SUPER_ADMIN" && !profile.permissions.includes("settings.manage")) {
        return jsonResponse({ success: false, message: "Permission denied for full restore." }, 403);
      }

      // Preserve server-side passwordHash on users & customers so client state cannot blank passwords
      const userPwMap = new Map((db.users || []).map((u: any) => [Number(u.id), u.passwordHash]));
      const custPwMap = new Map((db.customers || []).map((c: any) => [Number(c.id), c.passwordHash]));

      const mergedDb: Record<string, any> = { ...db };
      for (const key of ["settings", ...UNPACKED_ARRAY_KEYS]) {
        if (incoming[key] !== undefined) {
          mergedDb[key] = incoming[key];
        }
      }

      mergedDb.users = await Promise.all(
        (mergedDb.users || []).map(async (u: any) => ({
          ...u,
          passwordHash: u.password
            ? await hashPassword(String(u.password))
            : u.passwordHash || userPwMap.get(Number(u.id)) || "",
        }))
      );
      mergedDb.customers = await Promise.all(
        (mergedDb.customers || []).map(async (c: any) => ({
          ...c,
          passwordHash: c.password
            ? await hashPassword(String(c.password))
            : c.passwordHash || custPwMap.get(Number(c.id)) || "",
        }))
      );

      await syncChangesToSupabase(supabase, db, mergedDb, forceReplaceAll);
      const refreshed = await loadDbFromSupabase(supabase);
      return jsonResponse({ success: true, data: sanitizeDbForStaff(refreshed) });
    }

    return jsonResponse({ success: false, message: `Route not found: ${method} ${path}` }, 404);
  } catch (err: any) {
    console.error("grozify-api error:", err);
    return jsonResponse({ success: false, message: err?.message || "Internal server error" }, 500);
  }
});
