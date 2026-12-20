# NEXORA
## COMPLETE MASTER DEVELOPMENT PROMPT
### Multi-Tenant Restaurant Management SaaS Platform

You are acting as a senior software architect, full-stack engineer, UI/UX designer, database engineer, and security engineer.

Your task is to design and build a professional, production-oriented SaaS platform called NEXORA.

The project must be developed with clean architecture, professional UI/UX, secure multi-tenant database design, and maintainable code.

This is a real software product, not just a landing page or static dashboard mockup.

Do not rush. Work incrementally, test functionality, and maintain high code quality.

==================================================
1. BRAND IDENTITY
==================================================

Brand name: NEXORA

Slogan: One Platform. Every Restaurant.

Product type: Multi-Tenant Restaurant Management SaaS.

NEXORA is a centralized platform where many independent restaurants can register and manage their businesses.

Every restaurant must have its own:
- Dashboard.
- Branding.
- Logo.
- Cover image.
- Menu.
- Categories.
- Employees.
- Tables.
- Orders.
- Customers.
- Analytics.
- Settings.

The platform owner must have complete control over the platform.

The platform must support future expansion to hundreds or thousands of restaurants.

==================================================
2. TECHNOLOGY STACK
==================================================

Frontend:
- React
- Vite
- TypeScript
- Tailwind CSS
- shadcn/ui
- Lucide React

Routing:
- React Router

State management:
- Zustand

Server state:
- TanStack Query

Backend:
- Supabase
- PostgreSQL
- Supabase Auth
- Supabase Realtime
- Supabase Storage
- Supabase Edge Functions when necessary

Charts:
- Recharts

Forms:
- React Hook Form
- Zod

Use stable, compatible dependencies.

Do not replace React + Vite with Next.js.

Do not introduce unnecessary technologies.

==================================================
3. THREE MAIN INTERFACES
==================================================

Build three separate but interconnected interfaces.

A. SUPER ADMIN PANEL
B. RESTAURANT ADMIN PANEL
C. CUSTOMER WEBSITE

Each interface must have its own layout, navigation, permissions, and user experience.

==================================================
4. SUPER ADMIN PANEL
==================================================

The Super Admin is the platform owner.

The Super Admin has the highest authorized privileges.

Main navigation:

1. Overview
2. Restaurants
3. Restaurant Applications
4. Administrators
5. Platform Users
6. Subscriptions
7. Revenue Analytics
8. Platform Analytics
9. Activity Logs
10. Notifications
11. System Settings

Dashboard statistics:

- Total restaurants.
- Active restaurants.
- Pending applications.
- Suspended restaurants.
- Total users.
- Total orders.
- Platform revenue.
- Subscription statistics.
- Restaurant growth chart.
- Order growth chart.
- Recent activities.
- Recently registered restaurants.

Restaurant management:

- View restaurants.
- Search and filter.
- Approve applications.
- Reject applications.
- Suspend restaurants.
- Reactivate restaurants.
- View restaurant details.
- View restaurant statistics.
- View subscription status.
- Manage restaurant accounts.

Subscription management:

Create configurable subscription plans:

- Free
- Starter
- Pro
- Enterprise

Allow Super Admin to configure:
- Plan names.
- Prices.
- Features.
- Restaurant limits.
- Employee limits.
- Available functionality.
- Subscription duration.

Prepare the architecture for future payment integrations.

Do not pretend payments work without a real payment provider.

==================================================
5. ADMINISTRATOR MANAGEMENT
==================================================

This is a critical feature.

Super Admin must be able to create, invite, manage, suspend, and revoke administrator accounts.

Create a dedicated section:

Super Admin → Administrators

Supported roles:

1. Super Admin
2. Platform Admin
3. Restaurant Owner
4. Restaurant Manager
5. Waiter
6. Kitchen Staff

Super Admin capabilities:

- Invite Platform Admins.
- Invite restaurant administrators.
- Assign users to restaurants.
- Assign roles.
- Configure permissions.
- View administrator accounts.
- Suspend accounts.
- Reactivate accounts.
- Revoke invitations.
- Remove restaurant memberships.
- Review administrator activity.

Platform Admin:

Platform Admins work for NEXORA itself.

Their permissions are assigned by Super Admin.

Example permissions:

- Restaurant management.
- Restaurant application review.
- Customer support.
- Subscription management.
- Platform analytics.

Platform Admin must never automatically have Super Admin permissions.

Restaurant Owner:

- Manages their own restaurant.
- Manages their staff.
- Manages their menu.
- Manages orders and tables.
- Manages restaurant branding.
- Views restaurant analytics.

Restaurant Manager:

- Has only explicitly granted permissions.

Waiter:

- Manages permitted restaurant orders.
- Views tables.
- Creates orders.

Kitchen Staff:

- Views kitchen orders.
- Updates preparation statuses.

Administrator invitation workflow:

1. Super Admin opens Administrators.
2. Selects Invite Administrator.
3. Enters an email.
4. Selects a role.
5. Assigns a restaurant if necessary.
6. Configures permissions.
7. Sends a secure invitation.
8. User receives an invitation.
9. User verifies email and completes registration.
10. Account becomes active.

Never allow public registration to create privileged platform roles.

Never allow a user to assign themselves higher privileges.

Never allow Platform Admins to create Super Admins.

The initial Super Admin must be provisioned securely through a server-side bootstrap process.

==================================================
6. INDEPENDENT RESTAURANT BRANDING
==================================================

This is a mandatory feature.

Every restaurant must be able to create its own independent brand identity.

Restaurant Owner or authorized Restaurant Admin can manage:

- Restaurant name.
- Restaurant slug.
- Logo.
- Cover image.
- Description.
- Address.
- Phone number.
- Opening hours.
- Primary color.
- Secondary color.
- Social media links.
- Contact information.

Create:

Restaurant Dashboard → Settings → Branding

Branding management must include:

- Logo upload.
- Cover image upload.
- Image preview.
- Image replacement.
- Image deletion.
- Color selection.
- Save and reset actions.

Use Supabase Storage.

Implement secure file upload validation.

Use unique storage paths for every restaurant.

Prevent one restaurant from accessing or overwriting another restaurant's private files.

The Super Admin may moderate restaurant branding.

Important:

Restaurant branding must dynamically appear on that restaurant's public customer page.

Example:

Restaurant A:
Name: Bella Restaurant
Logo: Bella logo
Primary color: Green

Restaurant B:
Name: Royal Food
Logo: Royal Food logo
Primary color: Gold

Restaurant C:
Name: Urban Kitchen
Logo: Urban Kitchen logo
Primary color: Blue

These are illustrative examples.

Each restaurant must have its own public page.

Example:

/r/bella-restaurant

When the page loads, retrieve the correct restaurant information from the database.

Do not use a single global restaurant logo or identity.

The NEXORA platform branding must remain separate from restaurant branding.

==================================================
7. RESTAURANT ADMIN PANEL
==================================================

Each restaurant has an independent dashboard.

Main sidebar:

1. Dashboard
2. Orders
3. Kitchen
4. Menu
5. Categories
6. Tables
7. Staff
8. Customers
9. Reports & Analytics
10. Promotions
11. Settings

Dashboard:

- Today's revenue.
- Today's orders.
- Pending orders.
- Preparing orders.
- Completed orders.
- Active tables.
- Popular dishes.
- Revenue chart.
- Recent orders.

Order management:

Statuses:

- New
- Accepted
- Preparing
- Ready
- Served
- Completed
- Cancelled

Each order includes:

- Order number.
- Restaurant ID.
- Customer information.
- Order items.
- Quantities.
- Prices.
- Total.
- Order type.
- Table information.
- Delivery address if applicable.
- Notes.
- Creation time.
- Current status.

Authorized employees can update order statuses.

Kitchen Display System:

- Incoming orders.
- Preparing orders.
- Ready orders.
- Order details.
- Special notes.
- Preparation information.
- Status updates.

Menu management:

- Create dishes.
- Edit dishes.
- Delete dishes.
- Upload images.
- Set prices.
- Add descriptions.
- Assign categories.
- Set availability.
- Mark popular dishes.

Categories:

- National Food.
- Fast Food.
- Drinks.
- Desserts.
- Salads.
- Breakfast.

Allow custom categories.

Table management:

- Create tables.
- Edit tables.
- Delete tables when safe.
- Set capacity.
- View availability.
- View active orders.
- Generate unique QR codes.

Table statuses:

- Available
- Occupied
- Reserved
- Cleaning

Staff management:

- Invite employees.
- Assign roles.
- Assign permissions.
- Suspend employee access.
- View employee activity.

Customers:

- Customer list.
- Customer information.
- Order history.

Analytics:

- Daily revenue.
- Weekly revenue.
- Monthly revenue.
- Total orders.
- Average order value.
- Popular dishes.
- Order type statistics.

Settings:

- Restaurant profile.
- Branding.
- Opening hours.
- Delivery.
- Currency.
- Contact details.
- Notifications.

==================================================
8. CUSTOMER WEBSITE
==================================================

Create a modern, premium food ordering website.

Pages:

1. Home
2. Restaurant Discovery
3. Restaurant Details
4. Menu
5. Shopping Cart
6. Checkout
7. Order Tracking
8. Customer Profile

Home page:

- NEXORA branding.
- Hero section.
- Search.
- Restaurant categories.
- Featured restaurants.
- Popular restaurants.
- Popular dishes.
- How it works.
- Footer.

Restaurant discovery:

- Browse restaurants.
- Search by name.
- Filter by category.
- View opening hours.
- View restaurant information.

Restaurant page:

/r/:restaurantSlug

Display:

- Restaurant logo.
- Cover image.
- Name.
- Description.
- Address.
- Opening hours.
- Food categories.
- Food cards.
- Search.
- Cart.

Load each restaurant's individual branding dynamically.

Food cards:

- Image.
- Name.
- Description.
- Price.
- Availability.
- Add to cart.

Shopping cart:

- Add items.
- Remove items.
- Change quantity.
- Calculate subtotal.
- Calculate delivery fee.
- Calculate total.

Do not allow products from multiple restaurants in one order.

Checkout supports:

1. Dine-in.
2. Delivery.

Dine-in:

- Table identification.
- Order notes.
- Confirmation.

Delivery:

- Customer name.
- Phone.
- Address.
- Delivery instructions.
- Notes.

Allow guest ordering without requiring account registration for basic purchases.

Order tracking:

New → Accepted → Preparing → Ready → Completed.

==================================================
9. QR MENU SYSTEM
==================================================

Every restaurant table must have a unique QR code.

Example:

/r/restaurant-slug?table=TABLE_ID

Workflow:

1. Customer scans QR.
2. Correct restaurant opens.
3. Table is identified.
4. Customer browses menu.
5. Customer adds food.
6. Customer submits order.
7. Order appears in restaurant dashboard.

Validate the table and restaurant association on the backend.

Never trust a table ID or restaurant ID supplied by the browser without validation.

Provide QR generation and download functionality.

==================================================
10. DESIGN SYSTEM
==================================================

The visual quality is extremely important.

Create a premium international SaaS appearance.

ADMIN DESIGN: DARK LUXURY

Inspiration:

- Linear
- Stripe Dashboard
- Premium SaaS software.

Colors:

Background: #111315
Sidebar: #191C20
Cards: #202429
Accent: #D6A85C
Text: #F5F5F5
Secondary: #A1A1AA
Success: #35A879
Danger: #E05252

Requirements:

- Professional sidebar.
- Modern typography.
- Clean dashboard.
- Elegant cards.
- Subtle borders.
- Consistent spacing.
- Clear status badges.
- Professional charts.
- Responsive layout.
- Restrained animations.

CUSTOMER DESIGN: MODERN LIGHT

Background: #F8F6F0
Primary: #263C2D
Accent: #D99A50
Cards: #FFFFFF
Text: #242424

Requirements:

- Elegant food photography.
- Clean navigation.
- Beautiful food cards.
- Easy checkout.
- Responsive design.
- Mobile-first experience.

BRANDING:

Create a minimal NEXORA text logo.

Slogan:

One Platform. Every Restaurant.

Keep NEXORA branding separate from restaurant branding.

==================================================
11. DATABASE ARCHITECTURE
==================================================

Use PostgreSQL with Supabase.

Required tables:

- profiles
- restaurants
- restaurant_members
- restaurant_applications
- categories
- products
- tables
- orders
- order_items
- customers
- delivery_addresses
- payments
- subscription_plans
- subscriptions
- notifications
- activity_logs
- administrator_invitations
- role_permissions
- user_permission_overrides

Add any other tables required.

Restaurant fields:

- id
- name
- slug
- logo_url
- cover_image_url
- description
- primary_color
- secondary_color
- address
- phone
- opening_hours
- social_links
- status
- created_at
- updated_at

Database requirements:

- UUID primary keys.
- Foreign keys.
- Proper indexes.
- Timestamps.
- Correct relationships.
- Appropriate numeric money fields.
- Database migrations.
- Seed data for development.

Every restaurant-owned record must have a valid restaurant association.

Avoid unnecessary duplication.

Use database transactions for critical order operations.

==================================================
12. SECURITY — HIGHEST PRIORITY
==================================================

Security must be designed from the beginning.

Implement:

- Supabase Authentication.
- Email verification.
- Secure sessions.
- Password reset.
- Protected routes.
- Role-based access control.
- Restaurant-specific memberships.
- Permission checks.
- PostgreSQL Row Level Security.
- Secure file storage.
- Server-side authorization.
- Input validation.
- Rate limiting where appropriate.
- Audit logging.

MULTI-TENANT SECURITY:

Restaurant A must never access Restaurant B's private information.

All restaurant-specific operations must verify the authenticated user's actual membership and permissions.

Never trust frontend-supplied:

- restaurant_id
- user_role
- permission values
- administrator status

Never expose Supabase service role keys in frontend code.

SUPER ADMIN SECURITY:

- Provision initial Super Admin securely.
- Verify Super Admin permissions server-side.
- Support MFA.
- Require strong authentication for sensitive operations.
- Log administrative actions.
- Prevent privilege escalation.

ROLE SECURITY:

- Users cannot assign themselves higher permissions.
- Platform Admin cannot create Super Admin.
- Restaurant users cannot access platform-wide administration.
- Suspended users cannot perform protected actions.
- Revoked invitations cannot be reused.

STORAGE SECURITY:

- Restaurant-specific storage paths.
- Upload validation.
- File size restrictions.
- Correct access policies.
- Prevent cross-restaurant file manipulation.

AUDIT LOGGING:

Record:

- Actor.
- Action.
- Entity.
- Restaurant ID.
- Timestamp.
- Relevant metadata.

Never log passwords, secrets, or authentication tokens.

Create and test actual RLS policies.

Frontend protection alone is not security.

==================================================
13. REAL-TIME SYSTEM
==================================================

Use Supabase Realtime for:

- Incoming orders.
- Order status updates.
- Kitchen updates.
- Dashboard updates.
- Customer order tracking.
- Notifications.

Apply correct tenant filters.

Clean up subscriptions when components unmount.

Do not expose another restaurant's realtime events.

==================================================
14. APPLICATION ROUTES
==================================================

Suggested routes:

/                     Platform homepage
/platform             Super Admin
/platform/restaurants
/platform/admins
/platform/subscriptions

/dashboard            Restaurant dashboard
/dashboard/orders
/dashboard/menu
/dashboard/tables
/dashboard/staff
/dashboard/settings

/kitchen              Kitchen display

/r/:restaurantSlug    Public restaurant page

/login
/register
/forgot-password

Apply proper route guards and authorization.

==================================================
15. FOLDER STRUCTURE
==================================================

Use a modular structure:

src/
  app/
  components/
    ui/
    layout/
    shared/
  features/
    auth/
    restaurants/
    orders/
    menu/
    categories/
    tables/
    staff/
    customers/
    kitchen/
    subscriptions/
    analytics/
    branding/
    administrators/
  pages/
    super-admin/
    restaurant-admin/
    customer/
    auth/
  hooks/
  services/
  stores/
  types/
  utils/
  lib/
  routes/

supabase/
  migrations/
  functions/
  seed.sql

Use reusable components.

Keep business logic outside UI components.

Use strict TypeScript where practical.

Avoid giant components and duplicated logic.

==================================================
16. UX REQUIREMENTS
==================================================

All pages must include appropriate:

- Loading states.
- Empty states.
- Error states.
- Success messages.
- Form validation.
- Confirmation dialogs.
- Toast notifications.

Add:

- Search.
- Filters.
- Sorting.
- Pagination.
- Responsive navigation.
- Accessible controls.
- Mobile layouts.

Every visible button must perform its advertised action.

Do not create fake functionality.

If backend credentials are unavailable, clearly separate demo data from production functionality.

==================================================
17. DEVELOPMENT PHASES
==================================================

Do not build everything as one untested implementation.

PHASE 1 — FOUNDATION

- Inspect project directory.
- Set up React + Vite + TypeScript.
- Configure Tailwind.
- Install dependencies.
- Configure routing.
- Create design tokens.
- Create shared UI components.
- Create layouts.
- Create initial navigation.

PHASE 2 — SUPER ADMIN

- Build complete dashboard.
- Restaurant management.
- Administrator management.
- Applications.
- Analytics.
- Subscription interface.
- Settings.

PHASE 3 — RESTAURANT ADMIN

- Dashboard.
- Branding.
- Orders.
- Kitchen.
- Menu.
- Categories.
- Tables.
- Staff.
- Customers.
- Analytics.

PHASE 4 — CUSTOMER WEBSITE

- Home.
- Restaurant discovery.
- Restaurant pages.
- Menu.
- Cart.
- Checkout.
- Order tracking.

PHASE 5 — BACKEND

- Supabase setup.
- PostgreSQL schema.
- Migrations.
- Authentication.
- Role system.
- RLS.
- Storage.
- Edge Functions.

PHASE 6 — FUNCTIONAL INTEGRATION

- Connect frontend to backend.
- Implement real order creation.
- Implement status updates.
- Implement realtime.
- Implement QR ordering.
- Implement branding updates.
- Implement invitations.

PHASE 7 — SECURITY AND TESTING

Test:

1. Restaurant A cannot access Restaurant B's orders.
2. Restaurant A cannot modify Restaurant B's menu.
3. Waiter cannot access Super Admin.
4. Kitchen Staff cannot modify subscriptions.
5. Platform Admin cannot create Super Admin.
6. Restaurant users cannot escalate permissions.
7. Suspended accounts lose access.
8. Storage access is isolated.
9. Customers cannot access private orders belonging to others.
10. Modified browser requests cannot bypass authorization.
11. Revoked invitations cannot be reused.
12. QR codes cannot be manipulated to access another restaurant's tables.

Fix discovered issues.

Run build and type checks.

==================================================
18. IMPORTANT DEVELOPMENT RULES
==================================================

1. Inspect existing files before modifying anything.
2. Preserve working code.
3. Do not replace the technology stack.
4. Do not build only a static mockup.
5. Do not create fake backend functionality.
6. Do not expose secrets.
7. Never compromise tenant isolation.
8. Do not leave important buttons non-functional.
9. Use environment variables.
10. Provide .env.example.
11. Document configuration.
12. Test important functionality.
13. Do not claim incomplete features are complete.
14. Do not skip security testing.

If Supabase credentials are unavailable, create the necessary integration structure and explain how to configure it.

==================================================
19. FIRST TASK — START BUILDING
==================================================

Before coding:

1. Inspect the working directory.
2. Check existing project files.
3. Check installed dependencies.
4. Identify any existing implementation.
5. Create an implementation plan.
6. Explain the initial architecture.
7. Explain the multi-tenant security model.

Then begin Phase 1.

Do not stop after giving a plan.

Start implementing the actual project.

After every phase:

- Explain what was created.
- List changed files.
- Report functional features.
- Report remaining work.
- Run build and type checks.
- Fix errors.

Do not move forward while critical errors remain.

==================================================
FINAL GOAL
==================================================

Build NEXORA as a professional, scalable, secure, multi-tenant restaurant SaaS platform.

The final product must include:

- A complete Super Admin panel.
- Ability to create and manage Platform Admins.
- Independent restaurant branding.
- Independent restaurant dashboards.
- Restaurant staff management.
- Kitchen management.
- Customer ordering website.
- Dine-in ordering.
- Delivery ordering.
- QR menu and table ordering.
- Realtime order updates.
- Secure database.
- Strong role and permission management.
- A scalable subscription architecture.

The priority is:

FUNCTIONALITY + SECURITY + DESIGN QUALITY + SCALABILITY.

Build a real software product, not just a visual demonstration.

Now inspect the project and start Phase 1.
