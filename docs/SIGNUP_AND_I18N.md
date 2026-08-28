# FARM FLOW — Signup & Multilingual Internationalization (i18n)

## 1. Role-Based Public Registration

FARM FLOW supports 4 public registration roles:
1. **Farmer (armer)**:
   - Fields: Full Name, Email, Password, Phone, Farm Name, Farm Location (village/town), Primary Crops.
   - Automatically initializes a linked Farm record with geographical coordinates.
2. **Consumer (consumer)**:
   - Fields: Full Name, Email, Password, Phone.
   - Auto-verified for instant direct farm produce browsing and purchasing.
3. **Business Buyer (2b_buyer)**:
   - Fields: Company Name, Contact Person, Email, Password, Location, Business Type.
   - Enabled for bulk procurement and aggregation requests.
4. **Logistics Provider (logistics)**:
   - Fields: Company / Provider Name, Contact Person, Email, Password, Service Area, Vehicle Type, Vehicle Capacity.
   - Enables route assignments and shipment management.

**Admin Role Protection**:
- Registration as dmin via public signup is strictly prohibited on both frontend and backend (ield_validator rejects dmin during user creation).

---

## 2. Centralized Multilingual Localization (i18n)

FARM FLOW provides native 4-language support across all application views:
- **English (en)**
- **Hindi (hi — हिन्दी)**
- **Kannada (kn — ಕನ್ನಡ)**
- **Telugu (	e — తెలుగు)**

### Localization Coverage
- Navigation & Decision Cockpit
- Market Price Intelligence & Mandi Summaries
- AI Recommendations & What-If Simulator
- Produce Listings, Forms, Validations & Errors
- B2C Orders, Cart & Checkout
- B2B Bulk Procurement, Aggregation & Invitations
- Logistics Operations & Shipments
- IMD Weather Hazards & Advisories
- Realtime Notifications & Voice UI

### Farmer-Centric Simplified Terminology
To ensure maximum accessibility for farmers:
- Best Market / #1 Best Option instead of technical optimization scores
- You May Get instead of abstract revenue projections
- Why? instead of model confidence loss functions
- Sell Produce, Find Buyers, My Orders, Ask FARM FLOW
