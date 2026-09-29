# Custom Website Platform — Technical Project Plan

## 1. Project Vision

Build a platform that allows an internal team to create customized websites for businesses using reusable themes, structured content, and optional business modules.

Customers receive a temporary demonstration website before committing. After approval and payment, the website is connected to a production domain and published.

The platform should support several website types without maintaining a separate codebase for every customer.

## 2. Primary Objectives

- Create customer website demos quickly.
- Manage all customer websites from one internal portal.
- Reuse tested themes and components.
- Support English, Arabic, and right-to-left layouts.
- Enable features according to each customer's requirements.
- Publish approved websites to customer domains.
- Keep websites fast, secure, mobile-friendly, and easy to maintain.
- Allow additional modules to be added without rebuilding the platform.

## 3. Initial Service Types

### 3.1 Business Display Website

- Business name and description
- Contact information
- Business hours
- WhatsApp and call buttons
- Location and map
- Social-media links
- Contact form

### 3.2 Services Website

Includes the Business Display features, plus:

- Service categories
- Individual service pages
- Service images
- Enquiry or quotation requests
- Gallery, testimonials, and FAQs

### 3.3 Product Catalog Website

Includes the Business Display features, plus:

- Product categories
- Product listings
- Product detail pages
- Images, descriptions, and displayed prices
- Search and filters
- Product enquiries

### 3.4 Booking-Request Website

Includes the Services Website features, plus:

- Service selection
- Preferred date and time
- Customer contact details
- Booking notes
- Admin booking-request management
- Manual confirmation by the business

The first version will support booking requests, not guaranteed real-time reservations.

### 3.5 Order-Request Website

Includes the Product Catalog features, plus:

- Shopping cart
- Quantity selection
- Delivery or collection choice
- Customer and address details
- Order submission
- Order-status management
- Manual confirmation by the business

No card information or online payment will be collected. Payment will happen separately through methods agreed between the business and its customer.

## 4. Product Architecture

```mermaid
flowchart LR
    A[Internal Portal] --> B[Customer Workspace]
    B --> C[Structured Content]
    B --> D[Theme Configuration]
    B --> E[Enabled Modules]
    C --> F[Website Renderer]
    D --> F
    E --> F
    F --> G[Temporary Demo]
    G -->|Approved| H[Production Publisher]
    H --> I[Customer Domain]
    J[(PostgreSQL)] --> B
    K[Media Storage] --> F
```

The platform will consist of three primary systems:

1. **Internal portal:** Manage customers, content, themes, modules, previews, approvals, and publishing.
2. **Website renderer:** Combine customer content, theme settings, and enabled modules into a website.
3. **Publishing system:** Generate demos and publish approved versions to production domains.

## 5. Recommended Technical Stack

| Area              | Technology                        | Purpose                                                |
| ----------------- | --------------------------------- | ------------------------------------------------------ |
| Primary language  | TypeScript                        | Shared frontend and server development                 |
| Web framework     | Next.js and React                 | Portal, website rendering, APIs, and static generation |
| Styling           | Tailwind CSS                      | Responsive layouts and controlled theme customization  |
| Database          | PostgreSQL                        | Customer, website, content, order, and booking data    |
| Database toolkit  | Prisma                            | Schema, migrations, and database access                |
| File storage      | S3-compatible object storage      | Logos, product images, galleries, and documents        |
| Validation        | Zod                               | Server and client data validation                      |
| Source control    | Git                               | Version control and release management                 |
| Automated testing | Vitest and Playwright             | Unit, integration, and browser testing                 |
| Background work   | Managed queue or scheduled worker | Publishing, notifications, and image processing        |

Begin as a modular monolith. Do not introduce microservices until usage and operational requirements justify them.

## 6. Application Structure

```text
apps/
  portal/          Internal administration portal
  storefront/      Customer website renderer
  worker/          Publishing and notification tasks

packages/
  database/        Database schema and access
  ui/              Shared portal components
  themes/          Website sections and theme variants
  modules/         Services, products, bookings, and orders
  validation/      Shared validation rules
  localization/    English, Arabic, and RTL utilities
  configuration/   Shared application configuration
```

## 7. Multi-Tenant Design

The platform will use one application and database for multiple customers.

Every customer-owned record must be connected to an organization identifier. Server-side authorization must verify that a user can access the requested organization before returning or changing data.

```text
Organization
├── Users and roles
├── Website
│   ├── Pages
│   ├── Theme configuration
│   ├── Enabled modules
│   ├── Domains
│   └── Published versions
├── Services
├── Products and categories
├── Booking requests
├── Order requests
├── Enquiries
├── Media assets
└── Activity history
```

## 8. Module System

Commercial packages should not be hard-coded into the application. The technical platform will enable or disable independent modules.

### Core modules

- Business profile
- Contact details
- WhatsApp and telephone actions
- Map and location
- Contact forms
- Gallery
- Testimonials
- FAQs
- English and Arabic

### Business modules

- Services
- Quote requests
- Product catalog
- Product enquiries
- Booking requests
- Shopping cart
- Order requests
- Analytics

A service type is a predefined collection of modules. This allows packages and pricing to change later without redesigning the platform.

## 9. Theme System

Themes will be assembled from reusable, controlled variants rather than unrestricted page editing.

Initial theme library:

- Three complete visual themes
- Three header variants
- Three or four hero variants
- Multiple service and product layouts
- Gallery, testimonial, FAQ, and contact variants
- Approved font and color presets

Example theme configuration:

```json
{
  "primaryColor": "#173B57",
  "accentColor": "#D5A021",
  "headingFont": "cairo",
  "bodyFont": "inter",
  "buttonStyle": "rounded",
  "headerVariant": "centered",
  "heroVariant": "split"
}
```

The portal will expose safe theme choices instead of arbitrary CSS. This protects responsiveness, accessibility, and maintainability.

## 10. Content Model

Store website content as structured data rather than raw page HTML.

Example service:

```json
{
  "name": "Deep Cleaning",
  "shortDescription": "Professional cleaning for apartments and villas.",
  "fullDescription": "Detailed service description",
  "imageId": "media_123",
  "priceLabel": "Starting from AED 250",
  "featured": true,
  "displayOrder": 1
}
```

Structured content can be reused across themes and safely edited from the portal.

## 11. English and Arabic

Localization must be included from the beginning.

Requirements:

- Localized content fields
- English and Arabic URLs
- Right-to-left rendering
- Language-specific fonts
- Language-specific SEO metadata
- Correct alignment and directional icons
- Independent publication status for each language

Recommended URL format:

```text
example.ae/en/services
example.ae/ar/services
```

Example localized content:

```json
{
  "en": {
    "name": "Deep Cleaning",
    "description": "English description"
  },
  "ar": {
    "name": "التنظيف العميق",
    "description": "Arabic description"
  }
}
```

## 12. Internal Portal Requirements

### Customer management

- Create and update customer workspaces
- Assign team members
- Record contact and business information
- Track project status

### Website management

- Select website type
- Enable and disable modules
- Manage pages and navigation
- Edit English and Arabic content
- Reorder sections
- Select theme variants
- Configure colors and fonts

### Media management

- Upload logos and images
- Resize and optimize images
- Generate thumbnails
- Require or suggest alternative text
- Restrict unsafe file types and oversized files

### Preview and approval

- Desktop and mobile preview
- Temporary customer demo link
- Demo expiry date
- Approval status
- Revision notes

### Publishing

- Publish approved content
- Connect domains
- Store publication history
- Roll back to a previous version
- Show the current production version

## 13. Demo Workflow

```text
Create customer workspace
→ Select service type and modules
→ Add sample or customer content
→ Select and customize theme
→ Internal quality check
→ Generate temporary demo
→ Customer review
→ Apply agreed revisions
→ Record approval
→ Connect domain after payment
→ Publish production website
```

Demo safeguards:

- Prevent search-engine indexing
- Display a preview notice
- Disable genuine orders and bookings
- Route forms to a test destination
- Apply an expiry date
- Do not require a customer domain

## 14. Publishing and Domains

The domain must be configuration, not application code.

Publishing requirements:

- Support preview and production environments
- Validate content before publication
- Create an immutable publication version
- Activate production forms only after launch
- Configure SSL automatically where possible
- Support custom domains
- Provide rollback
- Record who published each version and when

Suggested status model:

```text
Draft → Internal Review → Demo → Customer Approved → Publishing → Live
```

Additional statuses:

```text
Changes Requested | Suspended | Archived | Publishing Failed
```

## 15. Booking-Request Workflow

Initial booking requests will not guarantee availability.

```text
Customer selects service
→ Chooses preferred date and time
→ Enters contact information
→ Submits request
→ Business reviews request
→ Business confirms or proposes another time
```

Suggested statuses:

```text
New → Contacted → Confirmed → Completed
                  └→ Cancelled
```

Real-time availability, employee calendars, and calendar synchronization will be considered in a later phase.

## 16. Order-Request Workflow

```text
Browse products
→ Add products to cart
→ Enter customer details
→ Choose delivery or collection
→ Submit order request
→ Business confirms stock and final amount
→ Payment occurs outside the platform
```

Suggested statuses:

```text
Received → Confirmed → Preparing → Ready or Dispatched → Completed
              └→ Rejected or Cancelled
```

Each order item must preserve the submitted product name, quantity, and displayed price. Later product changes must not alter historical orders.

## 17. Security and Privacy

Minimum security requirements:

- Server-side organization access checks
- Secure password handling
- Administrator two-factor authentication
- Server-side validation
- Form rate limiting
- Spam protection
- Restricted file uploads
- Encrypted network connections
- Secrets stored outside source code
- Database backups
- Activity logs
- Least-privilege staff permissions
- Personal-data retention rules
- Secure data export and deletion

The platform must never request or store customer payment-card details.

## 18. Performance and Search Optimization

Customer websites should be mostly statically generated.

Requirements:

- Mobile-first responsive design
- Optimized images
- Minimal client-side JavaScript
- Page-level titles and descriptions
- Social-sharing metadata
- XML sitemap
- Robots configuration
- Canonical URLs
- Structured business information where appropriate
- Accessible headings, forms, and navigation
- Performance monitoring

## 19. Testing Strategy

### Automated testing

- Unit tests for validation and business rules
- Integration tests for database operations
- Authorization tests for customer separation
- Browser tests for major workflows
- Visual checks for themes and responsive layouts
- English and Arabic rendering tests
- Publishing and rollback tests

### Required browser workflows

- Create a customer
- Configure a website
- Add services and products
- Generate a demo
- Submit an enquiry
- Submit a booking request
- Submit an order request
- Publish a website
- Restore a previous version

### Manual launch checks

- Mobile, tablet, and desktop layouts
- English and Arabic content
- WhatsApp and call links
- Forms and notifications
- Maps and addresses
- Domain and SSL
- Search-engine metadata
- Image quality and loading speed

## 20. Delivery Phases

### Phase 1 — Foundation

- Repository and application structure
- Database schema and migrations
- Authentication
- Staff roles and permissions
- Organization isolation
- Customer and website records
- Media storage
- Activity logging

### Phase 2 — Website Engine

- Structured page renderer
- Reusable website sections
- Theme configuration
- Three initial themes
- Responsive layouts
- English, Arabic, and RTL support
- SEO foundation

### Phase 3 — Internal Portal

- Customer workspace
- Content editor
- Theme controls
- Section ordering
- Image management
- Desktop and mobile preview
- Draft saving

### Phase 4 — Demo and Publishing

- Temporary preview links
- Demo expiry
- Approval states
- Versioned publishing
- Custom-domain support
- Production activation
- Rollback

### Phase 5 — Business Modules

Build modules in this order:

1. Contact and WhatsApp
2. Services
3. Quote requests
4. Product catalog
5. Product enquiries
6. Booking requests
7. Cart and order requests

### Phase 6 — Operational Reliability

- Backups and restoration tests
- Error and uptime monitoring
- Spam prevention
- Performance testing
- Security review
- Data export
- Archiving and cancellation workflow

## 21. Features Deferred Beyond the MVP

- Unrestricted drag-and-drop builder
- Custom CSS entered by customers
- Online payment processing
- Real-time inventory
- Guaranteed real-time booking
- Native mobile application
- Advanced CRM
- Accounting integrations
- Email hosting
- AI chatbot
- Large theme marketplace
- Separate application deployments for every customer
- Microservices

## 22. MVP Completion Criteria

The MVP is complete when an authorized team member can:

1. Create a customer workspace.
2. Select a website type and enable modules.
3. Enter English and Arabic business content.
4. Add services, products, and images.
5. Select and customize one of three themes.
6. Preview the website on desktop and mobile.
7. Generate a protected temporary demo.
8. Record customer approval or requested changes.
9. Connect an approved website to a production domain.
10. Publish a versioned production website.
11. Receive genuine contact, booking, or order requests.
12. Restore the previous published version if necessary.

## 23. First Implementation Milestone

The first milestone should prove the complete workflow with one website type:

> Create a business in the portal, enter bilingual content, select a theme, generate a temporary demo, approve it, and publish it to a connected domain.

After this workflow is reliable, add services, products, booking requests, and order requests as controlled modules.

## 24. Key Technical Principles

- One platform, not one codebase per customer.
- Structured content, not uncontrolled HTML.
- Reusable components, not unlimited custom layouts.
- Modules independent from commercial pricing.
- English and Arabic support from the beginning.
- Static customer websites wherever practical.
- Customer isolation enforced on the server.
- Version every production publication.
- Start with a modular monolith.
- Expand complexity only after real customer demand.
