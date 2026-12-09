import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { DEFAULT_BCC, DEFAULT_FROM, DEFAULT_TO, toResendPayload, type LeadEmail } from "./email.js";
import { buildContactPayload } from "../../../client/src/lib/submitContact.ts";
import {
  handleLead,
  isPrivateAccessUnsupported,
  REQUIRED_LEAD_FIELDS_ERROR,
  type BlobPutOptions,
  type LeadDeps,
} from "./lead.js";
import { resetLeadRateLimits } from "./rate-limit.js";
import { leadRequestSchema } from "./schema.js";

const validContact = {
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
  phone: "555-0100",
  service: "Product Design",
  subject: "Prototype quote",
  message: "Need a bracket redesigned for machining.",
  type: "contact",
  _honey: "",
  _url: "https://designanywhere.org/contact",
};

type BlobCall = { pathname: string; body: string; options: BlobPutOptions };

function productionEnv(overrides: Record<string, string | undefined> = {}) {
  return {
    NODE_ENV: "production",
    BLOB_READ_WRITE_TOKEN: "test-blob-token",
    RESEND_API_KEY: "test-resend-key",
    ...overrides,
  };
}

function harness(options: {
  env?: Record<string, string | undefined>;
  putBlob?: LeadDeps["putBlob"];
  sendEmail?: LeadDeps["sendEmail"];
} = {}) {
  const blobs: BlobCall[] = [];
  const emails: LeadEmail[] = [];
  const order: string[] = [];
  const deps: LeadDeps = {
    env: options.env ?? productionEnv(),
    now: () => new Date("2026-09-30T16:18:00.000Z"),
    randomId: () => "abc123",
    putBlob: options.putBlob ?? (async (pathname, body, blobOptions) => {
      order.push("blob");
      blobs.push({ pathname, body, options: blobOptions });
      return { pathname, url: "https://example.private.blob.vercel-storage.com/" + pathname };
    }),
    sendEmail: options.sendEmail ?? (async (message) => {
      order.push("email");
      emails.push(message);
      return "re_test_123";
    }),
  };
  return { deps, blobs, emails, order };
}

function post(
  body: unknown,
  headers: Record<string, string> = {},
  method = "POST",
): Request {
  return new Request("https://api.designanywhere.org/api/lead", {
    method,
    headers: {
      "Content-Type": "application/json",
      Origin: "https://designanywhere.org",
      "X-Forwarded-For": "203.0.113.10",
      ...headers,
    },
    body: method === "GET" || method === "OPTIONS" ? undefined : JSON.stringify(body),
  });
}

async function read(response: Response): Promise<{ status: number; json: Record<string, unknown>; headers: Headers }> {
  const text = await response.text();
  let json: Record<string, unknown> = {};
  if (text) json = JSON.parse(text) as Record<string, unknown>;
  return { status: response.status, json, headers: response.headers };
}

beforeEach(() => {
  resetLeadRateLimits();
});

describe("leadRequestSchema", () => {
  it("accepts the contact form payload and a quote with an estimate", () => {
    assert.equal(leadRequestSchema.safeParse(validContact).success, true);
    const quote = leadRequestSchema.safeParse({
      name: "Grace Hopper",
      email: "grace@example.com",
      message: "Please price this.",
      type: "quote",
      estimate: {
        total: 850,
        lines: [{ id: "product-design", label: "Product Design", rate: 85, hours: 10, cost: 850 }],
      },
    });
    assert.equal(quote.success, true);
  });

  it("allows omitted phone, service, and subject", () => {
    const parsed = leadRequestSchema.safeParse({
      firstName: "Ada",
      lastName: "Lovelace",
      email: "ada@example.com",
      message: "Hello there.",
    });
    assert.equal(parsed.success, true);
  });

  it("rejects a message over 5,000 characters, a bad email, and a missing name", () => {
    const tooLong = leadRequestSchema.safeParse({ ...validContact, message: "A".repeat(5001) });
    assert.equal(tooLong.success, false);
    if (!tooLong.success) {
      assert.equal(tooLong.error.issues[0]?.message, "Message must be at most 5,000 characters");
    }
    assert.equal(leadRequestSchema.safeParse({ ...validContact, message: "A".repeat(5000) }).success, true);

    const badEmail = leadRequestSchema.safeParse({ ...validContact, email: "not-an-email" });
    assert.equal(badEmail.success, false);
    if (!badEmail.success) {
      assert.equal(badEmail.error.issues[0]?.message, "Please enter a valid email address");
    }

    const noName = leadRequestSchema.safeParse({
      email: "ada@example.com",
      message: "Hello there.",
    });
    assert.equal(noName.success, false);
    if (!noName.success) {
      assert.equal(noName.error.issues[0]?.message, "Name is required");
    }

    assert.equal(leadRequestSchema.safeParse({ ...validContact, type: "other" }).success, false);
  });

  it("keeps the schedule-button estimate, including services and description", () => {
    const parsed = leadRequestSchema.safeParse({
      name: "Ada Lovelace",
      firstName: "Ada",
      lastName: "Lovelace",
      email: "ada@example.com",
      phone: "555-0100",
      service: "Product Design",
      subject: "Schedule my project",
      message: "Project description:\nHandheld gadget",
      type: "quote",
      estimate: {
        description: "Handheld gadget",
        services: [
          { id: "product-design", label: "Product Design", hours: 24, rate: 85, cost: 2040 },
        ],
        total: 2040,
      },
      _honey: "",
      _url: "https://designanywhere.org/pricing",
    });
    assert.equal(parsed.success, true);
    if (!parsed.success) return;
    assert.equal(parsed.data.type, "quote");
    assert.equal(parsed.data.estimate?.description, "Handheld gadget");
    assert.equal(parsed.data.estimate?.total, 2040);
    assert.equal(parsed.data.estimate?.services?.[0]?.label, "Product Design");
    assert.equal(parsed.data.estimate?.services?.[0]?.hours, 24);
    assert.equal(parsed.data.estimate?.services?.[0]?.rate, 85);
    assert.equal(parsed.data.estimate?.services?.[0]?.cost, 2040);
  });

  it("rejects an oversized estimate without raising the size limits", () => {
    const longDescription = leadRequestSchema.safeParse({
      name: "Ada",
      email: "ada@example.com",
      message: "Hello there.",
      type: "quote",
      estimate: { description: "A".repeat(5001), total: 1 },
    });
    assert.equal(longDescription.success, false);

    const tooManyServices = leadRequestSchema.safeParse({
      name: "Ada",
      email: "ada@example.com",
      message: "Hello there.",
      type: "quote",
      estimate: {
        total: 1,
        services: Array.from({ length: 41 }, () => ({ label: "Part", hours: 1 })),
      },
    });
    assert.equal(tooManyServices.success, false);

    const tooLarge = leadRequestSchema.safeParse({
      name: "Ada",
      email: "ada@example.com",
      message: "Hello there.",
      estimate: { total: 1, extra: "x".repeat(20_001) },
    });
    assert.equal(tooLarge.success, false);
    if (!tooLarge.success) {
      assert.equal(tooLarge.error.issues[0]?.message, "Estimate is too large.");
    }
  });
});

describe("handleLead", () => {
  it("writes the blob before sending email and returns the lead id", async () => {
    const { deps, blobs, emails, order } = harness();
    const response = await read(await handleLead(post(validContact), deps));

    assert.equal(response.status, 200);
    assert.deepEqual(response.json, {
      success: true,
      id: "2026-09-30T16:18:00.000Z-abc123",
      emailed: true,
      emailId: "re_test_123",
    });
    assert.deepEqual(order.slice(0, 2), ["blob", "email"]);
    assert.equal(blobs[0]?.options.access, "private");
    assert.equal(blobs[0]?.options.addRandomSuffix, false);
    assert.equal(
      blobs[0]?.pathname,
      "leads/2026/09/2026-09-30T16:18:00.000Z-abc123.json",
    );
    const stored = JSON.parse(blobs[0]?.body ?? "{}") as { email?: string; _honey?: string; pageUrl?: string };
    assert.equal(stored.email, "ada@example.com");
    assert.equal(stored.pageUrl, "https://designanywhere.org/contact");
    assert.equal(stored._honey, undefined);
    assert.equal(emails[0]?.to, DEFAULT_TO);
    assert.equal(emails[0]?.bcc, DEFAULT_BCC);
    assert.equal(emails[0]?.from, DEFAULT_FROM);
    assert.equal(emails[0]?.replyTo, "ada@example.com");
    assert.equal(emails[0]?.subject, "New lead: Prototype quote — Ada Lovelace");
    const saved = JSON.parse(blobs.at(-1)?.body ?? "{}") as { emailed?: boolean; emailId?: string };
    assert.equal(saved.emailed, true);
    assert.equal(saved.emailId, "re_test_123");
    const resend = toResendPayload(emails[0]!);
    assert.deepEqual(resend.bcc, [DEFAULT_BCC]);
    assert.equal("cc" in resend, false);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), "https://designanywhere.org");
    assert.equal(JSON.stringify(response.json).includes("blob.vercel-storage.com"), false);
  });

  it("escapes HTML and prefers subject over service in the subject line", async () => {
    const { deps, emails } = harness();
    await handleLead(
      post({
        ...validContact,
        subject: "Hello <script>",
        message: `Line\n<script>alert("x")</script>`,
      }),
      deps,
    );
    assert.equal(emails[0]?.subject, "New lead: Hello <script> — Ada Lovelace");
    assert.match(emails[0]?.html ?? "", /&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;/);
    assert.equal((emails[0]?.html ?? "").includes("<script>"), false);
    assert.match(emails[0]?.text ?? "", /<script>alert\("x"\)<\/script>/);
  });

  it("returns success for a filled honeypot and does not store or email", async () => {
    const { deps, blobs, emails } = harness();
    const response = await read(
      await handleLead(post({ ...validContact, _honey: "https://spam.example" }), deps),
    );
    assert.equal(response.status, 200);
    assert.equal(response.json.success, true);
    assert.equal(typeof response.json.id, "string");
    assert.equal(blobs.length, 0);
    assert.equal(emails.length, 0);
  });

  it("treats a blank honeypot as a real lead", async () => {
    const { deps, blobs } = harness();
    const response = await read(await handleLead(post({ ...validContact, _honey: "   " }), deps));
    assert.equal(response.status, 200);
    assert.equal(response.json.success, true);
    assert.equal(blobs.length > 0, true);
  });

  it("allows only configured origins, plus localhost outside production", async () => {
    const allowed = harness();
    const ok = await read(await handleLead(post(validContact), allowed.deps));
    assert.equal(ok.headers.get("Access-Control-Allow-Origin"), "https://designanywhere.org");

    const www = harness();
    const wwwRes = await read(
      await handleLead(post(validContact, { Origin: "https://www.designanywhere.org" }), www.deps),
    );
    assert.equal(wwwRes.status, 200);
    assert.equal(wwwRes.headers.get("Access-Control-Allow-Origin"), "https://www.designanywhere.org");

    const evil = harness();
    const denied = await read(
      await handleLead(post(validContact, { Origin: "https://evil.example" }), evil.deps),
    );
    assert.equal(denied.status, 403);
    assert.equal(denied.json.success, false);
    assert.equal(denied.headers.get("Access-Control-Allow-Origin"), null);
    assert.equal(evil.blobs.length, 0);

    const preflight = harness();
    const options = await handleLead(
      new Request("https://api.designanywhere.org/api/lead", {
        method: "OPTIONS",
        headers: { Origin: "https://designanywhere.org", "Access-Control-Request-Method": "POST" },
      }),
      preflight.deps,
    );
    assert.equal(options.status, 204);
    assert.equal(options.headers.get("Access-Control-Allow-Origin"), "https://designanywhere.org");
    assert.equal(options.headers.get("Access-Control-Allow-Methods"), "POST, OPTIONS");

    const badPreflight = await handleLead(
      new Request("https://api.designanywhere.org/api/lead", {
        method: "OPTIONS",
        headers: { Origin: "https://evil.example" },
      }),
      harness().deps,
    );
    assert.equal(badPreflight.status, 403);
    assert.equal(badPreflight.headers.get("Access-Control-Allow-Origin"), null);

    const prodLocal = harness();
    const localDenied = await read(
      await handleLead(post(validContact, { Origin: "http://localhost:5173" }), prodLocal.deps),
    );
    assert.equal(localDenied.status, 403);

    const devLocal = harness({ env: productionEnv({ NODE_ENV: "development" }) });
    const localOk = await read(
      await handleLead(post(validContact, { Origin: "http://localhost:5173" }), devLocal.deps),
    );
    assert.equal(localOk.status, 200);
    assert.equal(localOk.headers.get("Access-Control-Allow-Origin"), "http://localhost:5173");

    const custom = harness({
      env: productionEnv({ CONTACT_ALLOWED_ORIGIN: "https://preview.example, https://other.example" }),
    });
    const customOk = await read(
      await handleLead(post(validContact, { Origin: "https://other.example" }), custom.deps),
    );
    assert.equal(customOk.status, 200);
    const customDenied = await read(
      await handleLead(post(validContact, { Origin: "https://designanywhere.org", "X-Forwarded-For": "203.0.113.99" }), custom.deps),
    );
    assert.equal(customDenied.status, 403);
  });

  it("does not email when the blob write fails, and hides the internal error", async () => {
    const { deps, emails } = harness({
      putBlob: async () => {
        throw new Error("disk full\n    at Blob.put (blob.js:1:1)");
      },
    });
    const response = await read(await handleLead(post(validContact), deps));
    assert.equal(response.status, 503);
    assert.deepEqual(response.json, { success: false, error: "Contact form is temporarily unavailable." });
    assert.equal(JSON.stringify(response.json).includes("disk full"), false);
    assert.equal(JSON.stringify(response.json).includes("blob.js"), false);
    assert.equal(emails.length, 0);
  });

  it("does not publish publicly when the token is rejected", async () => {
    let calls = 0;
    const { deps } = harness({
      putBlob: async () => {
        calls += 1;
        throw new Error("Access denied, please provide a valid token for this resource.");
      },
    });
    const response = await read(await handleLead(post(validContact), deps));
    assert.equal(response.status, 503);
    assert.equal(response.json.success, false);
    assert.equal(calls, 1);
    assert.equal(isPrivateAccessUnsupported(new Error("Access denied, please provide a valid token for this resource.")), false);
  });

  it("falls back to a public unguessable blob when private access is unsupported, then emails", async () => {
    const calls: BlobPutOptions[] = [];
    const order: string[] = [];
    const { deps } = harness({
      putBlob: async (pathname, _body, options) => {
        order.push(`blob:${options.access}`);
        calls.push(options);
        if (options.access === "private") {
          throw new Error("Blob access private is not supported for this public store");
        }
        return { pathname: `${pathname.replace(/\.json$/, "")}-suffix.json`, url: "https://public.example/secret" };
      },
      sendEmail: async () => {
        order.push("email");
        return "re_public_456";
      },
    });
    const response = await read(await handleLead(post(validContact), deps));
    assert.equal(response.status, 200);
    assert.equal(response.json.success, true);
    assert.equal(response.json.emailed, true);
    assert.equal(response.json.emailId, "re_public_456");
    assert.deepEqual(order.slice(0, 3), ["blob:private", "blob:public", "email"]);
    assert.equal(calls[1]?.access, "public");
    assert.equal(calls[1]?.addRandomSuffix, true);
    assert.equal(JSON.stringify(response.json).includes("public.example"), false);
  });

  it("still returns success when email fails after the blob is saved, and records the failure", async () => {
    const { deps, blobs } = harness({
      sendEmail: async () => {
        throw new Error("smtp down\n    at Resend.send (resend.js:9:1)");
      },
    });
    const response = await read(await handleLead(post(validContact), deps));
    assert.equal(response.status, 200);
    assert.deepEqual(response.json, {
      success: true,
      id: "2026-09-30T16:18:00.000Z-abc123",
      emailed: false,
    });
    assert.equal(JSON.stringify(response.json).includes("smtp down"), false);
    assert.equal(JSON.stringify(response.json).includes("resend.js"), false);
    assert.equal(blobs[0]?.options.allowOverwrite, false);
    const update = JSON.parse(blobs[1]?.body ?? "{}") as { emailed?: boolean; emailError?: string };
    assert.equal(blobs[1]?.options.allowOverwrite, true);
    assert.equal(blobs[1]?.pathname, blobs[0]?.pathname);
    assert.equal(update.emailed, false);
    assert.match(update.emailError ?? "", /smtp down/);
    assert.equal((update.emailError ?? "").includes("resend.js"), false);
  });

  it("writes an email-failure sidecar when the blob cannot be updated", async () => {
    let writes = 0;
    const paths: string[] = [];
    const { deps } = harness({
      putBlob: async (pathname, _body, options) => {
        writes += 1;
        paths.push(pathname);
        if (writes === 1) return { pathname };
        if (options.allowOverwrite && pathname.endsWith(".json") && !pathname.endsWith(".email-error.json")) {
          throw new Error("overwrite failed");
        }
        return { pathname };
      },
      sendEmail: async () => {
        throw new Error("mailbox full");
      },
    });
    const response = await read(await handleLead(post(validContact), deps));
    assert.equal(response.json.success, true);
    assert.equal(response.json.emailed, false);
    assert.equal(
      paths.at(-1),
      "leads/2026/09/2026-09-30T16:18:00.000Z-abc123.email-error.json",
    );
  });

  it("rate limits repeated posts from the same IP before storing another lead", async () => {
    const { deps, blobs } = harness();
    for (let i = 0; i < 5; i += 1) {
      const response = await read(
        await handleLead(post(validContact, { "X-Forwarded-For": "198.51.100.8" }), deps),
      );
      assert.equal(response.status, 200, `attempt ${i + 1}`);
    }
    const blocked = await read(
      await handleLead(post(validContact, { "X-Forwarded-For": "198.51.100.8" }), deps),
    );
    assert.equal(blocked.status, 429);
    assert.equal(blocked.json.success, false);
    assert.equal(blobs.filter((call) => call.options.allowOverwrite === false).length, 5);
  });

  it("names the required fields for an empty or malformed body and does not store it", async () => {
    const { deps, blobs, emails } = harness();
    const headers = { Origin: "https://designanywhere.org", "Content-Type": "application/json" };
    const url = "https://api.designanywhere.org/api/lead";
    const bodies = ["", "   \n", "{", "null", "[]", '"just a string"', "42", "not json"];
    for (const body of bodies) {
      const response = await read(
        await handleLead(new Request(url, { method: "POST", headers, body }), deps),
      );
      assert.equal(response.status, 400, `body ${JSON.stringify(body)}`);
      assert.equal(response.json.success, false);
      assert.equal(response.json.error, REQUIRED_LEAD_FIELDS_ERROR);
      assert.equal(response.headers.get("Access-Control-Allow-Origin"), "https://designanywhere.org");
    }

    const noBody = await read(
      await handleLead(
        new Request(url, { method: "POST", headers: { Origin: "https://designanywhere.org" } }),
        deps,
      ),
    );
    assert.equal(noBody.status, 400);
    assert.equal(noBody.json.error, "Required: name, email, message");

    const get = await read(await handleLead(post(validContact, {}, "GET"), deps));
    assert.equal(get.status, 405);
    assert.equal(blobs.length, 0);
    assert.equal(emails.length, 0);
  });

  it("names only the required fields that are missing, and keeps specific field errors", async () => {
    const { deps, blobs, emails } = harness();
    const empty = await read(await handleLead(post({}, { "X-Forwarded-For": "203.0.113.21" }), deps));
    assert.equal(empty.status, 400);
    assert.equal(empty.json.error, "Required: name, email, message");

    const noName = await read(
      await handleLead(
        post(
          { email: "ada@example.com", message: "Hello there." },
          { "X-Forwarded-For": "203.0.113.22" },
        ),
        deps,
      ),
    );
    assert.equal(noName.json.error, "Required: name");

    const noEmail = await read(
      await handleLead(
        post({ name: "Ada", message: "Hello there." }, { "X-Forwarded-For": "203.0.113.23" }),
        deps,
      ),
    );
    assert.equal(noEmail.json.error, "Required: email");

    const firstNameOnly = await read(
      await handleLead(
        post({ firstName: "Ada" }, { "X-Forwarded-For": "203.0.113.24" }),
        deps,
      ),
    );
    assert.equal(firstNameOnly.json.error, "Required: email, message");

    const badEmail = await read(
      await handleLead(
        post({ ...validContact, email: "not-an-email" }, { "X-Forwarded-For": "203.0.113.25" }),
        deps,
      ),
    );
    assert.equal(badEmail.status, 400);
    assert.equal(badEmail.json.error, "Please enter a valid email address");

    const tooLong = await read(
      await handleLead(
        post(
          { ...validContact, message: "A".repeat(5001) },
          { "X-Forwarded-For": "203.0.113.26" },
        ),
        deps,
      ),
    );
    assert.equal(tooLong.json.error, "Message must be at most 5,000 characters");
    assert.equal(blobs.length, 0);
    assert.equal(emails.length, 0);
  });

  it("stores and emails the JSON payload the live contact form sends", async () => {
    const payload = buildContactPayload(
      {
        firstName: "Ada",
        lastName: "Lovelace",
        email: "ada@example.com",
        phone: "555-0100",
        service: "Product Design",
        subject: "Prototype quote",
        message: "Need a bracket redesigned for machining.",
      },
      { honey: "", pageUrl: "https://designanywhere.org/contact/" },
    );
    const { deps, blobs, emails } = harness();
    const response = await read(
      await handleLead(post(payload, { "X-Forwarded-For": "203.0.113.80" }), deps),
    );
    assert.equal(response.status, 200);
    assert.equal(response.json.success, true);
    assert.equal(response.json.emailed, true);
    assert.equal(emails.length, 1);
    assert.equal(emails[0]?.to, DEFAULT_TO);
    assert.equal(emails[0]?.replyTo, "ada@example.com");
    assert.match(emails[0]?.text ?? "", /Need a bracket redesigned for machining/);
    const stored = JSON.parse(blobs[0]?.body ?? "{}") as { name?: string; pageUrl?: string; email?: string };
    assert.equal(stored.name, "Ada Lovelace");
    assert.equal(stored.email, "ada@example.com");
    assert.equal(stored.pageUrl, "https://designanywhere.org/contact/");
  });

  it("stores a quote estimate and uses service when subject is omitted", async () => {
    const { deps, blobs, emails } = harness();
    const response = await read(
      await handleLead(
        post(
          {
            name: "Grace Hopper",
            email: "grace@example.com",
            message: "Quote please",
            type: "quote",
            service: "Machine & Tooling Design",
            estimate: { total: 100, lines: [{ label: "Tooling <b>", hours: 1, cost: 100 }] },
          },
          { "X-Forwarded-For": "203.0.113.50" },
        ),
        deps,
      ),
    );
    assert.equal(response.status, 200);
    assert.equal(response.json.success, true);
    const stored = JSON.parse(blobs[0]?.body ?? "{}") as { type?: string; estimate?: { total?: number } };
    assert.equal(stored.type, "quote");
    assert.equal(stored.estimate?.total, 100);
    assert.equal(emails[0]?.subject, "New lead: Machine & Tooling Design — Grace Hopper");
    assert.match(emails[0]?.html ?? "", /Tooling &lt;b&gt;/);
  });

  it("stores a schedule-button quote and emails the service breakdown", async () => {
    const estimate = {
      description: "Handheld gadget <draft>",
      services: [
        { id: "product-design", label: "Product Design", hours: 24, rate: 85, cost: 2040 },
        { id: "prototype-dfm", label: "Prototype & DFM", hours: 24, rate: 85, cost: 2040 },
      ],
      total: 4080,
    };
    const { deps, blobs, emails } = harness();
    const response = await read(
      await handleLead(
        post(
          {
            name: "Ada Lovelace",
            firstName: "Ada",
            lastName: "Lovelace",
            email: "ada@example.com",
            phone: "555-0100",
            service: "Product Design",
            subject: "Schedule my project",
            message: "Project description:\nHandheld gadget\n\nEstimated total: $4,080",
            type: "quote",
            estimate,
            _honey: "",
            _url: "https://designanywhere.org/pricing",
          },
          { "X-Forwarded-For": "203.0.113.77" },
        ),
        deps,
      ),
    );
    assert.equal(response.status, 200);
    assert.equal(response.json.success, true);

    const stored = JSON.parse(blobs[0]?.body ?? "{}") as {
      type?: string;
      estimate?: {
        description?: string;
        total?: number;
        services?: Array<{ id?: string; hours?: number; rate?: number; cost?: number }>;
      };
    };
    assert.equal(stored.type, "quote");
    assert.equal(stored.estimate?.description, estimate.description);
    assert.equal(stored.estimate?.total, 4080);
    assert.equal(stored.estimate?.services?.length, 2);
    assert.equal(stored.estimate?.services?.[0]?.id, "product-design");
    assert.equal(stored.estimate?.services?.[0]?.hours, 24);
    assert.equal(stored.estimate?.services?.[0]?.rate, 85);
    assert.equal(stored.estimate?.services?.[1]?.cost, 2040);

    const text = emails[0]?.text ?? "";
    assert.match(text, /Handheld gadget <draft>/);
    assert.match(text, /Product Design · 24 h · \$85\/h · \$2040/);
    assert.match(text, /Prototype & DFM · 24 h · \$85\/h · \$2040/);
    assert.match(text, /Total: \$4080/);
    assert.match(text, /Estimated total: \$4,080/);
    const html = emails[0]?.html ?? "";
    assert.match(html, /Handheld gadget &lt;draft&gt;/);
    assert.match(html, /Product Design/);
    assert.equal(html.includes("<draft>"), false);
  });
});
