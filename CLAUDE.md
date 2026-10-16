# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a Next.js 16.3.5 application called "SadParts Prices" — a web-based auto parts pricing system for managing supplier catalogs, customer pricing, orders, and inventory. It resembles an auto dealer system without TecDoc licensing, using local cross-reference catalogs and supplier price feeds.

## Key Architecture Components

### Core Application Structure
- **Next.js 16.3.5** with React 19 and TypeScript
- **Tailwind CSS 4** with shadcn/ui components
- **Monorepo structure** with `src/` containing all application code
- **Two-server architecture**: Development server on port 43218 + proxy on 888
- **Desktop app** mode via Chrome `--app` mode (PWA) for offline use

### Main Application Sections
- **`src/app/`** — Next.js pages and API routes
- **`src/components/`** — React components (UI library in `src/components/ui/`)
- **`src/hooks/`** — Custom hooks (auth, pricing, viewer)
- **`src/lib/`** — Business logic and utilities

### Key Business Domains
1. **Catalog Management** — Parts, OEMs, cross-references
2. **Supplier Management** — API connections, file imports, price feeds
3. **Pricing** — Customer discounts, supplier markup calculations
4. **Orders** — Shopping cart, order history, invoicing
5. **Authentication** — Users, roles, API keys, supplier access

## Development Commands

### Build and Run
```bash
# Start development server (with proxy for desktop app)
npm run dev

# Build for production
npm run build

# Start production server
npm start

# Create desktop package
npm run desktop

# Build and create desktop package
npm run build && npm run desktop
```

### Access
- **Desktop App**: `http://127.0.0.1:888` (single-session via localhost)
- **Development**: `http://127.0.0.1:43218` (for browser-based work)

### Testing and Validation
```bash
# Run comprehensive import/data validation tests
npm run test:import

# Individual test scripts (available in scripts/):
# - rossko-soap-check.ts
# - price-import-check.ts
# - invoice-check.ts
# - money-check.ts
# - suppliers-hr-check.ts
# - key-login-check.ts
# - org-policy-check.ts
# - supplier-presets-check.ts
# - mailbox-check.ts
# - reprice-check.ts
```

### Code Quality
```bash
# Lint with ESLint
npm run lint
```

## Development Workflow

### Initial Setup
```bash
npm install
npm run dev
```

### Desktop App Development
```bash
npm run build
npm run desktop
```

This opens Chrome in app mode at `http://127.0.0.1:888` where you can "Install app" for PWA experience.

### Testing Data Imports
Use `npm run test:import` to validate:
- ROSKO SOAP API connectivity and responses
- Price file imports (CSV, ZIP, XLSX, XML)
- Invoice and payment processing
- Money tracking (income/expenses)
- Supplier HR data
- API key authentication
- Organization policies
- Supplier presets and settings
- Email price mailbox parsing
- Price recalculation logic

## Key Features and Architecture Insights

### Data Architecture
- **Hybrid storage**: Database (`server-store.ts`) + file-based catalogs (`data/catalogs/*.jsonl`)
- **Multi-source pricing**: Supplier APIs + manual imports + file-based feeds
- **Versioned imports**: History tracking for price changes and rollbacks

### Authentication System
- **Multi-role**: Admin, Organization, Manager, Client, Guest
- **API Key system**: Bearer tokens, headers, query parameters, SOAP keys
- **Supplier-specific access**: Different connection types per supplier

### Pricing Model
- **Tiered margins**: Configuration-based price bands
- **Client-specific discounts**: Override per customer
- **Complex calculations**: `закуп + наценка − скидка` formula

### Real-time Updates
- **WebSocket-like sync**: Immediate updates across tabs/windows
- **Polling intervals**: Every few seconds for active sessions
- **Selective invalidation**: Only affected parts refresh

### Integration Points
- **Email parsing**: `prajsy@sadparts.ru` for supplier price feeds
- **Telegram bot**: Search and catalog access
- **ROSKO SOAP API**: Real supplier integration
- **File imports**: CSV, XLSX, ZIP, XML support

## API Routes
The application has comprehensive API routes in `src/app/api/`:
- **Auth**: Login, logout, register, me, users, keys, guest
- **Catalog**: Browse, import, patch, photo, stock
- **Suppliers**: API endpoints for supplier management
- **Orders**: Order processing and management
- **Settings**: Configuration and preferences
- **Media**: Image uploads and serving
- **Price lists**: Fetch and processing

## Configuration
- **Environment**: `.env` file for secrets (mailbox, IMAP)
- **Docker support**: `docker-compose.yml` for containerized deployment
- **Windows deployment**: `.bat` and `.ps1` scripts

## Common Development Patterns

### Component Structure
- **shadcn/ui** pattern: Card, Button, Dialog, etc.
- **TypeScript** with strict mode enabled
- **React hooks** for state management
- **Tailwind CSS** for styling

### Data Flow
1. **UI triggers** API calls
2. **Server actions** update application state
3. **Real-time sync** across sessions
4. **Database persistence** with optimistic updates

### Error Handling
- **User-friendly messages**: Russian language interface
- **Graceful fallbacks**: Demo mode when APIs unavailable
- **Validation**: Required for all imports and forms

## Project Conventions

### Code Style
- **ESLint** configured for Next.js
- **TypeScript** strict mode
- **React** client components marked with "use client"

### File Naming
- **Kebab-case** for routes and API paths
- **PascalCase** for React components
- **camelCase** for TypeScript variables and functions

### Documentation
- **Russian** primary language for all documentation
- **README.md** comprehensive project documentation
- **DEPLOY.md** deployment instructions

## Monitoring and Debugging

### Development Tools
- **Console logging**: Comprehensive debug output
- **DevTools**: Browser developer tools
- **Test scripts**: Validation for data imports and connectivity

### Production Considerations
- **Single-session enforcement**: `127.0.0.1` instead of `localhost`
- **PWA capabilities**: Desktop app installation
- **Offline potential**: Future Electron/Tauri considerations

## Notes for Future Development

### Architecture Decisions
- **Web-first approach**: Current desktop = web app in Chrome
- **Component library**: Custom shadcn/ui fork
- **Multi-source data**: Database + files + external APIs

### Potential Improvements
- **Real-time updates**: WebSocket replacement for polling
- **Advanced caching**: Redis or similar for price data
- **Advanced analytics**: Business intelligence features

This project demonstrates a sophisticated web application architecture with complex business logic, real-time synchronization, and multiple integration points. The codebase is well-structured with clear separation of concerns and follows modern React/Next.js patterns.