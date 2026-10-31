# KSA Legal, Regulatory, Tax and Compliance Requirements: Multi-Vendor Laundry Pickup/Delivery Marketplace in Jubail (as of 31 Oct 2026)

> NOT LEGAL OR TAX ADVICE. These are research notes compiled from public sources (many secondary: law-firm briefings, vendor docs, news). Items marked **[CONFIRM]** must be checked with a Saudi-licensed lawyer and a ZATCA-registered tax accountant before acting. Dates are given so stale items can be spotted. Research was time-boxed (~25 tool calls), so several areas (payment gateway licensing, BNPL, NCA, WhatsApp) have only thin sourcing; see Gaps.

---

## Q0. Launch vs later: one-page checklist (synthesis of sections below)

**Before launch (MVP, no online payments, vendors deliver with their own licensed means)**

1. Founder structure decided and lawful (Saudi founder, or foreign investor with MISA Investment Registration, or Premium Residency holder). An expat on a work visa running the business through a Saudi "front" = commercial concealment (tasattur). [Q1]
2. Commercial Registration (CR) with an e-commerce / online platform activity, via Saudi Business Center; e-shop registered in the CR (E-Commerce Law Art. 15). [Q1, Q2]
3. App/website disclosures per E-Commerce Law Arts. 6–10: name, contact, CR number; full terms, total price incl. VAT and delivery fees; itemised invoice; ad content rules. [Q2]
4. Customer terms reflecting 7-day rescission (before service is received) and the 15-day delay right; refund/complaint process. [Q2]
5. Vendor onboarding KYC: collect each laundry's CR + Balady municipal licence (+ VAT number if registered); display licence details where required (Art. 9). [Q2, Q7]
6. PDPL compliance: Arabic privacy policy, consent for marketing, records, breach plan (72h to SDAIA), data-subject request handling; legal basis for transferring data to Supabase Frankfurt (SCCs + risk assessment); check whether National Register registration is triggered. **Watch the Oct 2026 draft localisation rule.** [Q3]
7. Delivery model that does not use unlicensed freelance non-Saudi drivers (TGA). [Q6]
8. SMS sender ID registered via a licensed aggregator (needs CR). [Q8]
9. App Store / Play: published under the Saudi entity, in-app account deletion, privacy labels, Arabic UI. [Q9]
10. Bookkeeping set up from day 1 for VAT threshold monitoring and Zakat. [Q4]

**Later / triggered by growth**

- VAT registration when taxable supplies exceed SAR 375,000 / 12 months (voluntary from SAR 187,500). [Q4]
- ZATCA FATOORA Phase 2 integration once you are VAT-registered and fall in a wave (Wave 25 threshold is SAR 187,500, deadline 1 Feb 2027 for those in scope). [Q4]
- VAT "deemed supplier" exposure from 1 Jan 2026 for orders from **unregistered** resident vendors if the platform controls price/terms/payment. Design the model with an accountant before launch, because it affects pricing. [Q4]
- Online payments: use a SAMA-licensed PSP's marketplace/split product; do not hold vendor funds yourself without a licence. [Q5]
- Own driver fleet: only through TGA-licensed arrangements / Saudi freelancers on licensed apps. [Q6]

---

## Q1. Company setup: CR, ISIC activity, Saudi vs foreign founder, Investment Law 2025, tasattur, RCJY vs Balady

### Takeaway

A Saudi national can form an entity and obtain a CR directly through the Saudi Business Center. A foreign founder must register with MISA under the new Investment Law. The MISA licence was replaced by an "Investment Registration" from Feb 2025. An expat employee on a work visa cannot lawfully own or run the business behind a Saudi front: that is commercial concealment, with fines up to SAR 5M and deportation. In Jubail, the site address decides the authority. Premises inside Jubail Industrial City go through RCJY. Premises in Jubail town (Al-Balad) go through the municipality on Balady.

### Cited Findings

- The Investment Law (Royal Decree M/19, 11 Aug 2024) is in force. Its Implementing Regulations (Ministerial Decision 1086, 7 Feb 2025) **remove the MISA licence**: foreign investors must instead **register with MISA before investing**. One registration can cover multiple sectors, with annual updates due within 60 business days before the due date. — [Clyde & Co, Sept 2025](https://www.clydeco.com/en/insights/2025/09/ksa-investment-law-implementing-regulations)
- Regulations published in Umm Al-Qura on 25 Apr 2025. MISA now issues "Investment Registration Certificates". Foreign investors must register **each** investment; local investors may do so optionally. — [Baker McKenzie](https://insightplus.bakermckenzie.com/bm/banking-finance_1/saudi-arabia-publication-of-the-saudi-investment-laws-implementing-regulations); [Rödl & Partner](https://www.roedl.com/insights/saudi-arabien-new-investment)
- The "foreign investor" definition now covers natural persons as well as legal entities. **Existing minimum capital requirements are not explicitly removed** and still apply to certain activities. A Screening Committee maintains the restricted/prohibited activities list for the Investor's Guide, which was not yet published as of the Sept 2025 article. — [Clyde & Co](https://www.clydeco.com/en/insights/2025/09/ksa-investment-law-implementing-regulations)
- MISA's FAQ reportedly lists Premium Residency holders among those who may obtain Investment Registration. — [via search summary of MISA FAQ / Baker McKenzie](https://insightplus.bakermckenzie.com/bm/banking-finance_1/saudi-arabia-publication-of-the-saudi-investment-laws-implementing-regulations) [CONFIRM]
- MISA registration is separate from the CR, which the Ministry of Commerce issues. — [Baker McKenzie](https://insightplus.bakermckenzie.com/bm/banking-finance_1/saudi-arabia-publication-of-the-saudi-investment-laws-implementing-regulations)
- **Anti-Concealment Law (Royal Decree M/4):** non-Saudis may not engage or invest in any activity they are not licensed for under foreign-investment or other rules. Running a business under a Saudi citizen's name or licence is concealment. — [Anti-Concealment Law text, MISA-hosted](https://misa.gov.sa/app/uploads/2025/07/Anti-Concealment-Law.pdf); [BSA Law](https://bsalaw.com/insight/the-new-anti-concealment-law-in-saudi-arabia/)
- Penalties include fines of up to SAR 5M, closure, deportation of the non-Saudi and prosecution of the Saudi party. Reporters can receive up to 30% of fines. — [BSA Law](https://bsalaw.com/insight/the-new-anti-concealment-law-in-saudi-arabia/); [Bracewell](https://bracewell.com/node/53805)
- The 2021–22 correction window let violators regularise, including by obtaining Premium Residency. It closed 23 Aug 2021, with grace periods reported to 16 Feb 2022. — [KPMG 2021](https://kpmg.com/sa/en/home/insights/2021/03/rectifying-the-status-of-anti-concealment-law-violators.html); [Al Tamimi 2021](https://tamimi.com/news/ksa-penalties-waived-if-anti-concealment-law-violations-are-corrected-by-23-august-2021); [Ajel](https://english.ajel.sa/news/holders-of-premium-residency-visas-can-make-most-of-tasattur-status-correction-concessions)
- **ISIC codes:** Saudi Arabia uses ISIC Rev.4 extended with national digits. Online retail is commonly placed under class 4791 ("retail sale via internet"). Bahrain classifies operating an e-marketplace/portal under ISIC 6312, which is a useful analogue but not a Saudi code. The Ministry of Commerce added online business activities to the CR list in 2016. — [Noblecore (consultancy) ISIC guide 2026](https://noblecoreksa.com/isic-activity-code-saudi/); [Bahrain MOIC](https://moic.gov.bh/en/node/5815); [Amlak](https://amlak.net.sa/en/10397/); [Salla help](https://help.salla.sa/en/article/get-commercial-registration/dabogzkc3oi967ha6xclbgup)
- **Jubail jurisdiction:** licences for facilities inside Jubail Industrial City are issued, renewed and amended by RCJY through its "Shamel" e-services portal and need a CR plus a site lease or deed. Shop and office licences in Jubail town (Al-Balad) are issued by Jubail Governorate Municipality via Balady, need a notarised lease and CR, and may need an inspection. — [Rukn Services (commercial agency, weak source)](https://rukn-services.com/مكتب-خدمات-الكترونية-الجبيل/) [CONFIRM on rcjy.gov.sa / balady.gov.sa]
- RCJY is an autonomous government body (est. 1975) that administers Jubail and Yanbu industrial cities. — [Wikipedia](https://en.wikipedia.org/wiki/Royal_Commission_for_Jubail_and_Yanbu)

### Inferences

- For an app-only platform without customer-facing premises, the CR (with e-commerce/platform activity) is the core licence. A municipal or RCJY premises licence matters mainly if you lease an office or hub. Choose the office location knowing which regime applies. Many registered offices sit in Jubail town, under Balady.
- Pick activity codes in the Saudi Business Center activity picker. Look for internet retail (4791xx) and the "electronic platform / application management" style ICT activities (ISIC 6311/6312 family). The exact 6-digit codes are **[CONFIRM]**: I could not verify the specific Saudi code numbers.
- An expat founder's realistic lawful options:
  1. Premium Residency, then own the business directly (possibly with MISA registration).
  2. A foreign-owned company via MISA Investment Registration, with the founder holding an investor/company visa. This means leaving the current employer's sponsorship. Whether the employer's consent is needed is a **[CONFIRM]**.
  3. A Saudi co-founder holding genuine ownership and control, with the expat as a properly employed or contracted staff member. This is legitimate only if the expat is not the real owner.
     Side-businesses by a work-visa expat are a classic tasattur pattern, so this is the highest legal risk in the project.

### Gaps

- Current minimum capital for a foreign-owned e-commerce/marketplace company post-2025. The old figures were often cited at SAR 500k, but no 2025–26 source was confirmed.
- Current Premium Residency categories and fees in 2026, including newer entrepreneur/investor categories. Not researched.
- Exact Saudi 6-digit ISIC codes for "electronic marketplace platform".
- Official RCJY licensing page content. Searches returned only aggregator pages.

---

## Q2. E-commerce law, Maroof/authentication, disclosures, platform liability, refunds for services

### Takeaway

The E-Commerce Law (2019) and its Implementing Regulations (effective 31 Jan 2020) apply to the platform and to each vendor as "service providers". Article 16 lets the Ministry of Commerce issue rules specifically for **intermediary platforms**. Consumers can rescind service contracts within 7 days if the service has not yet been received, and can cancel with a refund if delivery is more than 15 days late. Fines reach SAR 1M, plus possible blocking of the e-shop.

### Cited Findings (primary text: [E-Commerce Law, MISA-hosted English translation](https://misa.gov.sa/app/uploads/2025/07/E-Commerce-Law.pdf))

- Defines "Merchant" (registered in the CR) vs "Practitioner" (practising e-commerce without a CR).
- **Art. 5:** do not retain consumer personal data beyond what the transaction needs. Do not use or disclose it without consent. The provider is responsible for data held by its agents.
- **Art. 6:** the e-shop must disclose:
  - the provider's name and address, unless registered with an e-shop authentication entity;
  - contact information;
  - CR name and number.
- **Art. 7:** before the contract, provide terms plus contracting procedures, provider information, service characteristics, total price including all taxes and delivery fees, payment and delivery arrangements, and warranty.
- **Art. 8:** provide an itemised invoice with total price incl. taxes and delivery fees, and the date and place of delivery.
- **Art. 9:** providers in licensed or regulated professions must disclose their licensing agency and licence details.
- **Arts. 10–12:** electronic ads are legally binding parts of the contract. Ads must name the service and provider and give contact information. No misleading claims or unlicensed trademarks. The Ministry can order withdrawal within 1 day.
- **Art. 13:** the consumer may rescind within **7 days** of receipt or of the service contract date, **provided the service has not been received or benefited from**. The consumer bears rescission costs unless agreed otherwise. Exclusions include accommodation, transport and catering services, customised products, and others set in the Regulations.
- **Art. 14:** if delivery or execution is delayed **>15 days** beyond the contract or agreed date, the consumer may rescind and claim a refund plus costs (force majeure excepted). The provider must notify anticipated delays.
- **Art. 15:** a merchant must register its e-shop in the Commercial Register.
- **Art. 16:** the Ministry of Commerce may regulate (a) e-shop authentication entities and (b) **electronic platforms acting as intermediaries** between service providers and consumers.
- **Arts. 17–18:** urgent blocking of the e-shop is possible. Penalties are a warning, a fine up to **SAR 1,000,000**, suspension, or blocking. Decisions may be published at the violator's expense (Art. 21).
- The Implementing Regulations were issued and took effect 31 Jan 2020. — [Digital Policy Alert](https://digitalpolicyalert.org/change/6573)
- Law-firm commentary says the Regulations impose obligations on intermediary platforms, including know-your-merchant duties (collecting and verifying merchant information) and take-down of infringing content. — [Mondaq / Legal500 commentary](https://www.mondaq.com/saudiarabia/economic-analysis/844624/e-commerce-law); [Clyde & Co e-commerce update PDF](https://cdn.clydeco.com/clyde/clyde/media/locations/middle%20east/reports/clydeco-ksa-e-commerce-law-interactive-update-0919.pdf)
- Salla (a major Saudi e-commerce platform) tells its merchants they need a CR with an e-commerce activity, or a freelance document, plus Maroof/Saudi Business Center authentication, and warns of fines, suspension or blocking. — [Salla help](https://help.salla.sa/en/article/merchant-ecommerce-obligations/g0cbvwqncrfmptexs580y6f7)
- A CR with an e-commerce activity and a free Maroof account are commonly cited requirements for online sellers. — [Noblecore (consultancy)](https://noblecoreksa.com/?p=816)

### Inferences

- **Laundry-specific refund design:** once items are picked up and washing starts, the service is being "received", so the Art. 13 rescission right likely ends then. Before pickup, allow free cancellation. Damage and loss claims fall under the general warranty and consumer-protection law, not Art. 13. Write a clear damaged/lost-garment policy with a liability cap, a claim window and evidence (photos at pickup). **[CONFIRM]**
- The platform should display each vendor's legal name, CR number and municipal licence on its listing (Arts. 6 and 9), and keep vendor KYC records to meet the intermediary KYC duties.
- Turnaround commitments: a >15-day delay gives a refund right. Laundry SLAs are far shorter, but build delay notifications.
- Maroof has been migrating into the Saudi Business Center e-commerce authentication service. The current branding and whether authentication is mandatory or optional are **[CONFIRM]**.

### Gaps

- I did not retrieve the full Implementing Regulations text (platform-specific articles, complaint timelines, data retention).
- No source confirmed any new 2025–26 MoC rules issued under Art. 16 for intermediary platforms.
- The separate Consumer Protection Law / Anti-Commercial Fraud provisions for services were not researched.

---

## Q3. Data protection (PDPL), cross-border transfer and Supabase Frankfurt, registration, DPO, local hosting, cloud regions

### Takeaway

Under the **current** rules, hosting in the EU (Frankfurt) is permitted if the PDPL transfer conditions are met. SDAIA's adequacy list was still unpublished as of the latest source, so in practice that means standard contractual clauses (SCCs) plus a transfer risk assessment. **However, SDAIA's draft amendments (consultation 6 Oct – 5 Nov 2026) would require controllers to store personal data inside the Kingdom.** If adopted, the rule takes effect 60 days after Gazette publication, which could be early-to-mid 2027. This is the single biggest architecture risk for a Supabase-Frankfurt stack. Plan for a KSA-region migration path.

### Cited Findings

- The PDPL became enforceable in Sept 2024. — [Clyde & Co, Sept 2024](https://www.clydeco.com/en/insights/2024/09/saudi-arabia-s-personal-data-protection-law-become)
- SDAIA published the updated **Transfer Regulation on 1 Sept 2024**. It is an adequacy-based framework. Without adequacy, the safeguards are SCCs, binding common rules, or certificates of accreditation (binding codes of conduct were removed). The **adequacy list was not issued as of March 2025**. — [Clyde & Co, Mar 2025](https://www.clydeco.com/en/insights/2025/03/update-on-saudi-arabia-risk-assessment-guidelines); [Baker McKenzie on SCCs](https://insightplus.bakermckenzie.com/bm/data-technology/saudi-arabia-updates-data-transfer-regulations-and-introduces-the-first-set-of-standard-contractual-clauses)
- A Saudi controller relying on safeguards must do a **transfer risk assessment**, covered by SDAIA guidelines from Feb 2025. One source says the obligation was narrowed in the 2024 version. Another says it remains for safeguard-based transfers and for continuous or widespread sensitive-data transfers. — [Clyde & Co](https://www.clydeco.com/en/insights/2025/03/update-on-saudi-arabia-risk-assessment-guidelines); [K&L Gates, Nov 2025](https://www.kslaw.com/news-and-insights/international-personal-data-transfers-under-saudi-arabias-data-protection-law) (sources partially conflict)
- **National Register (current rules):** registration is mandatory for controllers that are public entities, whose main activity is personal-data processing, or that process sensitive data. It currently applies only to KSA-based controllers. The certificate is valid up to 5 years. — [Bird & Bird 2024](https://twobirds.com/en/insights/2024/saudi-arabia-qualified-obligation-on-data-controllers-to-register-with-data-protection-authority); [Baker McKenzie handbook](https://resourcehub.bakermckenzie.com/en/resources/global-data-and-cyber-handbook/emea/saudi-arabia/topics/dpos-and-notification-requirements)
- **DPO (current, Aug 2024 DPO Rules):** required for public entities doing large-scale processing, for core activities involving regular and systematic monitoring, or for core activities based on sensitive data. The DPO can be internal or external. — [Securiti](https://securiti.ai/assessments/saudi-arabia-personal-data-protection-law-pdpl/); [GoTrust](https://www.gotrust.tech/ksa)
- **Draft amendments (Oct 2026, not yet adopted):** — [Clyde & Co, Oct 2026](https://www.clydeco.com/en/insights/2026/10/sdaia-publishes-draft-amendments-to-the-pdpl); [Pinsent Masons](https://www.pinsentmasons.com/Out-Law/Analysis/Saudi-consultation-proposes-data-protection-reform); [Al Tamimi, 9 Oct 2026](https://www.tamimi.com/news/sdaia-opens-public-consultation-on-proposed-amendments-to-the-pdpl-implementing-regulation/)
  - Consultation runs **6 Oct – 5 Nov 2026** on Istitlaa. Entry into force would be 60 days after Gazette publication.
  - **New Art. 23: controllers must store personal data within the Kingdom.** Transfers and disclosures abroad would remain allowed if PDPL-compliant. No specific exceptions are described.
  - **Registration becomes mandatory** for any controller that **transfers or discloses personal data outside KSA**, in addition to the existing triggers.
  - Breach notification to SDAIA within **72h regardless of harm likelihood**.
  - DPIA required for large-scale processing, systematic monitoring, emerging technology, automated decisions and minors.
  - Privacy policy must be in clear, simplified language customary for the users. Clyde & Co reads this as likely meaning Arabic.
  - Marketing: verify and keep evidence of consent, provide easy withdrawal, and delete derived data on withdrawal.
  - Requests from SDAIA must be answered in 20 business days. An unanswered data-subject request is deemed rejected after 30 days.
  - Pinsent Masons calls localisation "one of the most consequential" amendments.
- **KSA cloud regions:**
  - Google Cloud opened a Dammam region with Aramco (announced Dec 2020, launched the following year). — [DCD / news summaries](https://datacenterdynamics.com/en/news/aws-plans-to-launch-saudi-arabian-cloud-region-in-2026-promises-53bn-investment)
  - AWS has a Saudi region targeted for **Dec 2026** (3 AZs, USD 5.3bn+). — [DatacenterDynamics](https://datacenterdynamics.com/en/news/aws-plans-to-launch-saudi-arabian-cloud-region-in-2026-promises-53bn-investment); [Data Centre Magazine](https://datacentremagazine.com/articles/aws-invests-5.3bn-in-saudi-arabia-launches-cloud-region)
  - Azure: sources conflict. One says regions launched in 2022; another says "Saudi Arabia East" is available from Q4 2026. — [Momentum X buyer's guide (weak)](https://momentumx.cloud/saudi-cloud-providers-2026/) [CONFIRM]

### Inferences

- **Supabase does not (to my knowledge) offer a KSA region.** Its regions are hosted on AWS, so it might add one after the AWS Saudi region launches, but that is unconfirmed. If localisation is adopted, options include:
  - self-hosting Supabase (or plain Postgres) on Google Cloud Dammam, Oracle Jeddah/Riyadh, STC Cloud, or AWS Saudi once live;
  - keeping primary storage in KSA and transferring only as needed under SCCs.
    Architect for portability now: standard Postgres, no lock-in to Frankfurt-only features.
- Under current rules, using a non-KSA processor makes the platform a controller transferring data abroad. Needed now: SCCs (SDAIA template) with the processor, a transfer risk assessment, and documented records. Under the draft, this transfer alone would also trigger **mandatory National Register registration**.
- A DPO is probably not mandatory now. Location tracking of couriers or customers could arguably be "regular and systematic monitoring", so appointing an external DPO is cheap insurance. **[CONFIRM]**
- Location data is not "sensitive data" by default under the PDPL definitions as commonly summarised. I did not find a separate location-data residency rule.

### Gaps

- Whether SDAIA has published an adequacy list since March 2025. No source found; EU adequacy status is unknown.
- NCA Cloud Cybersecurity Controls (CCC) / Essential Cybersecurity Controls apply mainly to government and critical national infrastructure entities and to cloud providers serving them. I found no source in this session confirming applicability to a private consumer marketplace. Likely not applicable at launch **[CONFIRM]**.
- Oracle (Jeddah, Riyadh), STC Cloud, Alibaba and Huawei KSA regions were not verified in this session.
- The final outcome of the Oct 2026 consultation is unknown as of 31 Oct 2026.

---

## Q4. Tax: VAT, FATOORA e-invoicing waves, marketplace VAT (deemed supplier), Zakat

### Takeaway

VAT is 15%. Registration is mandatory above SAR 375,000 of taxable supplies in 12 months and voluntary from SAR 187,500. FATOORA Phase 2 integration now reaches small taxpayers: Wave 25 covers VAT-registered taxpayers with revenue over SAR 187,500 in any year 2022–2025, with integration due 1 Feb 2027. **From 1 Jan 2026, a marketplace facilitating supplies from VAT-unregistered resident vendors can be a "deemed supplier"** that must charge VAT on the whole order value, unless it does not control pricing, terms, payment or complaints. This is material for a laundry marketplace whose vendors are mostly small and unregistered.

### Cited Findings

- Mandatory VAT registration applies above SAR 375,000 taxable supplies (actual or expected over 12 months), with the application due within 30 days of month-end. Voluntary registration is available from SAR 187,500. The rate is 15%. — [Wafeq](https://www.wafeq.com/en-sa/tax-and-reporting/vat-registration-in-saudi-arabia-zatca-step-by-step-guide-for-businesses); [ClearTax](https://cleartax.com/sa/who-should-register-vat-ksa); [Zoho](https://www.zoho.com/sa/books/vat/faq/vat-reg/index.html)
- **Wave 24:** taxpayers with VAT-subject revenue over SAR 375,000 in 2022, 2023 or 2024, integration by 30 June 2026. — [ZATCA news](https://zatca.gov.sa/en/Pages/news_1426.aspx); [EY, Oct 2025](https://taxnews.ey.com/news/2025-2023-saudi-arabia-announces-24th-wave-of-phase-2-e-invoicing-integration); [KPMG](https://kpmg.com/us/en/taxnewsflash/news/2025/10/saudi-arabia-mandatory-e-invoicing-24th-group-taxpayers.html)
- **Wave 25 (announced 24 July 2026):** taxpayers with VAT-taxable revenue over **SAR 187,500** in any of 2022–2025, integration by **1 Feb 2027**. — [EY, Aug 2026](https://taxnews.ey.com/news/2026-1705-saudi-arabia-announces-25th-wave-of-phase-2-e-invoicing-integration); [VATupdate](https://www.vatupdate.com/2026/07/27/zatca-announces-wave-25-of-e-invoicing-threshold-halved-to-sar-187500-integration-deadline-1-february-2027/)
- Penalties for e-invoicing non-compliance are reportedly SAR 5,000–50,000. — [VATupdate (secondary)](https://www.vatupdate.com/2026/06/16/wave-24-deadline-30-june-2026-sar-375000-threshold/)
- **Deemed supplier (VAT IR Art. 47):**
  - Most amendments took effect April 2025, and the expanded Art. 47(3) applies from **1 Jan 2026**. A marketplace facilitating supplies from **resident suppliers not registered for VAT** is the deemed supplier: treated as buying and reselling, it charges, invoices and reports VAT.
  - "Personal and on-demand services platforms" are listed as electronic marketplaces.
  - Not a deemed supplier if the platform only processes payments, or only lists or advertises without setting terms or demanding payment, and does not control pricing, terms, customer interaction, complaints or discounts. "The degree of control exercised by the platform is a decisive factor."
    — [Grant Thornton KSA](https://www.grantthornton.sa/insights/articles-and-publications/vat_and_electronic_marketplace_in_saudi_arabia/)
- ZATCA issued deemed-supplier guidelines on 25 Dec 2025. — [ZATCA guideline PDF](https://zatca.gov.sa/en/HelpCenter/guidelines/Documents/Guideline-for-Persons-Liable-to-Pay-Tax-in-Special-Cases-Deemed-Suppliers.pdf); [Alvarez & Marsal, Feb 2026](https://www.alvarezandmarsal.com/node/92006); [KPMG](https://kpmg.com/sa/en/insights/tax-insights/vat-guideline-for-persons-obligated-to-pay-tax-in-special-cases-deemed-suppliers.html)
- VAT IR amendments approved April 2025. — [PwC](https://www.pwc.com/m1/en/services/tax/middle-east-tax-news-alerts/2025/approved-amendments-to-the-vat-implementing-regulations.html); [DLA Piper, June 2025](https://www.dlapiper.com/insights/publications/gulf-tax-insights/2025/gulf-tax-insights-may-2025/saudi-arabia-amends-the-vat-implementing-regulations)

### Inferences

- **Business-model decision needed before launch:**
  - **(a) Platform sets prices, collects payment and handles complaints.** Likely a deemed supplier for orders from unregistered laundries. It must then register for VAT (deemed supplies count toward the threshold), charge 15% on the full order, and issue e-invoices. This is effectively a principal model.
  - **(b) Pure listing/lead-gen model.** The vendor sets its own price, the customer pays the vendor (e.g. cash on delivery to the vendor), and the platform only charges vendors a commission or subscription. The platform's own VAT exposure is then just on its commission revenue.
    An accountant must model this. **[CONFIRM]**
- The platform's own commission revenue counts toward its own SAR 375k threshold. Once VAT-registered, it will fall into the next FATOORA wave, so use invoicing software that is Phase-2 ready from the start.
- Zakat: Saudi- and GCC-owned companies file annual Zakat returns with ZATCA, commonly cited at 2.5% of the Zakat base. Foreign-owned shares pay 20% corporate income tax. **Not verified with a source in this session. [CONFIRM]**

### Gaps

- Zakat rate, base and the simplified small-business regime were not sourced (searches returned VAT only).
- Exact deemed-supplier invoicing mechanics (who issues the e-invoice, how vendor invoices to the platform work) are not detailed.

---

## Q5. Payments: SAMA, licensed PSPs, collecting on behalf of vendors, BNPL, COD

### Takeaway

I found **no Saudi equivalent of the EU/UK "commercial agent" exemption**. A platform that receives customer funds and later pays vendors risks performing a regulated payment service without a SAMA licence. The safe route is a SAMA-licensed PSP/aggregator's marketplace or split-payment product, where the PSP holds and settles funds. A Payment Technical Service Provider (pure connectivity) needs no SAMA licence, but contracting with and onboarding merchants is excluded from that carve-out.

### Cited Findings

- SAMA Payment Services Provider rules: a PSP needs a **SAMA non-objection letter** before appointing an agent, and SAMA may revoke it for contraventions. — [SAMA Rulebook](https://rulebook.sama.gov.sa/en/node/1457)
- A SAMA circular says a Payment Technical Service Provider (PTSP) is a support service for payments that **does not currently require a SAMA licence**. Excluded from the carve-out are directly contracting with merchants, registering them, and doing matching or merchant-data verification. A later circular requires such providers to obtain SAMA Payments technical approvals and to limit themselves to connectivity and technical support. — [SAMA Rulebook](https://www.rulebook.sama.gov.sa/en/node/4793) [CONFIRM current circular version]
- The EU/UK commercial-agent exclusion does **not** cover agents acting for both payer and payee, i.e. true two-sided marketplaces. Even in the EU, a marketplace collecting for vendors usually needs a licence or a licensed partner. — [FCA](https://www.fca.org.uk/firms/commercial-agent-exclusion-cae); [DNB](https://www.dnb.nl/en/sector-information/open-book-supervision/open-book-supervision-sectors/payment-institutions/licensing-requirement-for-payment-service-providers-overview/payment-services-not-requiring-authorisation/)

### Inferences

- **Launch:**
  - Cash or card-on-delivery **paid directly to the vendor**. This avoids payment licensing and fits the "listing" VAT model (Q4b).
  - Alternatively, the platform takes payment only as **its own revenue** (e.g. a delivery fee it actually supplies).
- **Later:** integrate a SAMA-licensed PSP with sub-merchant / split-settlement features. Moyasar, Tap, HyperPay, PayTabs, Checkout.com and Geidea are commonly used in KSA. Each one's current SAMA licence status and marketplace product **[CONFIRM]** on SAMA's licensed-entities list. Vendors would be onboarded as sub-merchants by the PSP (KYC by the PSP).
- mada support is effectively expected for Saudi consumers. Apple Pay runs over mada and cards. STC Pay (now STC Bank) and BNPL (Tabby, Tamara) are available via PSP integrations. BNPL providers are SAMA-licensed finance companies, so the platform merely integrates them.
- Do not build an escrow or wallet that holds vendor balances without legal sign-off.

### Gaps

- No primary source in this session on: the SAMA licensed PSP list, specific gateways' marketplace products, BNPL rules, cash-on-delivery regulation, or whether SAMA has issued explicit marketplace guidance. A fintech lawyer must confirm.

---

## Q6. Delivery: TGA rules for delivery apps and drivers

### Takeaway

Since April 2024, TGA rules phase non-Saudi couriers out of self-employment. Non-Saudis may deliver only as employees of **licensed light-transport/delivery companies** working through licensed apps, in uniform, with TGA-linked face verification. Freelance delivery is reserved for Saudis. TGA is actively penalising apps that dispatch through unlicensed carriers or manual methods.

### Cited Findings

- First-phase rules took effect in April 2024:
  - non-Saudis must limit delivery work to licensed apps, via light-transport companies, and wear a uniform;
  - Saudis may be self-employed;
  - a 14-month transition for non-Saudis, implying full effect around mid-2025;
  - delivery companies must activate driver face verification linked to TGA;
  - 37 licensed delivery apps/companies and 100 licensed light-transport companies at the time.
    — [Gulf News, 5 Apr 2024](https://gulfnews.com/world/gulf/saudi/saudi-aabia-new-rules-for-delivery-services-sector-take-effect-1.101979587); [Gulf News](https://gulfnews.com/world/gulf/saudi/self-employment-banned-for-non-saudis-in-delivery-services-1.100627812); [Al Riyadh Daily](https://alriyadhdaily.com/article/caecd0429a84468e918b739bd6545c4c)
- About 4.3M delivery violations were recorded in one month (Sept 2024), including apps contracting with unauthorised carriers. — [Gulf News](https://gulfnews.com/world/gulf/saudi/saudi-arabia-43m-delivery-service-violations-recorded-in-september-1.1729340411382)
- TGA warned it may penalise or block delivery apps used by restaurants and online retailers that rely on manual dispatch or unlicensed carriers or vehicles. Republished 2026. — [Zawya / Saudi Gazette](https://www.zawya.com/en/world/middle-east/saudi-tga-warns-of-penalizing-delivery-apps-that-ship-their-products-through-unlicensed-carriers-i8eo2zsq)
- TGA froze new motorcycle delivery licences for app-based services pending new regulations (2024). — [Gulf News](https://gulfnews.com/amp/world/gulf/saudi/saudi-arabia-freezes-new-motorcycle-delivery-licences-operating-through-mobile-apps-as-regulatory-changes-loom-1.1728986009688)
- HRDF supports **Saudi** citizens delivering via apps with their own vehicles. — [HRDF](https://www.hrdf.org.sa/en/products-and-services/programs/individuals/enable/financial-aid-for-delivery-app-workers/apply/)

### Inferences

- A platform that dispatches couriers itself is likely an "order delivery app" needing **TGA licensing**. Avoid this at launch:
  - let each laundry pick up and deliver with its own employees and vehicles, which is the laundry's own service, using vehicles registered to its CR; or
  - integrate a TGA-licensed delivery company or app.
- If a vendor uses its own staff, the staff must be properly sponsored employees (Ajeer/Qiwa rules) and vehicles must be licensed for commercial use. Whether TGA rules for "delivery apps" bite when a laundry delivers its own goods ordered through a third-party platform is **[CONFIRM]**. The 2026 TGA warning to restaurants about manual dispatch suggests scrutiny.
- Keep vendor attestations about driver and vehicle compliance in vendor terms.

### Gaps

- 2025–2026 TGA regulation text: whether the transition is complete, the motorcycle freeze status, and the registration process for new delivery platforms. No primary tga.gov.sa source was retrieved.

---

## Q7. Laundry vendor licensing (Balady / municipal) and platform verification

### Takeaway

Laundries need a CR plus a municipal (Balady) premises licence under the "مغاسل الملابس والمفروشات" (clothes and furnishings laundries) conditions. Civil Defense safety via the Salama portal is also needed. Inside Jubail Industrial City, the licence comes from RCJY instead. The platform should verify both before onboarding (E-Commerce Law Arts. 6 and 9, plus intermediary KYC duties).

### Cited Findings

- Monshaat's Laundry Services Shop operation manual (updated Jan 2025) covers washing, dry cleaning, and laundry collection and delivery. It points to the Salama portal, Civil Defense-accredited safety firms, municipal requirements and Ministry of Interior requirements. — [Monshaat](https://monshaat.gov.sa/en/guide/6520/7280/7289)
- Balady publishes a laundry and furnishings conditions document (licensing, site and additional-activity requirements). — [Balady attachment](https://ebalady.momra.gov.sa/activityapi/activities/attachments/E11683A12AF84B908E31EA07ECA0A130/download)
- Practical guides: an inspection checks drainage, ventilation, Civil Defense approval and zoning. Washing and drying areas may need to be separate from customer reception. — [Qoyod](https://www.qoyod.com/en/blog/labor-market/laundry-project/); [Aviaan](https://aviaanaccounting.com/business-plan-for-laundromat-business-in-ksa/)
- Jubail split: RCJY (Shamel portal) for the industrial city, Balady/Jubail Municipality for the town. — [Rukn Services (weak)](https://rukn-services.com/مكتب-خدمات-الكترونية-الجبيل/)

### Inferences

- Vendor onboarding checklist:
  - CR (active, with a laundry activity);
  - Balady or RCJY licence number and expiry;
  - Civil Defense/Salama certificate;
  - VAT number if registered;
  - bank IBAN in the CR name;
  - authorised signatory ID.
- Re-verify on expiry. Show the licence number on the vendor page.

### Gaps

- The full text of the Balady laundry conditions was not extracted. Home-based laundry ("productive family" / freelance permit) eligibility is unknown.

---

## Q8. Communications: SMS sender IDs, WhatsApp, marketing consent

### Takeaway

Saudi SMS sender names must be pre-registered through licensed aggregators under CST's Sender Name governance. This requires a CR, a sender name matching the company or trademark, a NOC letter, and separate classified sender IDs (promotional ones carry an "-AD" suffix). Allow up to about a month.

### Cited Findings

- Requirements include a valid CR, a sender name matching the company name or activity (otherwise a trademark, Saudi domain or similar), and a NOC addressed to CST and the operators. 3-letter IDs reportedly need CR capital of at least SAR 100,000; 2-letter IDs are government-only. — [Unifonic docs](https://docs.unifonic.com/articles/products-documentation/ksa-sender-id-registration-requirmnets); [Unifonic NOC template](https://unifonic.com/hubfs/Technical%20Writing/NOC%20letter%20KSA.pdf)
- Promotional messages use an "-AD" sender. Service and warning messages need their own classified names. Content must be prepared and approved electronically within the entity. — [Taqnyat compliance](https://taqnyat.sa/assets/download/compliance-en.pdf); [Taqnyat blog](https://blog.taqnyat.sa/en/post/meta_seo/)
- Registration may take up to a month. — [Messente](https://support.messente.com/saudi-arabia-sms-regulation)
- AWS sender-ID registration for KSA is for international companies only. Local Saudi companies use local aggregators. — [AWS docs](https://docs.aws.amazon.com/end-user-messaging/latest/userguide/nx-country-reg-sa.html)
- Draft PDPL amendments tighten marketing consent: verify consent, keep evidence, provide easy withdrawal. — [Clyde & Co, Oct 2026](https://www.clydeco.com/en/insights/2026/10/sdaia-publishes-draft-amendments-to-the-pdpl)

### Inferences

- Use a Saudi aggregator (Unifonic, Taqnyat, etc.) for OTP and transactional SMS. Register a service sender name now and an "-AD" one only if you need marketing SMS.
- WhatsApp Business API via a Meta BSP is widely used for order updates. Treat marketing messages as needing opt-in under the PDPL.

### Gaps

- Primary CST Sender Name Governance Guide not retrieved; WhatsApp-specific Saudi rules not researched.

---

## Q9. App store requirements and publishing as a Saudi entity

### Takeaway

Apple requires in-app account deletion for any app that allows account creation (Guideline 5.1.1(v), enforced since mid-2022). Privacy labels and a privacy-policy URL are required on both stores. Publish under the Saudi company's developer account so that the seller name matches the CR.

### Cited Findings

- Apps that support account creation must let users initiate account deletion within the app. — [Apple App Review Help](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion); [Apple: Offering account deletion](https://developer.apple.com/support/offering-account-deletion-in-your-app)
- Requirement effective 30 June 2022 after an extension. — [iPhone in Canada](https://www.iphoneincanada.ca/2022/05/25/apple-reminds-developers-to-add-account-deletion-option-for-apps-by-june-30/)

### Inferences

- Google Play also requires in-app plus web account deletion, Data Safety forms, and a D-U-N-S number for organisation accounts. Apple organisation accounts also need a D-U-N-S number. Not sourced in this session **[CONFIRM]**.
- Arabic is not a store rule. It is a market expectation and (per the draft PDPL) likely required for the privacy policy.

### Gaps

- Google Play policy citations, and any Saudi-specific store rules (e.g. CST app requirements), were not researched.
