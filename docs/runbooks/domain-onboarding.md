# Domain onboarding runbook

Status: **from P0-04** (2026-10-01); the EN/AR customer instructions were reviewed by May Phoo Wai on 2026-10-03. The steps follow the research in [docs/research/2026-10-01-P0-04-domains.md](../research/2026-10-01-P0-04-domains.md). Timings, and the registrar checks marked _to confirm_, are filled in by the P0-04 live runs. Plan §19 is the design; this page is the procedure.

Rules:

- **Never change a customer's DNS ourselves** unless they give us access for exactly that, in writing.
- **Never publish a site on a domain before its checks pass** (plan §19.1). The publish workflow stops and prints the missing records.
- **Never paste API tokens** into chat, tickets or this repo. The domains tool reads its token from the environment.

## 1. Choose the path

```text
Does the customer agree to move the domain's DNS to Cloudflare (nameserver change)?
├── Yes → Path A (preferred): DNS on our Cloudflare account. Apex and www both work directly.
└── No (their IT or email provider manages DNS)
    └── Path B: they keep their DNS and add a www CNAME plus TXT records.
        Does their registrar redirect the apex (example.ae) to https://www.example.ae with a 301?
        ├── Yes, over HTTPS → Path B with the apex redirect at the registrar.
        └── No, or HTTP only → offer Path A again, or publish the www address only.
```

Prefer **Path A** whenever possible: it is the only path where the bare domain (`example.ae`) works over HTTPS without depending on the registrar. Apex proxying on Cloudflare for SaaS is Enterprise-only.

## 2. Before anything: the customer's current DNS

1. Get read access to the registrar or DNS panel, or ask the customer for a screenshot or export of **all** records.
2. Note every **email** record: `MX`, the SPF `TXT` (`v=spf1 …`), DKIM (`…._domainkey`), DMARC (`_dmarc`), `autodiscover`, `mail`. These must survive any change.
3. Note whether **DNSSEC** is on. It must be turned off before a nameserver change (path A).
4. Note who holds the registrar login (customer, previous web designer, IT company, e& or du account manager) and whether they can receive the registrant email.

## 3. Path A: DNS on our Cloudflare account

1. **Add the zone** in the Cloudflare account that serves the site: production for customers, dev for spikes. Use Websites → Add a domain → Free plan. Cloudflare imports the existing records: **compare them line by line with step 2**, and add anything missing, mail records first.
2. **Customer, at the registrar:** turn off DNSSEC, then replace the nameservers with exactly the two Cloudflare nameservers shown. Expect 15–60 minutes in the UAE and up to 24 hours elsewhere (_to confirm_ per registrar).
3. Wait until the zone shows **Active**.
4. **Zone settings** (research P1-12 §1, §3, §8). In the zone: **SSL/TLS** → **Overview** → **Full (strict)**; **SSL/TLS** → **Edge Certificates** → **Always Use HTTPS** on, **Automatic HTTPS Rewrites** on, **Minimum TLS Version** 1.2, **HTTP Strict Transport Security (HSTS)** left **off** (the router sends it; two sources would send two headers); **Caching** → **Configuration** → **Browser Cache TTL** → **Respect Existing Headers** (otherwise a longer zone value would keep old pages in browsers after a rollback).
5. **Attach the router** as a Workers Custom Domain for both `example.ae` and `www.example.ae`. Delete any existing `A`/`AAAA`/`CNAME` record on those two names first, or Cloudflare refuses. Check first, then send:

   ```bash
   node scripts/domains/add.mjs --path a --zone example.ae
   ```

   ```bash
   node scripts/domains/add.mjs --path a --zone example.ae --apply
   ```

   The first run only reads and prints what it would attach (and the zone settings of step 4). It stops if a name already serves another Worker. Never add customer hostnames to `apps/router/wrangler.jsonc`: a deploy would replace them.

6. **Pointers** (the release workflow does this; by hand only in a spike):
   - the canonical host (usually `www`) → the site pointer;
   - the other host → `pointer.ts redirect --host example.ae --to www.example.ae`.
7. **Check:**
   - `https://www.example.ae/` serves the site;
   - `http://www.example.ae/` redirects to `https://`;
   - `https://example.ae/any/path/?q=1` answers **301** to the same path on `www`;
   - the certificate is valid on both. Record how long issuance took.

## 4. Path B: the customer keeps their DNS (Cloudflare for SaaS)

1. **Create the custom hostname:**

   ```bash
   node scripts/domains/add.mjs --path b --hostname www.example.ae
   ```

   ```bash
   node scripts/domains/add.mjs --path b --hostname www.example.ae --apply
   ```

   The first run only checks and prints the planned write. With `--apply` it creates the hostname and prints the records to send to the customer:
   - `www` **CNAME** → our target (`sites.alahillah.com`; `sites.a-hillah.com` in the spike);
   - **TXT** `_cf-custom-hostname.www` (proves ownership);
   - possibly a **TXT** for the certificate (`_acme-challenge.www`).

2. **Send the customer instructions** (section 6), with the exact values filled in.
3. **Customer:** adds the records as "DNS only" / not proxied, and sets up the apex redirect to `https://www.example.ae` with a 301, if their registrar can.
4. **Check until live:**

   ```bash
   node scripts/domains/status.mjs --hostname www.example.ae
   ```

   `live: true` means the hostname and its certificate are both active. `problems` shows what Cloudflare still waits for.

5. **Pointer:** `www.example.ae` → the site pointer. The apex isn't served by us in path B.
6. **Check:** `https://www.example.ae/` serves the site with a valid certificate, and `example.ae` reaches it through the registrar's redirect. Record the timings.

Token for the tool: SSL and Certificates **Edit** on the SaaS zone only (Read is enough for `status` and `list`), plus Workers Scripts Read on the account for `list`. Keep it in the environment, never in a file in this repo. Path A also needs Workers Scripts **Edit** on the account and Zone **Read** on the customer zone.

**SaaS zone settings (unproven, P0-04 live proof):** the same values as path A step 4 on the SaaS zone, then `curl -I http://www.example.ae/` once the first hostname is live: it must redirect to `https://`. If the zone setting does not reach custom hostnames, record it in the P1-12 research note: the router then needs an `http:` → `https:` redirect for customer hosts.

**Our own hostnames on the SaaS zone:** the router's `*/*` route there would also catch our own hostnames (the api, the agency site). How to exclude them (script-less routes, or a separate zone for customer CNAMEs) is decided when the path B live proof runs (P1-12 decision, 2026-10-11). No production SaaS route exists until then.

### Removing a domain

When a customer leaves or moves away: first switch their pointer off (suspend or delete it; publishing.md), then detach the domain. Dry run, then send:

```bash
node scripts/domains/remove.mjs --path a --hostname www.example.ae
```

```bash
node scripts/domains/remove.mjs --path a --hostname www.example.ae --apply
```

Repeat for the apex on path A. On path B use `--path b --hostname www.example.ae` (this deletes the custom hostname and its certificate). The tool never touches a hostname that serves another Worker. Afterwards, tell the customer which DNS records they can delete.

## 5. Troubleshooting

| Symptom                                                 | Likely cause and fix                                                                                                                                                                       |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Path A zone stays **Pending**                           | Other nameservers are still listed, or DNSSEC is still on at the registrar. Only the two Cloudflare nameservers may remain.                                                                |
| Custom Domain refused                                   | A `CNAME`/`A` record still exists on that name. Delete it and retry.                                                                                                                       |
| Email stops after the nameserver change                 | A mail record was not imported. Re-add it from the step 2 notes (`MX`, SPF, DKIM, DMARC).                                                                                                  |
| Path B `status` shows "does not CNAME to this zone"     | The `www` CNAME is missing, misspelt, proxied at another CDN, or points to the wrong target. Check it with `dig www.example.ae CNAME`.                                                     |
| Path B certificate stays `pending_validation`           | The certificate TXT is missing or wrong. Compare it with `status` output; some panels append the domain to the name automatically (enter only `_acme-challenge.www`).                      |
| `https://example.ae` shows a certificate error (path B) | The registrar's redirect has no certificate for the apex. Use path A, or publish only `www`.                                                                                               |
| Old site still shows                                    | DNS caches (TTL). Wait for the old TTL to pass; lower TTLs a day before the next change.                                                                                                   |
| Demo link shows "Preview expired"                       | Its `expiresAt` has passed (410). Extend it with `pointer.ts set … --expires-at 2026-10-31T23:59:00+04:00` (a full date-time with an offset; the password is kept), or publish a new demo. |

## 6. Customer instructions (send with the exact values filled in)

Fill in `{…}` from the domains tool output. Send both languages. In the Arabic text, values (domains, records, links, phone numbers) stay left to right exactly as given: each placeholder there already sits between invisible left-to-right marks (U+200E), so keep them when you paste the value in, and send the Arabic part as right-to-left (`dir="rtl"` in an HTML email). The Arabic version lists the records instead of using a table, because tables in most email clients run left to right.

**Signature:** the Arabic trade name is «الأهلة» (confirmed by May Phoo Wai on 2026-10-03, as on the trade licence). Use exactly this form everywhere customers see it.

### English

> **Connecting {domain} to your new website**
>
> Hello {name},
>
> Your new website is ready to go live on **{www-domain}**. To connect it, please ask whoever manages your domain (your registrar account, IT company or previous web designer) to add these DNS records. Please don't change or delete any other record, especially the email records (MX, SPF, DKIM, DMARC), so your email keeps working.
>
> | Type  | Name / Host | Value       | Note                                           |
> | ----- | ----------- | ----------- | ---------------------------------------------- |
> | CNAME | `{name-1}`  | `{value-1}` | DNS only (not proxied), TTL "Auto"             |
> | TXT   | `{name-2}`  | `{value-2}` | Proves you own the domain                      |
> | TXT   | `{name-3}`  | `{value-3}` | Lets us issue the security (HTTPS) certificate |
>
> Some DNS panels add your domain to the name automatically. If so, enter only the part before your domain (for example `_cf-custom-hostname.www`).
>
> If your provider offers **URL forwarding**, please also forward **{domain}** to **https://{www-domain}** with a **permanent (301)** redirect.
>
> Once the records are added, it usually takes between a few minutes and a few hours. We'll confirm when your site is live. If anything is unclear, reply to this message or call us on {phone}.
>
> Thank you,
> Al Ahillah

### العربية

> **ربط النطاق ‎{domain}‎ بموقعك الإلكتروني الجديد**
>
> مرحبًا {name}،
>
> موقعك الإلكتروني الجديد جاهز للإطلاق على العنوان **‎{www-domain}‎**. لربطه، يُرجى أن تطلب من الجهة التي تدير نطاقك (حسابك لدى مسجّل النطاقات، أو شركة تقنية المعلومات، أو مصمم الموقع السابق) إضافة سجلات DNS التالية. يُرجى عدم تعديل أي سجل آخر أو حذفه، وخصوصًا سجلات البريد الإلكتروني (MX وSPF وDKIM وDMARC)، حتى يظل بريدك الإلكتروني يعمل.
>
> **السجل الأول** (لربط الموقع):
>
> - النوع: CNAME
> - الاسم / المضيف: `{name-1}`
> - القيمة: `{value-1}`
> - ملاحظة: ‏DNS فقط (من دون وكيل)، ومدة TTL تلقائية
>
> **السجل الثاني** (لإثبات ملكيتك للنطاق):
>
> - النوع: TXT
> - الاسم / المضيف: `{name-2}`
> - القيمة: `{value-2}`
>
> **السجل الثالث** (لإصدار شهادة الأمان HTTPS):
>
> - النوع: TXT
> - الاسم / المضيف: `{name-3}`
> - القيمة: `{value-3}`
>
> تضيف بعض لوحات التحكم اسم نطاقك إلى الاسم تلقائيًا. في هذه الحالة، أدخل الجزء الذي يسبق اسم نطاقك فقط (مثل `_cf-custom-hostname.www`).
>
> إذا كان مزوّد الخدمة يتيح **إعادة توجيه العنوان (URL Forwarding)**، فيُرجى أيضًا توجيه **‎{domain}‎** إلى **‎https://{www-domain}** بإعادة توجيه **دائمة (301)**.
>
> بعد إضافة السجلات، يستغرق الربط عادةً من بضع دقائق إلى بضع ساعات، وسنؤكد لك عندما يصبح موقعك متاحًا. إذا كان لديك أي استفسار، يمكنك الرد على هذه الرسالة أو الاتصال بنا على ‎{phone}.
>
> شكرًا لك،
> الأهلة

### Path A version (nameserver change)

Use the same greeting and closing, with this body instead of the table:

> **English:** Please ask whoever manages your domain to **turn off DNSSEC** (if it is on) and then replace the domain's nameservers with exactly these two: `{ns-1}` and `{ns-2}`. Remove any other nameserver. We have already copied your existing records, including email, so nothing else needs to change. The switch usually completes within an hour, and can take up to a day.
>
> **العربية:** يُرجى أن تطلب من الجهة التي تدير نطاقك **إيقاف DNSSEC** (إن كان مفعّلًا)، ثم استبدال خوادم الأسماء (Nameservers) الخاصة بالنطاق بهذين الخادمين فقط: `{ns-1}` و`{ns-2}`، مع حذف أي خادم أسماء آخر. لقد نسخنا مسبقًا جميع سجلاتك الحالية، بما فيها سجلات البريد الإلكتروني، لذلك لا يلزم تغيير أي شيء آخر. يكتمل التحويل عادةً خلال ساعة، وقد يستغرق حتى يوم واحد.

_Registrar panel labels (English / Arabic) for e&, du and AEserver are added after the P0-04 registrar checks._
